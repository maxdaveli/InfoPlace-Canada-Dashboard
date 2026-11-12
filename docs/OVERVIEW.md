# The Case Load Dashboard, explained simply

*For leadership and anyone who isn't a developer. Last updated 2026-11-11.*

## In one paragraph

The dashboard is a private website for InfoPlace Canada that takes the cases we already keep in **Clio** and shows them in a way Clio can't: who has how many cases, which ones are stuck, which are overdue with IRCC, how many applications each consultant submitted each month, and what commissions and bonuses that adds up to. We still do all our real work in Clio. The dashboard only *reads* from it and never changes a case.

## What people use it for

| Who | What they get |
|---|---|
| **Florence / management** | The whole firm at a glance: cases by stage, per-consultant workload, a "needs attention" list, deadlines, monthly performance for both the immigration and the school admission teams. |
| **Consultants and assistants** | Their own cases only: where each one is, and what needs action. They can't see anyone else's. |
| **Finance (Merce)** | One report: submissions per consultant per month, conversions, and a quarterly commissions and bonuses table that can be downloaded to Excel. Nothing else. |
| **Anyone quoting a client** | A fee calculator that builds a quote from our current price sheet, applies discounts, and produces a PDF for the client. |

## How it works, in plain terms

1. **We do our work in Clio**, as always.
2. **Someone presses "Sync".** The dashboard asks Clio for the cases and saves a copy in its own database. (It does not update by itself yet.)
3. **Everyone views the saved copy**, so pages load fast and we never overload Clio.
4. **Each person only sees what their role allows.** An account only works if an administrator has switched it on and given it a role. A random person with a company Google account can't get in.

So if a number looks wrong, the first question is usually *"is it wrong in Clio, or did we not sync yet?"* The dashboard is only as good as the information entered in Clio.

## What it depends on

| Piece | What it does | Who should own it |
|---|---|---|
| **Clio** | Where all case information lives | Already the firm's |
| **Supabase** | The database and the login system | Should be a company account |
| **Vercel** | Hosts the website on the internet | Should be a company account |
| **GitHub** | Stores the code | Should be a company-owned organisation |
| **A Clio "connection"** | Lets the dashboard read Clio, tied to one Clio user who approved it | Should be approved by a long-term company login |

## How commissions and bonuses are worked out

The rules below are exactly what the dashboard applies today.

- **Only submitted applications count**, in the quarter they were submitted. Nothing is paid for a case that hasn't been submitted.
- **Conversion commission** goes to the person recorded in Clio as *"Who consulted with Client before sign up"*. This is true even if a different consultant ends up submitting the application. The amount depends on the type of application and how many people are on it.
- **Submission bonus** goes to the consultant who submitted it: single applicant $50, couple $70, family (more than two people) $100. It is only paid once that consultant has submitted at least **5 applications in the month or 15 in the quarter**.
- **PR applications:** if Clio says the PNP application was completed with IPC, the PR conversion commission is **50%**. If not, it's the full amount.
- School admission has no commission rates, so it is kept out of this table.

Every dollar can be traced: under the totals there's a list of the exact cases behind them, with a note explaining each amount, and it can be downloaded.

## What it is not doing yet

Being open about the gaps so nobody is surprised:

- **The commission figures haven't been matched to the finance team's own sheet yet.** First comparisons showed large differences. The likely causes are cases where Clio's "who consulted" field is empty, cases without a submission date, and rules we haven't built. Until this is reconciled, treat the commission table as a draft to check, not as payroll.
- **Review services** (paid at half) and **cancelled services** are not handled yet.
- **Some application types have no commission rate** in our sheet, so they show as $0 with a warning listing which ones.
- **It doesn't sync automatically.** Someone presses the button.
- **The newest changes aren't on the live website yet**, because our hosting account is blocked (see below).

## What the company needs to decide or own

These are the questions to settle so the dashboard doesn't depend on one person:

1. **Hosting account.** The website currently runs on a personal, free-tier hosting account. That plan isn't allowed for business use and has blocked updates. Move it to a **company-owned paid account**, with at least two company administrators.
2. **Who owns each account.** Supabase, Vercel, GitHub and the Clio developer app should all be registered to company emails (for example an IT or admin address), not an individual's personal one.
3. **The Clio connection.** Today it's tied to whoever approved it. If that person leaves, the dashboard stops updating until someone reconnects. Decide who reconnects it and use a long-term login.
4. **Logins.** Each new hire needs an account created and a role set by an administrator; each departure needs the account switched off. Decide who does this and write it down. Passwords shared in chat or email should be changed.
5. **If the developer leaves.** The code, accounts and instructions must be reachable by someone else. This document, the [README](../README.md) and [ARCHITECTURE](../ARCHITECTURE.md) are the handover pack; the owners in point 2 are what make it real.
6. **Reconciling commissions.** Agree who signs off that the dashboard's numbers match the finance sheet, and from which quarter it becomes the official calculation.
7. **Missing rates and rules.** Provide rates for the application types showing $0, and decide how review services, cancellations and reapplications should be paid.

## Is it safe?

- Nobody can see anything without signing in, and an account only works after an administrator gives it a role.
- Staff see only their own cases; finance sees only the one report.
- The dashboard is **read-only toward Clio**: it can't edit, delete or create cases.
- The keys that give full access to the database and to Clio are kept on the server, never in the pages sent to people's browsers or in the code repository.
- One thing to check with whoever manages Supabase: the database's own access rules are not saved in the code repository, so they should be reviewed and written down.
- The data includes client names and case details, so who gets an account matters. Apply the same care as with Clio itself.

## Day-to-day questions

**A number looks wrong.** Check the case in Clio first: is the submission date filled in, is "Who consulted with Client before sign up" filled in, is the number of applicants set? Then press Sync and look again.

**A new consultant joined.** Ask the developer or administrator to create their account and role, and use the exact name they have in Clio.

**A price changed.** The developer updates one price file; no other part of the system is affected.

**A new Clio stage or field was added.** Tell the developer *before* using it in reports. The dashboard has to be taught about it (the Application Shared stage is an example).

**We want it to update automatically.** That's a small addition: a scheduled job that presses Sync for us, for example every morning.
