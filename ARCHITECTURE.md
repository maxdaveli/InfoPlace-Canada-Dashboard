# Architecture

How the InfoPlace Canada Case Load Dashboard is built, for the developer who maintains it. For setup and day-to-day commands see [README.md](README.md); for a non-technical explanation see [docs/OVERVIEW.md](docs/OVERVIEW.md).

Last updated: 2026-11-11.

## 1. The shape of the system

```
                      ┌────────────────────┐
                      │   Clio Manage      │  source of truth for cases
                      │   (REST API v4)    │
                      └─────────▲──────────┘
                                │ OAuth token, rate-limited requests
                                │
 Browser  ──►  Vercel (Next.js 16) ───────────────►  Supabase
 (staff,       ├─ proxy.ts        login gate          ├─ Auth      (users, roles in app_metadata)
  admin,       ├─ pages           read data, render   ├─ Postgres  (matters, clio_tokens)
  finance)     ├─ /api/sync/clio  Clio ─► matters     └─ (rules/policies configured in Supabase)
               ├─ /api/auth/clio  connect Clio
               └─ /api/mcp        read-only, for Claude
```

Key idea: **the dashboard never queries Clio when a page loads.** A sync copies the matters from Clio into one Postgres table, and every page reads that copy. That keeps pages fast, keeps us well inside Clio's rate limit, and lets the reports use fields Clio can't aggregate itself.

One Next.js codebase; no separate backend. Pages are mostly **server components** that fetch their data on the server and pass plain props to **client components** (`'use client'`) for the interactive bits (filters, tabs, CSV export, PDF).

## 2. Request lifecycle

1. **`proxy.ts`** runs before every request (Next.js 16 name for middleware). It refreshes the Supabase session cookie and redirects anyone without a session to `/login` (API calls get a 401). It does **not** check roles. `/api/mcp` is excluded because it uses its own bearer token.
2. The **page or route handler** calls `getCurrentUser()` (`lib/auth/session.ts`), which verifies the session with Supabase and reads the role from `app_metadata`. No role, or a staff account without `clio_name`, means no access.
3. The page checks what that role may do (`canOpenTool`, `can(role, permission)`) and then loads data.

The proxy is only a gate on "signed in". **Authorisation is always re-checked in the page or route** — never rely on the proxy for it.

## 3. Authentication and authorisation

