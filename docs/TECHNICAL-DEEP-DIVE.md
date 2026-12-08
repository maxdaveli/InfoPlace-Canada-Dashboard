# InfoPlace Canada Case Load Dashboard: Technical Deep Dive

A complete technical walkthrough of the project, written so you can explain every part of it in an interview. It covers what the system does, how each piece works and why it was built that way, the trade-offs, the problems solved along the way, and the honest weak spots.

Every file path below is real and relative to the repository root. Where something is an assumption or is not in the repository, it says so.

> **How to use this**
> - Read §1 and §2 until you can give the 60-second pitch from memory.
> - Read §3 to §8 for architecture, security and the Clio integration. These are the sections interviewers probe hardest.
> - §9 to §12 are the business logic (dashboards, commissions, fee calculator, MCP).
> - §14 to §17 are the interview material: design decisions, war stories, likely questions with answers, and weaknesses you should own before they are pointed out.

---

## Contents

1. [The 60-second pitch and the problem](#1-the-60-second-pitch-and-the-problem)
2. [Tech stack and why each piece](#2-tech-stack-and-why-each-piece)
3. [System architecture](#3-system-architecture)
4. [Repository map](#4-repository-map)
5. [Request lifecycle and the server/client split](#5-request-lifecycle-and-the-serverclient-split)
6. [Authentication and authorization](#6-authentication-and-authorization)
7. [Clio integration](#7-clio-integration)
8. [Data model](#8-data-model)
9. [The dashboards](#9-the-dashboards)
10. [Monthly Submissions and the commission/bonus engine](#10-monthly-submissions-and-the-commissionbonus-engine)
11. [Fee calculator](#11-fee-calculator)
12. [MCP endpoint (AI access)](#12-mcp-endpoint-ai-access)
13. [Frontend patterns worth knowing](#13-frontend-patterns-worth-knowing)
14. [Design decisions and trade-offs](#14-design-decisions-and-trade-offs)
15. [War stories (STAR format)](#15-war-stories-star-format)
16. [Interview questions with answers](#16-interview-questions-with-answers)
17. [Weaknesses, risks and what I would do next](#17-weaknesses-risks-and-what-i-would-do-next)
18. [Cheat sheet: numbers and facts](#18-cheat-sheet-numbers-and-facts)
19. [Glossary](#19-glossary)

---

## 1. The 60-second pitch and the problem

**The pitch.** "I built an internal web app for an immigration consulting firm. The firm manages every case in Clio Manage, a legal practice-management product, but Clio can't answer the questions the managers actually ask: where does each consultant's pipeline stand, which cases are stuck, what was submitted this month, and what does each person earn in commissions and bonuses. My app syncs cases from Clio's API into Postgres and builds role-based dashboards and reports on top, with a fee calculator for quotes and a read-only AI endpoint. It is Next.js 16 and Supabase, deployed on Vercel."

**The business context.**
- Customer: InfoPlace Canada, an immigration consulting firm. Stakeholders: the CEO (Florence Akpan), an accountant who runs payroll, consultants, and assistants.
- Source of truth: Clio Manage. Every client case is a *matter* with a case type (Study Permit, Work Permit, Permanent Residence, Provincial Nomination, Sponsorship, Citizenship, LMIA, School Admission and more), a pipeline *stage*, a responsible attorney (the consultant), responsible staff (the assistant), and custom fields the firm added.
- Two teams share one Clio account: the **immigration** team and a separate **school admission** team.

**The problems the app solves.**

| Problem | How the app solves it |
|---|---|
| Managers can't see each consultant's pipeline at a glance | Per-consultant stage bars with clickable drill-downs |
| Stuck cases are noticed late | "Needs attention" lists: on hold, reconsideration, not submitted after 30+ days, overdue IRCC decisions, ADR/PFL deadlines |
| Payroll needs monthly submission counts and commissions | A finance report with CSV export and a rules-based commission/bonus calculation |
| Staff should only see their own cases | Server-side role and identity scoping |
| Quotes were built by hand from a pricing sheet | A fee calculator with a PDF quote |
| Leadership wants to ask questions in plain English | A read-only MCP server that Claude can query |

**Scale and honesty.** This is a small-firm internal tool: about 1,900 matters with a Submission Date in the database, a handful of staff users, one deployment. Do not oversell it as high-scale. The interesting engineering is in the integration (rate limits, picklists, chunked sync), the authorization model, and a business-rules engine that had to be changed several times as requirements were clarified.

---

## 2. Tech stack and why each piece

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 16** (App Router), **React 19.2**, **TypeScript** | One codebase for UI, server rendering and API routes. Server Components fetch data on the server, so secrets and queries never reach the browser. |
| Database and auth | **Supabase** (Postgres + Auth) | Managed Postgres, built-in auth with per-user metadata for roles, and a typed JS client. |
| Source system | **Clio Manage API v4** | Where the firm's cases live. OAuth 2 with a refresh token. |
| Styling | Hand-written `app/globals.css` (about 2,000 lines of design tokens and component classes) plus **Tailwind 4** installed for utilities | The dashboard has a custom brand look (brand red `#9B0B0B`). A single stylesheet keeps panels consistent. |
| PDF | **jsPDF 4** (loaded by dynamic import) | The client quote is built in the browser. |
| Validation | **zod 4** | Input schemas for the MCP tools. |
| AI access | **`mcp-handler`** and **`@modelcontextprotocol/server`** | Hosts an MCP server as one Next.js route. |
| Hosting | **Vercel** | Natural fit for Next.js. Note: the account in use is a Hobby plan, which is not licensed for commercial use and has blocked deployments (see §17). |
| Tooling | ESLint 9 with `eslint-config-next`, `tsc --noEmit` | No automated test suite yet (see §17). |

**Next.js 16 specifics you should know.** This project's `AGENTS.md` warns it is "not the Next.js you know". The most important difference: the file that used to be `middleware.ts` is now **`proxy.ts`**, exporting a `proxy` function. The framework docs are in `node_modules/next/dist/docs/`.

---

## 3. System architecture

```
                      ┌────────────────────┐
                      │   Clio Manage      │  source of truth for cases
                      │   (REST API v4)    │
                      └─────────▲──────────┘
                                │ OAuth token, rate-limited, retried requests
                                │
 Browser  ──►  Vercel (Next.js 16) ───────────────►  Supabase
 (admin,       ├─ proxy.ts        login gate          ├─ Auth      (users; roles in app_metadata)
  staff,       ├─ Server pages    read + render       ├─ Postgres  (matters, clio_tokens)
  finance)     ├─ /api/sync/clio  Clio ─► matters     └─ Row-level security (set in Supabase)
               ├─ /api/auth/clio  connect Clio (OAuth)
               └─ /api/mcp        read-only, bearer token, for Claude
```

**The central design idea: the dashboard never calls Clio when a page loads.** A sync job copies matters from Clio into one Postgres table (`matters`). Every page reads that copy.

Why this matters (be ready to defend it):
1. **Speed.** A dashboard query is one indexed Postgres read, not hundreds of paged API calls.
2. **Rate limits.** Clio allows about 50 requests per 60 seconds per token. Live queries from several users would exhaust it. A sync uses it in a controlled, paced way.
3. **Capability.** Clio can't aggregate across custom fields the way a report needs. Once the data is in Postgres, any grouping or rule is plain code.
4. **Resilience.** If Clio is down or slow, the dashboard still renders (stale but available).

The cost: **data is only as fresh as the last sync.** The latest `synced_at` is shown on the finance page, and sync is manual today (no scheduler). §17 covers this.

---

## 4. Repository map

```
app/                         Pages and API routes (Next.js App Router)
  page.tsx                   Home: one tile per tool this person may open
  login/                     Sign-in page + server actions (password, Google, logout)
  auth/callback/             Where Google sends people back after consent
  dashboard/
    page.tsx                 Whole-firm immigration dashboard (admin)
    school-admission/        School admission team dashboard
    consultant/              A staff member's own caseload  (+ [name] for admin viewing one person)
    assistant/[name]/        An assistant's caseload (admin)
    pipelines/               Every consultant's pipeline, no money (admin, or staff with a grant)
  tools/
    fee-calculator/          Quote builder
    monthly-submissions/     Finance report + commissions and bonuses
    staff-earnings/          Admin: pick a consultant, see their commissions and bonuses
    my-earnings/             Staff: their own statement (currently switched off)
  api/
    sync/clio/               Clio -> matters (open/pending)
    sync/clio/closed/        Clio -> matters (closed), chunked
    auth/clio/{login,callback} Connect the firm's Clio account (OAuth)
    mcp/                     Read-only MCP server

components/                  React UI (server and client components)
  DashboardView.tsx          The single server component behind every dashboard page
  ConsultantPipelines.tsx    Per-person stage cards with drill-downs
  CommissionsPanel.tsx       Firm-wide commissions and bonuses (finance/admin)
  MyEarningsPanel.tsx        One person's statement (+ pie chart)
  EarningsPie.tsx            Accessible SVG pie chart
  fee-calculator/            Calculator UI

lib/                         Business logic, no UI
  auth/                      session.ts (who is signed in), permissions.ts, access.ts
  supabase/                  server.ts (session client), admin.ts (service-role client)
  clio/                      token.ts, request.ts (rate limit), retry.ts, matters.ts (mapping)
  dashboard/                 stages, segments, deadlines, conversions, submissions, assistants
  commissions/               commissions.ts (the rules engine), statement.ts (per-person view)
  fee-calculator/            pricing.ts (data), quote.ts (maths), pdf.ts
  mcp/queries.ts             Read-only queries for the MCP tools
  tools/registry.ts          The list of tools and who may open each

proxy.ts                     Login gate that runs before every request
scripts/create-staff-accounts.mjs   Bulk account creation (service-role)
docs/                        OVERVIEW.md (CEO), this file, future-platform-plan.md
```

**Principle:** business rules live in `lib/`, UI in `components/`. A rule is then testable and reusable (the finance page, the dashboard and the MCP server all share `lib/dashboard/submissions.ts`).

---

## 5. Request lifecycle and the server/client split

### 5.1 What happens on a page request

1. **`proxy.ts`** runs first. It builds a Supabase server client over the request cookies, calls `supabase.auth.getUser()`, and:
   - signed in: lets the request through (and refreshes the session cookie it may have rotated);
   - not signed in: redirects pages to `/login`, answers API calls with `401 {error:'Not signed in'}`.
   - It does **not** look at roles.
   - Its `matcher` skips `api/mcp` (it has its own bearer-token auth), `_next/static`, `_next/image`, the favicon and image files.
2. The **page** (a Server Component) calls `getCurrentUser()`, which asks Supabase to verify the session and reads `role` (and `clio_name`, and `team_pipelines`) from `app_metadata`.
3. The page checks what the role may do (`canOpenTool`, `can`), then loads data and renders.

> **Say this in an interview:** "The proxy is only a gate on *signed in*. Authorization is re-checked inside every page and route handler. I never rely on the proxy for it, because a route can be reached in ways a matcher misses."

### 5.2 Server components pass plain props to client components

Pages are Server Components. They fetch on the server and pass **plain serializable props** to Client Components (`'use client'`) that need interactivity (filters, tabs, CSV export, the pie chart, PDF download). Consequences:

- Secrets, the service-role key and raw queries stay server-side.
- Only the data a person is allowed to see is serialized into the HTML or the RSC payload. This is why commission statements are built on the server (§10.7).
- Client components import only from `lib/` modules that are safe in the browser (pure functions). `lib/supabase/admin.ts` must never be imported into one.

### 5.3 Why a single `DashboardView` component

All dashboards are the same screen filtered differently (whole firm, school team, one consultant, one assistant). `DashboardView({segment, lead})` takes the filter and renders the same panels. That removed duplication and keeps definitions of KPIs identical everywhere. Details in §9.

---

## 6. Authentication and authorization

This is the most important section for security-minded interviewers.

### 6.1 Authentication (who are you)

- **Password**: `login()` server action, `supabase.auth.signInWithPassword`.
- **Google**: `loginWithGoogle()` starts OAuth; `app/auth/callback/route.ts` exchanges the one-time `code` for a session with `exchangeCodeForSession`.
- The Google `hd=infoplacecanada.ca` parameter is **only a hint** to Google's account picker. It is not a security control. The real control is that the signed-in account must have a role (6.2).
- After either method, `accessRole()` (`lib/auth/access.ts`) runs. If the account has no valid role, the user is **signed straight back out** and sent to `/login?error=no-access`. Both paths use the same function so a new sign-in method cannot admit an account the password form would reject.
- `getUser()` is used rather than reading the cookie. `getUser()` asks Supabase to verify the session; reading a cookie alone could trust a forged or stale one.

### 6.2 Authorization (what may you do)

**Roles** live in `auth.users.raw_app_meta_data` (`app_metadata`). Users can edit their *user* metadata but **cannot** edit `app_metadata`; only an admin (service role) or the database can. So someone who signs up for their own account gets no role and no access.

| Role | Dashboards | Money | Extra |
|---|---|---|---|
| `admin` | Whole firm, any consultant/assistant view | Staff commissions and bonuses (per person) and the firm table | sync, export CSV, connect Clio |
| `staff` | Only their own caseload | none (their own statement is built but switched off) | sync; optional Team Pipelines grant |
| `finance` | none | Only the Monthly Submissions report, which opens straight to it | sync, export CSV |

**Identity details (`getCurrentUser`)**:
- admin and finance: `clioName = null`.
- staff: **requires** `app_metadata.clio_name`. Without it the account is treated as not set up (we could not tell which cases are theirs). `teamPipelines` is `app_metadata.team_pipelines === true`.

**Three separate mechanisms, deliberately**:

1. **Permissions** (`lib/auth/permissions.ts`): *actions that change or export data*: `sync`, `export`, `manageClio`. One `PERMISSIONS: Record<Role, Permission[]>` table; `can(role, permission)`. Route handlers use `requirePermission()` which returns a `401` or `403` response or `null`.
2. **Tool access** (`lib/tools/registry.ts`): *which pages a role may open*. `TOOLS` is a list; each tool has `roles`, an optional `grant`, an optional `hidden`, and an `href(role)`. `toolsFor(role, grants)` builds the home-page tiles; `canOpenTool(role, id)` is called again at the top of the tool's own page.
3. **Data scoping**: *which rows a person may see*, enforced where the data is loaded (below).

### 6.3 Data scoping for staff

A staff user's dashboard is `DashboardView lead={user.clioName}`. The name comes from their **account**, never from the URL. In `DashboardView`:

```ts
if (ownCasesOnly && lead !== user.clioName) redirect(dashboardPathFor('staff'))
```

so changing the URL to another person's name just bounces back. A consultant's cases are those where they are `responsible_attorney`; an assistant's, where they are `responsible_staff` (the people listed in `lib/dashboard/assistants.ts`).

### 6.4 Two Supabase clients

| Client | File | Key | RLS | Used for |
|---|---|---|---|---|
| Session client | `lib/supabase/server.ts` | anon key + the user's cookie | **applies** | Dashboards (reads as the signed-in user) |
| Admin client | `lib/supabase/admin.ts` | **service-role key** | **bypassed** | Sync writes, the Clio token store, finance/commission pages (after a role check), MCP |

Rule: the admin client is **server-only**, and used only *after* an explicit role check. For example, the finance page reads a fixed set of columns with the admin client so the finance login needs no direct table access at all.

### 6.5 Per-person extra access ("grants")

`Team Pipelines` lets one staff account see every consultant's pipelines (no commissions, no monthly report). It is an `app_metadata.team_pipelines = true` flag set by SQL. The tool entry has `roles:['staff']` and `grant:'teamPipelines'`, so the tile only shows for people with the flag. The page (`app/dashboard/pipelines/page.tsx`) re-checks (admin, or staff with the grant), reads only the columns it needs with the admin client, and renders `ConsultantPipelines fullList={false}` so there is no "Open in full list" link that would lead to a page the person can't open.

### 6.6 How the staff-commission page is hidden

`my-earnings` has `roles: []` in the registry. No role can open it, so no tile shows, and its page calls `canOpenTool(user.role, 'my-earnings')` and redirects home. Turning it on later is a one-word change (`roles: ['staff']`). `staff-earnings` (admin picker) has `roles: ['admin']`.

### 6.7 Threat model (what I considered, what remains)

| Threat | Mitigation | Remaining risk |
|---|---|---|
| Unsigned user reaches a page or API | `proxy.ts` gate, 401 for APIs | none known |
| Signed-in user with no role | `accessRole` signs them out; `getCurrentUser` returns null | none known |
| Staff views another person's cases | Name from account, redirect on mismatch | none known |
| Staff calls an admin-only page by URL | Every page re-checks `canOpenTool` | New pages must remember to; no framework-level enforcement |
| Another person's money reaches a browser | Statements built on the server; only that person's rows serialized | none known |
| Service-role key leaks to the client | Only imported in server files | A careless import into a client component would leak it; no lint rule guards this yet |
| MCP endpoint abused | Bearer token, constant-time compare, fails closed if unset or under 24 chars | One shared secret, rotate to revoke |
| CSV opened in Excel runs formulas | `csvEscape` quotes commas, quotes and newlines | It does **not** neutralize leading `= + - @` (CSV injection); see §17 |
| Host-header trust in OAuth redirect | `loginWithGoogle` builds `redirectTo` from `x-forwarded-host` | Should use a configured site URL; see §17 |
| Database exposure | Row-level security in Supabase | **The RLS policies and table definitions are not in the repo**; they were created in the Supabase dashboard |

---

## 7. Clio integration

Files: `lib/clio/*`, `app/api/auth/clio/*`, `app/api/sync/clio/*`.

### 7.1 Connecting (OAuth 2 authorization-code flow)

1. An admin opens `/api/auth/clio/login` (requires `manageClio`). It redirects to `https://app.clio.com/oauth/authorize` with `response_type=code`, `client_id` and `redirect_uri`.
2. Clio sends the user back to `/api/auth/clio/callback?code=...` (also requires `manageClio`).
3. The callback POSTs the code to `https://app.clio.com/oauth/token` (`grant_type=authorization_code`), then **upserts one row** (`id = 1`) in `clio_tokens` with `access_token`, `refresh_token` and `expires_at = now + expires_in`.

There is **one firm-wide connection**, made with whichever Clio user approved it; every sync runs with that user's permissions. That is a risk (see §17): if that person leaves, syncs break until an admin reconnects.

### 7.2 Token refresh (`lib/clio/token.ts`)

`getValidClioAccessToken()` returns a usable token and hides refresh from callers:

- Reads the single row. Distinguishes two failures on purpose: Postgres error code `PGRST116` means "no row" (go complete OAuth); any other error means the *lookup* failed (network/Supabase down) and must not send anyone through OAuth again.
- If the token has more than 5 minutes left, return it. Otherwise refresh with `grant_type=refresh_token`, and upsert the new token. If Clio doesn't return a new refresh token, **keep the old one** (`tokens.refresh_token ?? tokenRow.refresh_token`).

### 7.3 Rate-limit-aware fetching (`lib/clio/request.ts`)

Clio permits about **50 requests per 60 seconds per token**, shared by everything using that token. `clioFetch(url, token)` paces itself using the response headers instead of guessing:

- **Before each request**, if a shared `pauseUntil` timestamp is in the future, sleep (capped at 70 s).
- After a response, if `X-RateLimit-Remaining <= HEADROOM (6)`, set `pauseUntil` to the window reset (`X-RateLimit-Reset`, unix seconds, plus 0.5 s) so the *next* request waits. The 6 spare requests leave room for a manual Sync click.
- On **HTTP 429**: cancel the body, read `Retry-After` (default 30 s), set `pauseUntil`, and retry the same request, up to `MAX_RATE_LIMIT_WAITS = 6`, then throw.
- Each request has a **30 s timeout** (`AbortSignal.timeout`) and is wrapped in `withRetry` (3 attempts, linear backoff of 1 s, 2 s) for transient network failures.
- `pauseUntil` is module-level state, so it is shared by every request in the same server process: a Sync started during a long job waits its turn too.

**A subtle bug this design avoids (you can tell this story):** the pause happens *before* the next request and never between receiving a response and handing it back. The request's timeout also covers reading the body, so a long pause *after* a response arrives would abort a response that had already arrived. This was a real production failure; see §15.

### 7.4 Field mapping (`lib/clio/matters.ts`)

`MATTER_FIELDS` is the `fields=` query: matter columns plus nested `client{id,name}`, `responsible_attorney{id,name}`, `practice_area{id,name}`, `matter_stage{id,name}`, and `custom_field_values{id,field_name,value}`.

`toMatterRow(m, options)` converts one Clio matter to a database row. The tricky parts:

**Picklist custom fields return an option id, not the text.** For example `# Of Applicants` returns something like `49213`, not `3`. `getFieldOptionMaps()` fetches the custom-field *definitions* once per sync (`/custom_fields.json?fields=id,name,field_type,picklist_options{id,option}`) and builds `Map<optionId, text>` for:
- `# Of Applicants` → number (`parseInt`)
- `Who consulted with Client before sign up` → name
- `Was PNP App completed with IPC ( if applicable)` → Yes/No/N/A

These maps are built once per sync, not per matter (an N+1 avoided).

**`fieldText()`** copes with the several shapes Clio uses for a custom field's value: plain string, picklist option id (number), yes/no tick (boolean), or a person object `{name}`.

**Name matching.** Most field names match exactly (case-insensitive trim). The IPC field matches "loosely" (`looseName` keeps only letters and digits) because its spacing in Clio is irregular ("IPC ( if applicable)").

**Plain-date custom fields** (`Submission Date`, `IRCC Deadline`) arrive as ISO date strings and are stored as-is (no timezone conversion, so no month-boundary drift).

**Stage normalization** (`lib/dashboard/stages.ts: normalizeStage`): trim, collapse spaces, upper-case; any `ADR…`/`PFL…` spelling folds into `ADR / PFL`. Clio stored the same logical stage with inconsistent casing, which would otherwise split one stage into several groups everywhere we group by it.

### 7.5 The two syncs

Both require the `sync` permission and both use `upsert` (idempotent: running twice is safe).

**Open/pending sync: `GET /api/sync/clio`**
1. Load the ids of matters that were non-Closed at the last sync (paged 1000 at a time).
2. Page through `matters.json?limit=200&status=open,pending`, following `meta.paging.next`, mapping each page with `toMatterRow` and upserting it (with `withRetry`).
3. **Detect closures.** A matter that was open last time but is absent now was closed in Clio. The query only asks for open/pending, so a newly closed matter just stops appearing rather than coming back as Closed. The route computes `previouslyActiveIds − syncedIds` and updates those to `status = 'Closed'`. They are **marked, not deleted**, because monthly counts still need them.

**Closed sync: `GET /api/sync/clio/closed?page_token=…`**
- Why it exists: a matter can be closed first and be given a Submission Date afterwards. The open/pending sync would never see it, so monthly numbers would be low.
- There can be thousands of closed matters and Clio's rate limit makes it slow, and serverless functions have a time limit. So **one call works for about 50 seconds** (`TIME_BUDGET_MS = 50_000`), then returns `{done:false, nextToken}`. The browser (`SyncAllMattersButton`) calls again with the token until `done:true`. This is **resumable chunking**: the state lives in the client's token, the server stays stateless.
- Only the token comes from the caller; the URL stays server-built (`encodeURIComponent(token)`), which avoids letting a client steer the server to an arbitrary URL.
- It reads what the table already held for each page to report how many matters *newly gained a submission date*.

**Sync all matters** = open/pending sync, then loop the closed sync.

### 7.5.1 Concurrency and idempotency (likely interview follow-up)
- Upsert by primary key means a repeat run or an overlapping run converges to the same data.
- Two overlapping syncs share the process-level rate-limit pause, so they do not double-spend Clio's budget in one instance. On separate serverless instances that shared state would not be shared (a limitation).
- There is no lock; the old task-scan approach needed one (see §15) but the current design does not.

---

## 8. Data model

Two tables in Supabase Postgres. **The definitions and RLS policies are not in this repository** (created in the Supabase dashboard); exporting them is a known to-do.

### `matters` (primary key `id` = the Clio matter id)

One row per Clio matter (open or closed), written **only** by the sync.

| Column | Source |
|---|---|
| `id`, `display_number`, `description`, `status`, `location`, `billable` | matter |
| `client_name` | `client.name` |
| `responsible_attorney`, `responsible_staff`, `originating_attorney` | person names |
| `practice_area` | case type (`practice_area.name`) |
| `matter_stage` | normalized stage |
| `open_date`, `pending_date`, `close_date` | dates |
| `applicant_count` | custom field `# Of Applicants` (resolved from picklist) |
| `submission_date` | custom field `Submission Date` (ISO date) |
| `ircc_deadline` | custom field `IRCC Deadline` (ISO date) |
| `consulted_by` | custom field `Who consulted with Client before sign up` |
| `pnp_with_ipc` | custom field `Was PNP App completed with IPC ( if applicable)` |
| `synced_at` | when the row was last written |

Columns added after v1 use additive, backward-compatible migrations so old and new code can coexist during a deploy:

```sql
alter table public.matters add column if not exists consulted_by text;
alter table public.matters add column if not exists pnp_with_ipc text;
```

### `clio_tokens`

One row (`id = 1`): `access_token`, `refresh_token`, `expires_at`, `updated_at`. A secret; only the admin client touches it.

### Denormalization choice
Names (client, attorney, staff, case type) are stored as **text on the row**, not as foreign keys to separate tables. That is deliberate: this is a read model copied from Clio, never edited here, and the dashboards group and filter by these strings constantly. Normalizing would add joins for no benefit. The cost: a person's name spelled differently across fields needs the `nameResolver` workaround (§10.3).

### Paging
Supabase returns at most **1000 rows per request**, so every full read pages with `.range(page*1000, page*1000+999)` until a short page (`fetchSubmissions`, the sync's previous-state load).

---

## 9. The dashboards

### 9.1 `DashboardView`
Behind `/dashboard`, `/dashboard/school-admission`, `/dashboard/consultant`, `/dashboard/consultant/[name]`, `/dashboard/assistant/[name]`.

What it does, in order:
1. `getCurrentUser()`; finance is redirected to its report; staff are pinned to their own page.
2. Two parallel reads (`Promise.all`): all non-Closed matters, and `fetchSubmissions` for the last 12 months (not limited to active matters, because a matter submitted and closed later still counts toward the month it was submitted).
3. `normalizeStage` is applied again on read, because rows synced before a stage spelling was recognized still hold the old text until the next sync.
4. Scope: `inScope` is either "this person's matters" (`m[by] === lead`) or "this team" (`inSegment`).
5. Derive KPIs and panel data (counts per stage, per case type, per consultant, attention lists), then render.

### 9.2 Teams (`lib/dashboard/segments.ts`)
`inSegment(practiceArea, 'immigration'|'school')`: the school admission team is **keyed on case type** (`School Admission`), because in the data every School Admission matter belongs to that team and vice versa.

### 9.3 Stage logic (`lib/dashboard/stages.ts`)
- `PIPELINE_STAGE_ORDER`: ONBOARDING → DOCUMENT GATHERING → DOCUMENT REVIEW → DOCUMENT FINALIZATION → APPLICATION SHARED → SUBMITTED → BIOMETRIC REQUEST → MEDICAL REQUEST → ADR / PFL → PASSPORT REQUEST → PASSPORT STAMP CONFIRMED → GCMS NOTE REQUEST → READY TO BE CLOSED.
- `ATTENTION_STAGES`: ON HOLD, RECONSIDERATION (side states, not part of the funnel).
- `PRE_SUBMISSION_STAGES` = the funnel up to (not including) SUBMITTED. Used for "Not yet submitted".
- `SUBMITTED_WAITING_STAGES`: matters that have left internal prep and are waiting on IRCC (drives the KPI and the overdue check).
- Stage names are the **real** ones from the firm's Clio, not the mockup's placeholders.

### 9.4 Attention rules
| List | Rule |
|---|---|
| Not Yet Submitted | stage in `PRE_SUBMISSION_STAGES` **and** open ≥ 30 days |
| Flagged | stage ON HOLD or RECONSIDERATION |
| ADR / PFL | stage `ADR / PFL`, sorted by soonest `ircc_deadline` |
| Past Expected Decision Time | stage in `SUBMITTED_WAITING_STAGES`, has a Submission Date, and its case type has an SLA; overdue when `daysSince(submission) > SLA` |

`SUBMISSION_SLA_DAYS` (firm-provided estimates): Study/Work/Visiting Visa 60; PR and PNP 180; Sponsorship 365; Citizenship 180; LMIA 120. A case type with no SLA is **never** flagged (a deliberate "unknown is not overdue" choice).

Deadline chips (`lib/dashboard/deadlines.ts`): ≤ 7 days (or past) red, 8–21 yellow, > 21 green. Dates are formatted with an explicit `timeZone: 'UTC'` so a date-only string doesn't shift a day.

### 9.5 Colour system
A 7-step ordinal ramp around the brand red for the funnel (light = early, dark = late), and an 8-hue categorical palette for stage bars, with a fixed assignment so **the same stage is always the same colour everywhere**. A ninth stage folds into "Other" instead of stretching the palette past what was checked for distinguishability. Exception states use status colours (warning/serious/critical).

### 9.6 Consultant pipelines (`ConsultantPipelines.tsx`, ~620 lines)
Per-person cards with bars that **share one scale** (so people compare at a glance), clickable numbers that open the list of names, and an "Open in full list" action that dispatches a custom DOM event (`matters-table:preset`) the All Matters table listens for, handing it exactly the ids shown. `fullList={false}` hides that action on the Team Pipelines page.

---

## 10. Monthly Submissions and the commission/bonus engine

This is the most business-critical and most-changed logic. Know it cold.

### 10.1 The page (`app/tools/monthly-submissions/page.tsx`)
- Roles `admin` and `finance`; role check first, then the admin client.
- `fetchSubmissionsWithHistory(admin, fetchFrom)` (see 10.6) returns submitted matters.
- Panels: Submitted per month matrix, month detail with CSV, and (immigration tab only) **Commissions and bonuses**. School admission has its own tab and no commission rates.
- Counting rules: a matter counts in the month of its **Submission Date**, open or closed. "Applications" = the number of applicants on the matter. A **conversion** is credited to the person in `consulted_by`, in the month the matter was submitted, even if someone else submitted it.

### 10.2 The two calculations are independent

| | **Conversion commission** | **Submission bonus** |
|---|---|---|
| Paid to | whoever consulted with the client before sign-up (`consulted_by`) | the responsible attorney who submitted it |
| Triggered by | a submitted matter with a real consultant credited | a submitted matter, if the submitter reaches the quarterly target |
| Amount depends on | case type and number of applicants | number of applicants (1 / 2 / more than 2) |

They never mix: a bonus does not depend on the commission, nor the reverse.

### 10.3 `computeCommissions(matters, year)` step by step (`lib/commissions/commissions.ts`)

Input: all submitted matters (any year). Output: `lines` (one per matter) and `people` (per person, per quarter totals).

**Setup**
1. `inYear` = matters whose `submission_date` starts with the year and are not `School Admission`.
2. `resolve = nameResolver(all responsible_attorney values)`: maps a name to the known spelling ignoring case and spacing, so "asha ali" and "Asha Ali" are one person.
3. **Follow-on map** `firstOf`: for each client (lower-cased trimmed name) among **Permanent Residence** and **Provincial Nomination** matters, remember the earliest submitted matter (by date, then id), looking across **all years**. Any other matter for that client is a follow-on (`isFollowOn`).
4. `perQuarter`: how many matters each person submitted in each quarter this year.

**Per matter** (sorted by date then id for a stable order)
- `quarterOf(date)` = `floor((month-1)/3)+1`. `applicants = max(1, applicant_count ?? 1)`.
- **Bonus**: if the submitter's count for that quarter is `>= BONUS_QUARTER_TARGET (15)`, the bonus is `submissionBonus(applicants)` = $100 if more than 2, $70 if exactly 2, else $50. Otherwise $0 with the note "Not paid yet: x of 15 submitted this quarter". No responsible attorney: $0, "No responsible attorney".
- **Conversion** (only if `isConsultant(consulted_by)`: not empty, not N/A/none/nobody/unknown/dashes):
  1. case type not in `RATE_GROUP`: $0, "No commission rate for this case type" (deliberately **not guessed**);
  2. Permanent Residence matter and `pnp_with_ipc` says Yes (`/^(yes|y|true)\b/i`): **50%** of the normal commission (`Math.round(base/2)`);
  3. follow-on (client already had a PR/PNP matter submitted earlier) and not Yes: **$0**, "Follow-on application: no new conversion commission";
  4. otherwise the full `conversionBase(group, applicants)`.

**Totals.** For each line, add the bonus to the submitter's quarter `submissions`, count `submitted += 1`, and add the conversion to the consultant's quarter `conversions`. `submitted` is kept even when the bonus is $0 so the UI can show progress ("11 of 15").

### 10.4 Rate table (`conversionBase`)

| Group (Clio case types) | 1 applicant | 2 | 3+ |
|---|---:|---:|---:|
| Temporary: Study Permit, Work Permit, Visiting Visa | $100 | $150 | $150 |
| Citizenship | $100 | $150 | $150 |
| Economic PR: Permanent Residence, Provincial Nomination | $150 | $200 | $250 |
| Sponsorship Application - PR | $250 | $250 | $250 |
| LMIA Application | $200 | $200 | $200 |

Any other case type (e.g. Application Guidance and Review Service, Profile Creation: EE & PNP) has **no rate**: $0 with a warning that lists the case types.

### 10.5 Worked examples (memorize two of these)

| Scenario | Result |
|---|---|
| Study Permit, 2 applicants, consulted by A, submitted by B in Q3; B has 16 submissions in Q3 | A earns a $150 conversion; B earns a $70 bonus |
| Same, but B has only 11 submissions in Q3 | A still earns $150; B's bonus is $0, note "Not paid yet: 11 of 15 submitted this quarter" |
| Permanent Residence, 3 applicants, IPC = Yes, consulted by A | A earns $250 / 2 = $125 |
| PNP submitted in 2024, then PR for the same client in 2026, IPC not Yes | The PR matter's conversion is $0 (follow-on); the PNP already paid |
| Application Guidance and Review Service, consulted by A | $0 conversion with the "no commission rate" warning |

### 10.6 History fetch (`lib/dashboard/submissions.ts`)
`fetchSubmissions` reads every matter submitted on or after a date, paged by 1000. `fetchSubmissionsWithHistory` reads all submitted matters and keeps those on or after the date **plus every older PR/PNP matter**, so a PNP from two years ago is still visible when judging whether a new PR is a follow-on. Cheap on the server (about 1,900 rows) and it avoids shipping all of it to the browser for the firm table.

### 10.7 Statements and scoping (`lib/commissions/statement.ts`)
`buildStatement(matters, years, person)` runs `computeCommissions` per year and keeps only the rows where `person` is the consultant (commission) or the submitter (bonus), with quarterly amounts and submission counts. It runs **on the server**, so what reaches the browser contains only that one person's rows, with no other person's name or amount. Names are compared case-insensitively.

- `/tools/staff-earnings` (admin): picks a person. The list shows only **current consultants**: people who appear as responsible attorney on a non-closed immigration matter *and* have earnings. Old consultants are hidden from the picker but their cases still count in firm totals.
- `/tools/my-earnings` (staff): the person is `user.clioName`, never the URL. Currently switched off.

### 10.8 UI details
- **Pie chart** (`components/EarningsPie.tsx`): hand-built SVG, no chart library. Slice angles are cumulative fractions; each wedge is a path (`M cx cy L x1 y1 A r r 0 largeArc 1 x2 y2 Z`), with the large-arc flag set when the slice is over half the circle. A single slice that is 100% is drawn as a `<circle>` because an arc whose start and end coincide draws nothing. Slices are `role="button"`, focusable, and respond to Enter/Space; the legend entries are real buttons. Clicking a slice sets which section's details to show.
- **Bonus display rule**: the amount appears only once the quarter reaches the target, but the **count of submitted applications always shows** with a "x more to reach 15" progress hint (motivation, as requested).
- **CSV export**: UTF-8 **BOM** (`﻿`) prepended so Excel reads accents and names correctly. `csvEscape` quotes fields that contain commas, quotes or newlines.

### 10.9 What changed over time (be ready to explain *why*)
The rules were clarified by stakeholders in stages and the code followed:
1. First version: rates and bonus tiers from the commission sheet; 5/month **or** 15/quarter minimum.
2. PR exception: half commission if the PNP was done with the firm. First guessed by matching clients across matters; replaced by reading a Clio custom field (`pnp_with_ipc`) once the firm confirmed that is the source of truth.
3. A chart from an admin showed a different PR scheme ($50, $150, $75). The labels in it turned out to be swapped relative to the sheet, so that change was **reverted**. The lesson is in §15.
4. Follow-on rule: a client's later PR/PNP application earns no new conversion.
5. Bonus minimum simplified to **15 per quarter only**, with the count always shown.

Not modelled yet: review services at half rate, cancelled services, reapplication bonuses.

### 10.10 Known data gaps (useful honesty)
- Many matters have no consultant credited, so most conversion commissions are $0 because the Clio field is blank, not because of a missing rate.
- Commission totals have **not** been reconciled against the finance team's own quarterly sheet.
- Follow-on detection is by client **name**; a spelling difference defeats it, and storing the Clio client id is the more robust fix.

---

## 11. Fee calculator

Files: `app/tools/fee-calculator`, `components/fee-calculator/*`, `lib/fee-calculator/*`. It is **entirely client-side** and touches neither Clio nor the database.

### 11.1 Data-driven pricing (`pricing.ts`)
The pricing sheet (July 2026) is **data only**. Types:
- `AddOn { id, label, fee, unit?, startingAt?, discountable?, noDiscountNote? }`
- `Tier { label, base, refusal? }`
- `Stream` (a service): `tiers` *or* `childBase`/`childAddl` (per-child) *or* `flat`; refusal surcharge; included-items list `incl`; optional `extras`.
- `Category` (e.g. Study Permit, Work Permit, LMIA, PR Express Entry/PNP, PR Sponsorship, Review/PFL/Reconsideration, PR Card): `streams`, `intake` add-ons (complexities known up front), `post` add-ons (charges only if something comes up later), `noDiscount`.

Changing a price means editing numbers in one file; the UI and maths do not change. Reusable add-on sets (`CX_TEMP`, `CX_PR`, …) are declared once and spread into categories.

### 11.2 Quote maths (`quote.ts: buildQuote`)
Pure function: `(category, stream, input) → Quote`. Steps:
1. Base amount by shape: children-only (`childBase + (n-1)*childAddl`, plus refusal surcharge), flat fee, or the selected tier (using the tier's refusal price if the client was previously refused and the stream supports it).
2. Add-on lines for the stream's `extras` and the category's `intake` items.
3. Split lines into **discountable** and **fixed** sums. Discounts apply **only to the discountable part**:
   - family 15% and referral 10% (`Math.round(discountableSum * pct)`),
   - consultation deduction = the consult fee already paid, capped at the discountable sum.
   - **One discount per client; they never stack.**
4. Expedite fee (0 / $750 for 10 business days / $1,000 for 5) is added after the discount, so it is never discounted.
5. `total = discountableSum − discount + fixedSum + expedite`. `post` items are listed as **conditional** and are **not** in the total.

Money is whole dollars (integers); `Math.round` is used for percentages. No floating-point cents.

### 11.3 PDF (`pdf.ts`)
`downloadQuotePdf()` runs in the browser with jsPDF, **loaded by dynamic import** so it doesn't bloat the calculator page. It is built from the **same `Quote` object** the screen shows, so the PDF and screen cannot disagree. A `clean()` helper swaps typographic characters (curly quotes, en/em dashes, `·`) for plain equivalents because jsPDF's built-in fonts cover only basic Western characters. It includes a logo, the included-items checklist (items can be un-ticked), a client note, a disclaimer, and page numbers.

### 11.4 Why separate `quote.ts` from the component
So the maths can be checked on its own with no UI, and so the screen and the PDF share one definition of the total.

---

## 12. MCP endpoint (AI access)

`app/api/mcp/route.ts` hosts a **Model Context Protocol** server as a Next.js route so Claude can answer questions about the live case load.

- **Tools** (all read-only): `get_dashboard_summary`, `find_matters`, `list_not_yet_submitted`, `list_overdue_submissions`, `consultant_workload`, `monthly_submissions`. Implemented in `lib/mcp/queries.ts`, which uses the **same** stage and SLA rules as the dashboard (imported from `lib/dashboard/stages.ts`) so Claude's answers match the screen.
- **Input validation**: `zod` schemas. For example `month` must match `/^\d{4}-(0[1-9]|1[0-2])$/`; `query` has `min(2)`; `segment` is an enum of immigration/school/all.
- **Output safety**: `capped()` returns at most 100 rows and reports `{total, shown}`. Errors come back as readable `isError` messages instead of crashing.
- **Auth**: `withMcpAuth(handler, verifyToken, {required:true})`. `verifyToken` **fails closed** (no `MCP_ACCESS_TOKEN`, or one under 24 characters, means no one gets in), and compares with `crypto.timingSafeEqual` after checking lengths, to avoid timing leaks.
- **Why it bypasses the login proxy**: it is used by an AI client, not a browser, so there is no session cookie. Rotating the token revokes access. It reads with the admin client, so it can see every matter. Treat the token like a master key.

---

## 13. Frontend patterns worth knowing

- **`CollapsiblePanel`** with `defaultOpen`, remembering a person's own choice in their browser. A custom DOM event (`OPEN_PANEL_EVENT`) lets other components open a panel; for example `ConsultantPipelines` uses it so "Open in full list" can open the All matters panel.
- **Custom events as a loose coupling** between sibling client components (`matters-table:preset`).
- **No components defined inside components.** A React lint rule (`react-hooks`, from the React Compiler checks) flags it, because it re-creates the component type on every render and resets state. `CommissionsPanel` therefore uses plain functions `quarterTable(kind)` / `detailTable(kind)` called as expressions, not nested components.
- **`useMemo`** around `computeCommissions` in the client panel keyed on `[matters, year]`.
- **Accessibility**: the pie chart is keyboard-operable with ARIA (`role`, `aria-pressed`, `aria-label`); selects have `aria-label`.
- **Dates**: ISO strings; formatted with an explicit UTC zone; `lastMonths` builds month keys from local date parts, not `toISOString()` (which would shift a boundary with a timezone offset).
- **Formatting**: `toLocaleString('en-CA')` for money; `–` for zero amounts.

---

## 14. Design decisions and trade-offs

| Decision | Why | Trade-off / alternative |
|---|---|---|
| Sync Clio into Postgres instead of querying live | Speed, rate limits, custom aggregation, resilience | Staleness; needs a sync story (manual now, scheduled next) |
| One Next.js app, no separate backend | Small team, one deploy, Server Components keep secrets server-side | Couples long jobs to serverless time limits; hence chunked sync |
| `app_metadata` for roles | Users can't edit it; no extra roles table | Changing a role needs SQL or the admin API; no UI for it |
| Re-check authorization in every page, proxy only checks "signed in" | Defence in depth; matchers can miss routes | Each new page must remember the check; a wrapper/HOC would enforce it |
| Admin (service-role) client after a role check | The finance login needs no table access; some reads need whole-firm data a staff session can't read | A bug here bypasses RLS; the check must come first |
| Build statements on the server | No other person's money ever reaches the browser | Slightly more server work per page |
| Text columns for names (denormalized read model) | Read-heavy, never edited here, no joins | Spelling drift; `nameResolver` workaround |
| Business rules in `lib/`, pure functions | Testable, shared by pages, MCP and CSV | None; the weakness is that tests were not written |
| Hand-built SVG pie, no chart library | Tiny, fully controlled, accessible, no dependency | More code than a library for a two-slice chart |
| Unknown case type pays $0 with a warning, not a guess | Money rules must be explicit | Under-reports until finance supplies rates |
| Marking matters Closed instead of deleting | Monthly counts need them | Table keeps growing; fine at this size |
| Chunked, resumable closed sync driven by the browser | Fits serverless time limits; stateless server | Needs the browser to stay open; a scheduled job would be better |
| Follow-on by client name | No schema change, immediate | Spelling mismatches; Clio client id is the robust version |
| Feature switched off by an empty `roles` list | One-word toggle, code stays deployed, no dead branches | Easy to forget it is off; documented in README and ARCHITECTURE |

---

## 15. War stories (STAR format)

### 15.1 Replacing a 3-minute Clio task scan with a custom field (your headline story)

- **Situation.** Staff needed each matter's limitation date. In Clio it was a **Task** named "Limitations Date", not a field on the matter.
- **Task.** Show it on the dashboard reliably.
- **Obstacle.** Clio's tasks endpoint can't be filtered by task name, matter or matter status. The only way was to page through **every task in the whole account**, paced to Clio's rate limit. One refresh took about **3 minutes**, consumed most of the rate-limit budget, and kept failing in production.
- **Four distinct failures, four root causes**
  1. *Rate limit exceeded* → wrote the rate-limit-aware fetch that reads `X-RateLimit-*` and `Retry-After` and paces itself.
  2. *"page_token out of bounds"* → cursor pagination needed an explicit stable order (`order=id(asc)`).
  3. *Stuck "already running" lock after a hung request* → added request timeouts and a stale-lock guard (10 minutes).
  4. *Failures around 70–89 s* → the per-request timeout was also aborting the response body during a rate-limit sleep. Fixed by pausing **before** the next request via a shared pause timestamp, not between receiving a response and reading it.
- **Decision (the senior move).** Instead of optimizing around the API limitation, change the data model at the source. I had an **"IRCC Deadline" custom date field** added to the matter in Clio, so the value arrives in the existing matter sync the same way Submission Date does: same request, a few seconds, no extra calls.
- **Result.** Deleted the whole refresh path (route, task scan, button, background-progress provider, a permission). Additive migration (`ircc_deadline` column) so old and new code could coexist during deploy. Net: **less code, more reliable, near-instant**. (Honest note: the old scan measured about 138 s in a real test; capture the new sync duration from production before quoting a number.)
- **Why it lands.** Root-cause debugging across several failures, then solving it by changing the process with a non-technical stakeholder, and removing code instead of adding it.

### 15.2 Requirements that moved: the commission rules
- **Situation.** The commission/bonus rules came from a spreadsheet and Slack conversations and were clarified over several days.
- **What happened.** The PR half-commission rule was first inferred by matching clients across matters, then replaced by a Clio custom field once the firm confirmed it. A scenario chart from an admin implied a different PR scheme; I implemented it, then the labels turned out to be **swapped** relative to the sheet, and I **reverted** the change.
- **What I learned / do now.** Pin down the unit and the label of every number before coding it (which of $50/$150 is the *bonus* and which the *commission*), keep each rule in one place (`commissions.ts`) so a rule change is a small diff, write a worked example for each rule and have the business owner confirm it, and compare totals to a known-good sheet. I did not get to a full reconciliation, which I state openly.

### 15.3 Making the money page safe to roll out
- **Situation.** Admins needed to see commissions per person immediately, but staff should not yet.
- **Approach.** Built the staff statement page but switched it off with one empty `roles` list, kept the admin page separate (`staff-earnings`, `roles:['admin']`), and made the page re-check the same list so typing the URL redirects home. Statements are built on the server so even a mistake in the UI could not leak another person's numbers.

---

## 16. Interview questions with answers

**Architecture**

1. *Why sync Clio into your own database rather than call the API live?*
   Speed, rate limits (about 50 requests/60 s shared by everyone), the ability to aggregate over custom fields, and resilience if Clio is slow. The cost is staleness, which I surface by showing the last-sync time and offering a manual sync; a scheduled sync is the next step.

2. *How do you keep the sync correct and repeatable?*
   Upsert by primary key, so repeats converge. Matters absent from the next open/pending fetch are marked Closed rather than deleted. A separate closed-matter sync catches submission dates added after closing. Both are idempotent.

3. *Why did the closed sync need chunking?*
   There can be thousands of closed matters, Clio's rate limit makes it slow, and serverless functions have a time limit. Each call works about 50 seconds, returns a `nextToken`, and the browser keeps calling until `done`. The server is stateless; the token is the state.

4. *Walk me through how you handle Clio's rate limit.*
   `clioFetch` reads `X-RateLimit-Remaining` and `X-RateLimit-Reset`; when remaining is at or under 6 it sets a shared `pauseUntil` so the next request waits for the window to reset. On a 429 it waits `Retry-After` and retries the same request, up to six times. Each request has a 30 s timeout and 3 retries for network blips. The pause happens before the request, never between a response and reading its body.

5. *How do picklist custom fields work in Clio's API?*
   They return the option's internal id, not the text. I fetch the field definitions once per sync, build `id → text` maps, and resolve per matter. Doing it per sync rather than per matter avoids an N+1.

**Security**

6. *How does authorization work, and where can it go wrong?*
   Roles are in `app_metadata` (not user-editable). The proxy only checks "signed in". Each page re-checks with `canOpenTool` or `can`, and data is scoped where it's loaded (staff identity comes from the account, never the URL). It can go wrong if someone adds a page and forgets the check; a wrapper would enforce it.

7. *Why use the service-role client at all?*
   The sync must write, and some reads need whole-firm data a staff session can't see (a bonus depends on the whole firm's submissions per consultant). I use it only server-side and only after a role check, and select a fixed set of columns.

8. *How do you stop one staff member seeing another's commissions?*
   The statement is computed on the server and filtered to the signed-in person's name from their account, so only their rows are ever serialized to the browser. And that page is currently switched off entirely.

9. *How is the MCP endpoint protected?*
   A bearer token, compared with `timingSafeEqual`, failing closed if the secret is missing or short. It's read-only and returns capped results. Rotating the secret revokes access.

10. *What security weaknesses would you fix first?*
    (a) CSV formula injection (neutralize leading `= + - @`), (b) build the OAuth redirect from a configured site URL rather than request headers, (c) a lint rule banning the admin client in client components, (d) check the RLS policies into the repo.

**Business logic**

11. *Explain the bonus rule.* A person earns $50/$70/$100 per submitted application (single/couple/family) only if they submit at least 15 in that calendar quarter. Below that the amount is $0 but the submitted count always shows.

12. *How do you detect a follow-on application?* By client name across all years among PR and PNP matters: the earliest submitted matter is the first; later ones are follow-ons. It's simple but name-based; storing the Clio client id would be sturdier. A PR matter marked Yes on the IPC field is paid at 50% instead.

13. *Why does an unknown case type pay $0 rather than a default?* Money rules must be explicit. A guess could overpay or underpay silently; a warning that lists the missing types prompts finance to supply the rate.

14. *How did you handle changing requirements?* Kept every rule in one pure module, wrote worked examples, confirmed them with the business owner, and reverted a change when its labels turned out to be swapped. I would add unit tests so a rule change shows exactly which numbers moved.

**Frontend and quality**

15. *Server vs client components here?* Pages are Server Components that fetch and authorize; client components handle interactivity (filters, tabs, CSV, the pie). Only plain props cross the boundary, so secrets and out-of-scope data never reach the browser.

16. *How is the fee calculator structured?* Pricing is data (`pricing.ts`), maths is a pure function (`buildQuote`), UI is separate, and the PDF is built from the same `Quote` object so screen and PDF can't disagree. Discounts apply only to the discountable subtotal and never stack.

17. *How did you build the pie chart?* Hand-built SVG: cumulative fractions become angles, each slice is a path with an arc command and a large-arc flag over 50%, a full circle is special-cased because a zero-length arc draws nothing, and slices are focusable buttons with ARIA labels.

18. *How would you test this?* Unit-test `computeCommissions`, `buildQuote` and `normalizeStage` with table-driven cases (the worked examples in §10.5 are ready-made). Add an integration test for the sync mapping using a recorded Clio response, and a test that each tool page redirects the wrong role.

**Scaling and operations**

19. *What breaks first as the firm grows?* Reading all submissions into memory per request (fine at about 2,000 rows, would need SQL aggregation or caching at 100k), the manual sync, and the single Clio connection. Postgres itself is fine.

20. *How would you automate the sync?* A scheduled job (Vercel Cron or a Supabase scheduled function) calling the sync route with a server credential, plus alerting on failure, and a `sync_runs` table recording duration and counts.

21. *What would you do differently?* Write the schema and RLS into the repo from day one, add unit tests for the rules engine early, store the Clio client id, and add a small audit log for who exported what.

---

## 17. Weaknesses, risks and what I would do next

Own these before you are asked; it reads as seniority.

| Area | Issue | Fix |
|---|---|---|
| Tests | No automated tests. Rules were checked with throwaway scripts (24 cases) that are not committed. | Unit tests for `computeCommissions`, `buildQuote`, `normalizeStage`, `toMatterRow`; CI to run them |
| Schema and RLS | Table definitions and policies live only in the Supabase dashboard | Export with `supabase db dump`, commit, and manage via migrations |
| Reconciliation | Commission totals not matched to finance's sheet; some rules not modelled (review services at half, cancelled services, reapplication bonuses) | Reconcile one person-quarter at a time with finance; add the missing rules with examples |
| Data quality | Many matters have no consultant in Clio, so many conversions are $0 | Make the field required in Clio or report completeness |
| Follow-on detection | By client name | Store Clio `client.id` on the matter and match on it |
| Single Clio connection | One token tied to whoever approved it | Authorize from a company-owned service account; alert on refresh failure |
| Freshness | Manual sync only | Scheduled sync and a visible "last synced" on every dashboard |
| Hosting | Vercel Hobby plan, non-commercial, has blocked deployments | Move to a company-owned team plan |
| Security | CSV formula injection; redirect URL from request headers; no guard against importing the admin client in client code | See §16 Q10 |
| Concurrency | Rate-limit pause is per server instance | Shared limiter (Redis/DB) if run on several instances |
| Framework-level authz | Every page must remember its check | A shared guard/wrapper, or a layout-level check per route group |
| Residency | Unconfirmed where Supabase and Vercel run | Confirm Canadian regions for client data |

---

## 18. Cheat sheet: numbers and facts

- Clio rate limit: **~50 requests / 60 s** per token; headroom kept: **6**; max rate-limit waits: **6**; max single wait: **70 s**; request timeout: **30 s**; network retries: **3** (1 s, 2 s backoff).
- Token refresh buffer: **5 minutes** before expiry. One token row (`id = 1`).
- Clio page size: **200**; Supabase page size: **1000** (hard cap per request).
- Closed sync chunk: **~50 s** per call (`TIME_BUDGET_MS`).
- Roles: **3** (admin, staff, finance). Permissions: **3** (sync, export, manageClio). Tools: **6** in the registry. MCP tools: **6**.
- Pipeline stages: **13**; attention stages: **2**; SLA days: study/work/visitor **60**, PR/PNP/citizenship **180**, LMIA **120**, sponsorship **365**.
- Bonus: **$50 / $70 / $100** for 1 / 2 / more than 2 applicants; target **15 per calendar quarter**.
- Conversion: temporary and citizenship **$100 / $150**; economic PR **$150 / $200 / $250**; sponsorship **$250**; LMIA **$200**; PR with IPC = Yes pays **50%**.
- Fee calculator discounts: family **15%**, referral **10%**, consultation deduction; expedite **$750** (10 business days) or **$1,000** (5).
- MCP: token minimum length **24**; result cap **100** rows.
- Data scale: about **1,900** matters with a Submission Date; about **250** with a 2026 Submission Date (about 190 of them immigration); 32 commits since 2026-09-22.
- Stack versions: Next.js **16.3.x**, React **19.2.8**, TypeScript 5, Supabase JS **2.117**, `@supabase/ssr` **0.12**, jsPDF **4.2**, zod **4.6**, Tailwind **4**.

---

## 19. Glossary

- **Clio Manage**: legal practice-management software; the firm's system of record.
- **Matter**: one client case in Clio.
- **Responsible Attorney**: in this firm, the consultant who owns the case.
- **Responsible Staff**: the assistant on the case.
- **Submission Date**: custom field, the date the application was submitted to IRCC; drives "submitted" counts and commissions.
- **IRCC**: Immigration, Refugees and Citizenship Canada; the government body that decides applications.
- **ADR / PFL**: Additional Document Request / Procedural Fairness Letter; IRCC asking for more by a deadline.
- **PR / PNP**: Permanent Residence / Provincial Nominee Program (a provincial route to PR).
- **IPC**: InfoPlace Canada. "PNP completed with IPC" means the provincial application was done by the firm.
- **Conversion**: a client who signed up after a consultation; credited to the consultant.
- **Follow-on application**: a client's later PR/PNP application after an earlier one with the firm.
- **Picklist**: a Clio custom field with fixed options; the API returns the option id.
- **MCP**: Model Context Protocol, a standard that lets AI assistants call tools and read data.
- **RLS**: Row-level security in Postgres/Supabase; rules deciding which rows a user may read.
- **Service-role key**: Supabase's all-powerful server key that bypasses RLS.
- **Server Component / Client Component**: React components that render on the server only, or in the browser with interactivity.
- **`proxy.ts`**: Next.js 16's name for the request-interception file formerly called middleware.
- **Upsert**: insert or update by primary key; makes writes idempotent.
