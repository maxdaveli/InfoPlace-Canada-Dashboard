# InfoPlace Canada — Case Load Dashboard

An internal web app that reads the firm's cases from **Clio Manage** and turns them into live dashboards, a fee calculator, and a monthly submissions / commissions report for finance.

| If you are… | Read |
|---|---|
| Leadership, or anyone who wants the plain-English version | [docs/OVERVIEW.md](docs/OVERVIEW.md) |
| A developer taking this over | this file, then [ARCHITECTURE.md](ARCHITECTURE.md) |
| Curious about the older "one system replaces Lawmatics + Clio" plan | [docs/future-platform-plan.md](docs/future-platform-plan.md) (planning notes, not built) |

> **Heads-up for contributors:** this project uses Next.js 16, which has breaking changes from earlier versions. Before writing framework code, read the matching guide in `node_modules/next/dist/docs/` (see [AGENTS.md](AGENTS.md)).

## What it does

- **Case Load Dashboard** — pipeline by stage, per-consultant and per-assistant caseloads, a needs-attention list (on hold, reconsideration, not submitted after 30+ days, overdue IRCC decisions, ADR/PFL deadlines), and monthly performance. Separate tabs for the immigration team and the school admission team.
- **Fee Calculator** — builds a client quote from the current pricing sheet, applies discounts, and downloads it as a PDF.
- **Monthly Submissions** (finance) — matters and applications submitted per consultant per month, consultation conversions, and a quarterly **commissions and bonuses** table, all downloadable as CSV.
- **Read-only AI access (MCP)** — an endpoint that lets Claude answer questions about the live case load.

## Tech stack

Next.js 16 (App Router, React 19, TypeScript) · Supabase (Postgres + Auth) · Clio Manage API v4 · Tailwind CSS 4 · jsPDF · deployed on Vercel.

## Run it locally

Requirements: Node.js 20+ and access to the firm's Supabase project.

```bash
npm install
```

Create `.env.local` in the project root (never commit it):

| Variable | What it is |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase public (anon) key. Used for logins and normal reads |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase **secret** key. Server only; bypasses database rules. Used by the Clio sync and the finance report |
| `CLIO_CLIENT_ID` | Clio developer-app client id |
| `CLIO_CLIENT_SECRET` | Clio developer-app secret |
| `CLIO_REDIRECT_URI` | Must exactly match the redirect URI registered in the Clio app, e.g. `https://<host>/api/auth/clio/callback` |
| `MCP_ACCESS_TOKEN` | Long random secret that the `/api/mcp` endpoint requires as a bearer token |

```bash
npm run dev      # http://localhost:3000
npm run build    # production build
npm run lint     # eslint
```

There is no automated test suite yet. Type-check with `npx tsc --noEmit`.

## First-time setup of a new environment