- **Sign-in**: email + password, or Google (the `hd=infoplacecanada.ca` hint only nudges Google's account picker; it is not a security check). Both paths run `accessRole()` (`lib/auth/access.ts`) so a new sign-in method cannot let in an account the password form would reject. A Google account with no matching role is signed straight back out.
- **Roles** live in `auth.users.raw_app_meta_data` (`app_metadata`), which a user cannot edit themselves; only an admin or the database can. A person creating their own account gets nothing.
- **Permissions** are in one table, `PERMISSIONS` in `lib/auth/permissions.ts`:

  | Role | sync | export | manageClio |
  |---|:-:|:-:|:-:|
  | admin | ✓ | ✓ | ✓ |
  | staff | ✓ | | |
  | finance | ✓ | ✓ | |

- **Tools** shown on the home page and who may open them are in `lib/tools/registry.ts`. Each tool's own page must also call `canOpenTool`.
- **Two Supabase clients**:
  - `createSessionClient()` (`lib/supabase/server.ts`): carries the user's session and the public anon key; database rules apply. Used by the dashboards.
  - `createAdminClient()` (`lib/supabase/admin.ts`): the service-role key, bypasses database rules. **Server only.** Used by the sync routes, the Clio token store, and the finance page (which reads a fixed set of columns *after* checking the role, so the finance login needs no direct table access).
- **Staff scoping**: a staff user's dashboard is `DashboardView lead={user.clioName}`; the name comes from their account, never from the URL, so nobody can point it at someone else's cases. Assistants (people who appear as *Responsible Staff*, listed in `lib/dashboard/assistants.ts`) are counted by `responsible_staff`; consultants by `responsible_attorney`.

## 4. Clio integration

All in `lib/clio/` and `app/api/{auth,sync}/clio/`.

**Connecting.** An admin visits `/api/auth/clio/login` → Clio's consent screen → `/api/auth/clio/callback`, which exchanges the code and stores one row (`id = 1`) in `clio_tokens`. There is **one firm-wide connection**, made with whichever Clio user approved it; every sync uses that user's permissions.

**Tokens** (`token.ts`): `getValidClioAccessToken()` returns the stored token, refreshing it 5 minutes before expiry and saving the new one. Callers never think about refresh.

**Rate limiting** (`request.ts`): Clio allows about 50 requests / 60 s per token, shared by everything using it. `clioFetch` reads `X-RateLimit-Remaining` / `X-RateLimit-Reset`, pauses before the window runs out, and on a 429 waits for `Retry-After` and retries the same request. It adds a 30 s timeout and `withRetry` (`retry.ts`) for transient network errors. The pause state is shared per server process.

**What is fetched** (`matters.ts`): `MATTER_FIELDS` lists the matter fields and custom fields requested. `toMatterRow()` converts a Clio matter to a database row. Details worth knowing:

- **Picklist custom fields come back as an option id**, not the text. `getFieldOptionMaps()` loads the field definitions once per sync and builds id → text maps for `# Of Applicants`, `Who consulted with Client before sign up`, and `Was PNP App completed with IPC ( if applicable)`. `fieldText()` also copes with a plain string, a yes/no tick, or a `{name}` person value.
- Field names are matched exactly for most fields, and "loosely" (letters and digits only) for the IPC field, whose spacing in Clio is irregular.
- Stage names are normalised (`normalizeStage`): trimmed, upper-cased, and all `ADR…` / `PFL…` spellings folded into `ADR / PFL`.

**Two syncs**, both behind the `sync` permission:

| Route | Fetches | Notes |
|---|---|---|
| `GET /api/sync/clio` | status `open,pending` | Upserts all pages. Matters that were active last time but didn't come back are marked `Closed` (not deleted, because monthly counts still need them). |
| `GET /api/sync/clio/closed?page_token=…` | status `closed` | There can be thousands. Each call works ~50 s (`TIME_BUDGET_MS`), then returns `{done:false, nextToken}`; the browser (`SyncAllMattersButton`) keeps calling with the token until `done:true`. Reports how many matters gained a submission date. |

The **Sync all matters** button runs the open/pending sync first, then loops the closed one, so the monthly numbers use every matter. The plain **Sync** button on the dashboard only does open/pending.

Why closed matters need their own sync: a matter can be closed first and given a Submission Date afterwards, which the open/pending sync would never see.

## 5. Database

Two tables in Supabase Postgres. **The table definitions and row-level-security policies are not stored in this repository** — they were created in the Supabase dashboard. Export them (Supabase → SQL editor / `supabase db dump`) and commit the result so the schema is reproducible.

### `matters` (primary key `id` = the Clio matter id)

Written only by the sync (upsert), one row per Clio matter, open or closed.

| Column | Source |
|---|---|
| `id`, `display_number`, `description`, `status`, `location`, `billable` | matter |
| `client_name` | `client.name` |
| `responsible_attorney`, `responsible_staff`, `originating_attorney` | person names |
| `practice_area` | case type |
| `matter_stage` | normalised stage |
| `open_date`, `pending_date`, `close_date` | dates |
| `applicant_count` | custom field `# Of Applicants` |
| `submission_date` | custom field `Submission Date` (ISO date) |
| `ircc_deadline` | custom field `IRCC Deadline` (ISO date) |
| `consulted_by` | custom field `Who consulted with Client before sign up` |
| `pnp_with_ipc` | custom field `Was PNP App completed with IPC ( if applicable)` |
| `synced_at` | when this row was last written |

Columns added after the first version (run once per environment if missing):

```sql
alter table public.matters add column if not exists consulted_by text;
alter table public.matters add column if not exists pnp_with_ipc text;
```

(`client_id`, if present from an earlier iteration, is no longer used.)

### `clio_tokens`

One row, `id = 1`: `access_token`, `refresh_token`, `expires_at`, `updated_at`. Treat as a secret; only the admin client touches it.

## 6. The dashboards

`components/DashboardView.tsx` is the single server component behind every dashboard page:

- `/dashboard` — whole firm, immigration team (admin)
- `/dashboard/school-admission` — school admission team
- `/dashboard/consultant` — a staff member's own caseload (`lead` = their Clio name)
- `/dashboard/consultant/[name]`, `/dashboard/assistant/[name]` — admin viewing one person

It loads matters, splits them by team (`lib/dashboard/segments.ts`: `School Admission` case type vs everything else), and renders panels from `components/`: KPI row, pipeline bars, per-consultant stage bars (`ConsultantPipelines`, with clickable "active" lists filtered by stage and case type), attention lists (on hold, reconsideration, not yet submitted 30+ days, overdue submissions, ADR/PFL deadlines), caseload board, and `MonthlyPerformance`.

Business rules for stages live in `lib/dashboard/stages.ts`: pipeline order, which stages count as "before submission" and "submitted / awaiting decision", the expected IRCC processing time per case type (`SUBMISSION_SLA_DAYS`; a case type without one is never flagged overdue), and the colour for each stage. The newest stage, **Application Shared**, sits between Document Finalization and Submitted.

## 7. Monthly Submissions and commissions (finance)

Route: `app/tools/monthly-submissions/page.tsx` (roles `admin` and `finance`). It uses the admin client after the role check and `fetchSubmissions()` (`lib/dashboard/submissions.ts`, paged at 1000 rows because Supabase caps a response) for every matter with a Submission Date from the start of last year or the 12-month window, whichever is earlier.

Panels: **Submitted per month** (`SubmissionsMatrix`), **Month detail** (`MonthlyPerformance`, matter list + CSV + sync button), and, on the immigration tab only, **Commissions and bonuses** (`CommissionsPanel`). School admission is reported on its own tab and has no commission rates.

**Counting rules**
- A matter counts in the month of its **Submission Date**, open or closed.
- *Applications* = the number of applicants on the matter.
- A **conversion** is credited to the person in `consulted_by`, in the month the matter was submitted, even if someone else submitted it. Values like `N/A` or `none` are not people (`isConsultant` in `lib/dashboard/conversions.ts`). `nameResolver` matches a consulted-by name to the spelling of a known consultant ignoring case and spacing.

**Commission rules** (`lib/commissions/commissions.ts`, the single source of truth). Only **submitted** matters earn anything, in the calendar quarter of their Submission Date. School Admission is excluded.

- **Conversion commission** → the consulted-by person. By case type group and number of applicants:

  | Group (Clio case types) | 1 applicant | 2 | 3+ |
  |---|---:|---:|---:|
  | Temporary: Study, Work, Visiting Visa | $100 | $150 | $150 |
  | Citizenship | $100 | $150 | $150 |
  | Economic PR: Permanent Residence, Provincial Nomination | $150 | $200 | $250 |
  | Sponsorship – PR | $250 | $250 | $250 |
  | LMIA | $200 | $200 | $200 |

  A case type not listed has no rate: it counts as $0 and the panel warns, listing the types. **PR exception:** a *Permanent Residence Application* whose `pnp_with_ipc` says Yes pays 50% of the above; No, N/A or empty pays in full.
- **Submission bonus** → the Responsible Attorney who submitted: single (1 applicant) $50, couple (exactly 2) $70, family (more than 2) $100. Paid only if that person submitted at least **5 matters in the month or 15 in the quarter**.
- Not modelled yet (deliberately deferred): review services at half rate, cancelled services, reapplication bonuses.

`computeCommissions(matters, year)` returns per-matter `lines` (with notes explaining each amount) and per-person quarterly totals; the panel shows the totals and the "Matters behind these numbers" list so every dollar can be traced and exported.

## 8. Fee calculator

`app/tools/fee-calculator` + `components/fee-calculator/` + `lib/fee-calculator/`:

- `pricing.ts` — the July 2026 pricing sheet as **data only**. Changing prices means editing numbers here.
- `quote.ts` — `buildQuote(category, stream, input)`: base price by tier/applicants, refusal surcharge, add-ons, expedite, and discounts (family, referral, consultation deduction applying only to the discountable part).
- `pdf.ts` — `downloadQuotePdf()` builds the client's copy in the browser with jsPDF (loaded by dynamic import so it doesn't bloat the page): logo, included checklist (items can be unticked), client note, disclaimer and page numbers.

It is entirely client-side and does not touch Clio or the database.

## 9. MCP endpoint (Claude access)

`app/api/mcp/route.ts` exposes read-only tools (`get_dashboard_summary`, `find_matters`, `list_not_yet_submitted`, `list_overdue_submissions`, `consultant_workload`, `monthly_submissions`) over MCP, implemented in `lib/mcp/queries.ts`. Every tool only `SELECT`s. Auth is a bearer token compared in constant time against `MCP_ACCESS_TOKEN`. It bypasses the login proxy on purpose, so **rotating that token is the way to revoke access**. It reads with the admin client, so it can see every matter.

## 10. Conventions

- **Comments explain why**, in plain language; keep it that way.
- Business rules live in `lib/`, UI in `components/`. Keep rules out of components so they can be tested and reused (the finance page, dashboard and MCP all share `lib/dashboard/submissions.ts`).
- Dates are ISO strings and are formatted with an explicit UTC / `America/Toronto` zone to avoid month-boundary drift (`lastMonths` builds keys from local date parts, not `toISOString`).
- Never import `lib/supabase/admin.ts` into a client component.
- Next.js 16 differs from older versions; read `node_modules/next/dist/docs/` before using a framework API.

## 11. Operations and risks

| Topic | Notes |
|---|---|
| Secrets | `.env.local` locally, Vercel environment variables in production. The service-role key and Clio secret must never reach the browser or the repo. |
| Single Clio connection | One token, tied to the Clio user who approved it. If that person leaves or loses access, syncs fail with "No stored Clio token" or a refresh error; an admin must reconnect at `/api/auth/clio/login`. Prefer authorising from a company-owned service account. |
| Staleness | Data is as fresh as the last sync (the latest `synced_at` is shown on the finance page). Nothing syncs automatically yet; a scheduled job (Vercel Cron hitting the sync route with a server credential) would remove the manual button. |
| Hosting | Vercel Hobby (personal, non-commercial) has blocked deployments; production should run on a company-owned plan. Vercel functions have time limits, which is why the closed sync is chunked. |
| Data residency | The architecture notes in `docs/future-platform-plan.md` target Canadian regions. Confirm where the Supabase project and Vercel functions actually run. |
| Schema/RLS | Not in the repo (see §5). Document and version them. |
| Tests | None. The commission rules in particular deserve unit tests; they were checked with throwaway scripts (24 cases) that are not committed. |
| Reconciliation | Commission totals have not yet been matched to the finance sheet; likely causes of differences are incomplete `consulted_by` data, matters without a Submission Date, and rules not yet modelled. |

## 12. Staff commission statements

`/tools/my-earnings` (built for role `staff`, but currently switched off: its `roles` in `lib/tools/registry.ts` is empty, so staff see no tile and the page redirects them home) shows one person their own **conversion commissions** and **submission bonuses** as two separate sections. The person is `user.clioName` from their account, never the URL. The page reads with the admin client (a bonus depends on the whole firm's submissions per consultant, and a staff login can only read its own cases), runs `computeCommissions`, then `buildStatement()` (`lib/commissions/statement.ts`) keeps only rows where that person is the consultant (commission) or the submitter (bonus). Only those rows are sent to the browser, so no other person's name or amount reaches it. Names are compared case-insensitively. The finance panel (`CommissionsPanel`) shows the same split for everyone.