1. **Supabase**: create the `matters` and `clio_tokens` tables (see [Database](ARCHITECTURE.md#5-database)) and turn on the Google provider under Authentication if you want Google sign-in.
2. **Create accounts**: staff accounts come from `scripts/create-staff-accounts.mjs`; admin and finance accounts are set by hand (see [Accounts and roles](#accounts-and-roles)).
3. **Connect Clio**: sign in as an admin and open `/api/auth/clio/login`. Approve access in Clio. The tokens are stored in `clio_tokens` and refresh themselves from then on.
4. **First sync**: open the dashboard and press **Sync**, then, on the Monthly Submissions page, **Sync all matters** (this also pulls closed matters).

## Accounts and roles

Signing in is not enough. An account needs a **role in its `app_metadata`**; without one it is turned away.

| Role | Sees | Can do |
|---|---|---|
| `admin` | Everything: whole-firm dashboard, fee calculator, monthly submissions, and each staff member's commissions and bonuses (`/tools/staff-earnings`) | sync, export CSV, connect Clio |
| `staff` | Only their own cases (matched by `clio_name`, their name exactly as Clio spells it), the fee calculator, and, once switched on, **their own** commissions and bonuses (`/tools/my-earnings`, currently off; see `lib/tools/registry.ts`) | sync |
| `finance` | Only the Monthly Submissions report (opens straight to it) | sync, export CSV |

Set a role in the Supabase SQL editor (replace the email):

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'someone@infoplacecanada.ca';
```

For `staff`, also include `"clio_name":"Their Name As In Clio"`. Staff accounts are created in bulk with:

```powershell
$env:STAFF_PASSWORD = '<at least 8 characters>'
node --env-file=.env.local scripts/create-staff-accounts.mjs
```

**Extra access for one person.** A staff account can also be allowed to see every consultant's pipelines (the **Team Pipelines** tile, `/dashboard/pipelines`; pipelines only, no commissions or monthly report) by adding `"team_pipelines": true` to its `app_metadata`:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"team_pipelines":true}'::jsonb
where email = 'someone@infoplacecanada.ca';
-- to take it away again:
update auth.users set raw_app_meta_data = raw_app_meta_data - 'team_pipelines' where email = 'someone@infoplacecanada.ca';
```

Google sign-in works only for an email that already has an account with a role, so an unknown `@infoplacecanada.ca` Google account is turned away.

## Where things live

```
app/                 Pages and API routes (Next.js App Router)
  dashboard/         Case load dashboards (team, consultant, assistant, school admission)
  tools/             Fee calculator, monthly submissions
  api/sync/clio/     Clio -> database sync (open/pending, and closed matters)
  api/auth/clio/     Connect the firm's Clio account (OAuth)
  api/mcp/           Read-only MCP endpoint for Claude
components/          React UI
lib/auth/            Roles, permissions, session helpers
lib/clio/            Clio API: tokens, rate-limited fetch, matter -> database row
lib/dashboard/       Stage rules, team split, submissions/conversions helpers
lib/commissions/     Commission and bonus rules
lib/fee-calculator/  Pricing data, quote logic, PDF
lib/tools/registry.ts  The list of tools on the home page and who may open each
proxy.ts             Login gate that runs before every request
scripts/             One-off admin scripts
```

## Common changes

| I want to… | Change |
|---|---|
| Update fee-calculator prices | `lib/fee-calculator/pricing.ts` (data only) |
| Update commission rates or the bonus rules | `lib/commissions/commissions.ts` |
| Add a Clio stage | `lib/dashboard/stages.ts` (order, colour, whether it counts as "submitted") and the columns in `components/ConsultantPipelines.tsx` |
| Pull another Clio custom field | `lib/clio/matters.ts` (field name, option map, row), add the column in Supabase, then re-sync |
| Give an assistant their own page | add their exact Clio name to `ASSISTANTS` in `lib/dashboard/assistants.ts` |
| Add a tool to the home page | build it under `app/tools/<id>`, then add one entry in `lib/tools/registry.ts` |
| Change what a role may do | `lib/auth/permissions.ts` |

## Deployment

Hosted on Vercel, connected to the GitHub repository. The project is meant to deploy from `master` on push (confirm the Git integration in the Vercel project settings). Set the environment variables above in the Vercel project. The Clio redirect URI and the Google sign-in redirect URL must be updated whenever the domain changes.

**Open item:** the Vercel account currently in use is a personal Hobby plan, which is not licensed for commercial use and has blocked deployments. The account should be moved to a company-owned plan. See the handover checklist in [docs/OVERVIEW.md](docs/OVERVIEW.md#what-the-company-needs-to-decide-or-own).

## Known gaps

- Commission figures have not yet been reconciled against the finance team's own quarterly sheet.
- Review services are paid at full rate in the calculation (the sheet says half); cancelled services are not detected.
- Some case types have no conversion rate and show as $0 with a warning.
- No automated tests. The row-level security policies in Supabase are not stored in this repository.
