# InfoPlace Canada — Unified Practice Management System
## Architecture Notes

### 1. Project Overview

Single internal system replacing Lawmatics (intake/CRM) + Clio Manage (case management) for InfoPlace Canada, an immigration consulting firm. Practitioners are RCICs (regulated by CICC). Client base is ~10,000 contacts. Full historical data migration required from both existing tools.

### 2. Compliance Considerations

- **Regulator:** CICC (College of Immigration and Citizenship Consultants) — trust accounting and record-keeping obligations come from the CICC Code of Professional Conduct, not a provincial law society.
- **Trust accounting: CONFIRMED MANDATORY**, not just likely. Verified against the actual federal regulation (SOR-2022-128, "Code of Professional Conduct for College of Immigration and Citizenship Consultants Licensees"): advance/unearned client funds must go into a separate trust account at an approved institution, per-client deposit/withdrawal records must be kept, a receipt is required for every advance payment, funds may only be used for their stated purpose, the client must be invoiced before any withdrawal, and withdrawal must happen within 30 days of invoicing. This is not conditional on practice area — it applies because the firm takes advance payments (already confirmed via the "1st/2nd/3rd Payment" custom fields found in both Lawmatics and Clio). **This needs to be a first-class part of the v1 data model, not deferred** — the informal custom-field payment tracking currently used in both platforms does not satisfy this regulation on its own.
- **Representative of record:** every matter needs the authorized RCIC tracked (IMM 5476 equivalent), including their CICC membership number.
- **Data residency:** not confirmed as a hard requirement, but defaulting to Canadian-hosted infrastructure (no cost difference) since it strengthens compliance posture for Quebec clients (Law 25) and client trust, even though PIPEDA itself doesn't strictly forbid US hosting. Note: US CLOUD Act jurisdiction follows the company, not the server location — Vercel/Supabase are US companies, so "Canada region" mitigates but doesn't fully eliminate US legal reach.

### 3. Tech Stack (decided)

| Layer | Choice |
|---|---|
| Framework | Next.js (App Router), TypeScript — one codebase, no separate backend service |
| Hosting | Vercel, functions pinned to Montreal (`yul1`) |
| Database | Supabase Postgres, Canada Central region |
| Auth/RBAC | Supabase Auth + Postgres Row-Level Security (enforces ethical walls at the DB layer) |
| File storage | Supabase Storage, same project/region |
| Background jobs | Supabase `pg_cron` |
| PDF/forms | pdf-lib (fills IMM-series fillable PDFs) |
| E-signature | Documenso, self-hosted (avoids per-envelope fees + keeps signed docs in Canadian infra) |
| Transactional/outbound email | TBD provider (Postmark/SES/Resend) — needs SPF/DKIM/DMARC configured on firm domain |

Rationale: all of the above ultimately runs on AWS infrastructure regardless of path chosen (Vercel runs on AWS Lambda/CloudFront/S3; Supabase Cloud runs on AWS). The difference between this stack and a raw-AWS build is *who operates the infrastructure layer* — Vercel/Supabase do it, vs. a solo developer doing it manually. Given single-developer maintenance, managed platforms reduce risk (fewer solo misconfigurations) and cost (~$55–115/mo vs ~$90–150/mo raw AWS).

**New integrations still needed, not yet fully scoped:** SMS/MMS provider (e.g. Twilio), calendar sync (Google/Outlook Calendar API), marketing email sending (CASL-compliant), payment processor (Stripe or similar, trust-compliant if handling retainer funds), LLM API (for AI Q&A bot, phase 2).

### 4. Core Data Model Concepts

**Contact → Lead → Matter continuity.** A single Contact record flows through lead → prospect → client stages; a Matter is created off that same Contact when they engage — no duplicate re-entry between intake and case management (this is the core reason to unify the two tools).

**Flexible custom fields are required, not optional.** Verified against the real Lawmatics account: ~25 pages of Matter custom fields and ~6 pages of Contact custom fields in active use (CRS scores, NOC codes, TEER category, language test scores, PNP eligibility, immigration history/admissibility flags, etc.). The schema cannot be fully fixed/hardcoded — needs a genuine custom-fields framework (EAV pattern or JSONB column) so fields can be added without code changes.

**Practice areas (confirmed complete list, 10 categories):** School Admission, Visa Refusal Management (VRM), Study Permit, Visiting Visa, Work Permit, Permanent Residence, Citizenship, Labour Market Impact Assessment (LMIA), Consultation, general inquiry ("I have a question").

**Document checklists per practice area ("Folder Groups")** — confirmed real examples:
- Permanent Residence: 20-item checklist (birth/marriage certs, language scores, CRS-related docs, Express Entry items)
- Study Permit: 14 items (admission offer, proof of funds, tuition payment, passport, academic docs, study plan, medicals, proof of ties, police clearance, etc.)
- Visiting Visa: 11 items (invitation letter, inviter's status/activity proof, passport, accommodation, proof of funds/ties, etc.)
- Work Permit: 14 items (passport, completion letter, education transcript, employment offer, medical, dependents, etc.)

Design: a reusable "Folder Group" template attachable to one or more practice areas; auto-creates matter document folders on case creation.

**Unified activity timeline.** Every event type (emails, notes, field changes, automation runs, tasks, document uploads) belongs in one `timeline_events` table:
```
timeline_events: id, matter_id, type, created_at, actor, payload (jsonb)
```
`type` = email_sent | email_received | email_opened | note_created | field_changed | automation_step | task_created | document_uploaded | e_signature_sent | ...
Query `WHERE matter_id = X ORDER BY created_at DESC` for the full chronological view — no special-case logic needed, just per-type rendering in the UI.

**Multiple staff-role fields per matter** — confirmed real examples: Matter Owner, Originating Attorney, Lead Attorney (not just one generic "assigned to" field).

**Automation/workflow engine pattern** (confirmed from real Lawmatics automation): Trigger → Delay → Action (e.g. Send Email) → Delay → Action (e.g. Change Attributes) → Exit Condition. Maps cleanly onto `pg_cron` + a workflow state table.

**Note on the Lawmatics → Clio handoff:** Settings → Integrations showed no native Clio connection (only Zoom/Teams, unconnected) — but **confirmed directly by the founders: the sync IS automatic**, so it must run through something outside that native panel (middleware/API-level integration, not visible in the UI we checked). **This is moot for our design regardless** — since we're building one unified system, not two connected ones, there's no second database to sync to. A lead becoming a client is just a status change on the same Contact record within one transaction (update stage, create the Matter row) — not a sync event. The entire category of complexity that "Lawmatics → Clio sync" represents (schema mapping, sync failures, drift between two databases) doesn't exist in the unified design. This is the core value case for unifying the two tools in the first place.

### 5. Email/Communication Architecture

Two complementary mechanisms, confirmed against Lawmatics' real implementation (Settings → Mail Sync):

**A. Own tracked send-and-log system (build first — no external OAuth dependency):**
1. Staff compose email in-app.
2. Backend sends via transactional email provider, from firm's own domain (needs SPF/DKIM/DMARC configured for deliverability).
3. 1×1 tracking pixel embedded → logs `email_opened` on load.
4. Links rewritten through a redirect endpoint → logs `email_clicked` before forwarding.
5. **Reply-To set to a matter-specific tracked address** (e.g. `matter-19087451@mail.firm.com`), not the staff member's real inbox. Replies land on an inbound-email webhook (e.g. AWS SES inbound + Lambda, or Postmark/SendGrid inbound parse), which logs them straight onto the correct matter — deterministic matching via the address itself, no ambiguity.
6. All events write into `timeline_events`.

**B. Full mailbox sync (Gmail/Outlook — phase 2 enhancement, not required for v1):**
- Gmail API (OAuth) or Microsoft Graph API (Outlook/Exchange), per-staff-member connection.
- Push notifications (Gmail Pub/Sub `watch()`, Graph webhook subscriptions) or polling.
- Matches sender/recipient addresses against Contacts table; logs to the matched Matter.
- Requires a Google Cloud project (free) with Gmail API enabled — see Google OAuth section below.

**Recommended sequencing:** the Reply-To trick in (A) already closes the conversation loop without needing OAuth/mailbox sync at all — B is a genuine enhancement (catches emails sent outside the app, e.g. from a staff member's phone) but not a blocker for v1.

### 6. Google OAuth / Gmail API requirements (for phase 2 mailbox sync)

- **Confirmed via DNS (MX records for infoplacecanada.ca resolve to `aspmx.l.google.com` and related Google mail servers): the firm runs on Google Workspace.** No Microsoft/Graph API work needed for the primary mail integration — Gmail API only.
- Requires a Google Cloud Platform project (free to create) with the Gmail API enabled, plus OAuth 2.0 credentials.
- Register the OAuth consent screen as **Internal** — Google skips its app verification review entirely for internal apps, since access is limited to the organization's own users (infoplacecanada.ca accounts only). This is the fast path and what we should plan for.
- External/public app verification (a much heavier process, required for apps requesting sensitive scopes from arbitrary Google accounts) is NOT needed here, since this is single-firm internal tooling.
- No Google API usage cost at this firm's volume.

### 7. AI Features (phase 2, deferred by design)

- **Q&A "Copilot" bot** (internal-facing, read-only, low risk): staff ask natural-language questions; LLM calls a fixed set of predefined tools (not raw SQL) that query Postgres through the same RLS/permission rules as the rest of the app. Good phase-1-adjacent candidate given low risk.
- **Lead scoring** ("Qualify" equivalent): moderate effort, good early candidate.
- **Autonomous outreach** ("Engage" equivalent): deliberately deferred — RCICs are personally accountable to CICC for communications sent under their name. Recommend AI-drafts-for-human-approval rather than fully autonomous sending, at least initially.
- Confirmed via the real account: InfoPlace Canada is not currently using Lawmatics' Merlin AI suite, so there's no existing behavior to replicate here — full flexibility on how far to take this.

### 8. Migration Notes

- ~10,574 contacts in Lawmatics currently (pipeline stage counts sum to this) — consistent with the ~10,000 estimate, and a manageable migration size (no big-data tooling needed).
- Evidence the firm has migrated data before: matter records show `Created By - Universal Migrator`, meaning a prior migration into Lawmatics already happened — may be useful institutional knowledge/precedent.
- Plan uses Vercel serverless function time limits as a constraint: bulk migration import and heavy PDF generation should run as background jobs (`pg_cron` or a standalone script), not inside a single request/response cycle.

### 8b. Clio Manage — Verified Against Real Account

**Matter naming convention:** `{sequential firm-wide number}-{ClientSurname}-{year}: {case description} - {internal short code}`, e.g. `02124-Suglo-24: Visiting Visa Application - VV-2`. Only ~244 matters exist in Clio total (vs ~10,574 Lawmatics contacts) — confirms only hired/converted clients become full Clio matters.

**Matter Stage — full taxonomy confirmed (post-hire application lifecycle, IRCC-process-specific):** ONBOARDING, DOCUMENT GATHERING, DOCUMENT REVIEW, DOCUMENT FINALIZATION, SUBMITTED, BIOMETRIC REQUEST, MEDICAL REQUEST, ADR-LETTER (Additional Document Request, ~= a US RFE), PASSPORT REQUEST, Passport Stamp Confirmed, REFUSED, RECONSIDERATION, GCMS NOTE REQUEST (formal request to view IRCC's internal case notes), READY TO BE CLOSED, ON HOLD. This is the case-processing pipeline, distinct from Lawmatics' sales/intake pipeline — the two systems track genuinely different lifecycle phases and both stage sets are needed in the unified model.

**Practice areas (Clio's list, 12 — differs from Lawmatics' 10, needs reconciliation):** Application Guidance and Review Service, Citizenship, Judiciary Review, LMIA Application, Permanent Residence Application, Profile Creation: EE & PNP, Provincial Nomination Application, School Admission, Sponsorship Application - PR, Study Permit Application, Visiting Visa Application, Work Permit Application. Note: no direct "Consultation" or "VRM" categories here (may map to "Application Guidance and Review Service" / "Judiciary Review"). **Action item:** build a canonical merged practice-area/case-type list reconciling both systems before finalizing the schema.

**Multi-role staff assignment — confirmed with real distinct meaning per role:**
- Responsible attorney — day-to-day handling staff member
- Originating attorney — the person credited with bringing in the matter (often the RCIC/manager, e.g. Florence Akpan across many matters)
- Responsible staff — additional assigned support staff
- Matter notifications — who gets notified on activity (can be multiple people)
- **Important gap identified:** none of these fields explicitly means "RCIC of record" in the regulatory sense (IMM 5476). Clio's labels are generic legal-industry terms reused for an immigration-consulting context. Our data model needs an explicit, unambiguous "Authorized Representative (RCIC)" field, not inferred from a relabeled attorney field.

**Ethical walls are a real, built-in feature:** each matter has `Permissions` (default "Everyone") and `Blocked users` — direct confirmation that per-matter access restriction is expected core functionality, not a nice-to-have.

**Matter-specific inbound email address — direct validation of our email architecture:** every matter gets an auto-generated address like `{hash}+matter{id}@maildrop.clio.com`. Anything emailed there logs straight to that matter. This is exactly the Reply-To pattern already in Section 5 — Clio's real implementation confirms it's the right approach.

**Automated email filing (Settings → Communications) — confirms the full mechanism:**
- Connect inbox via Outlook, Gmail, or Exchange (OAuth-based).
- Auto-files emails by matching against known Contacts.
- Auto-detects thread replies and files them without re-matching.
- Auto-saves attachments into the matter's document folder.
- Filing scope is configurable per user ("Show emails for" setting).
- Confirms Clio has a companion intake/CRM product ("Clio Grow") sharing the same connected-inbox infrastructure — structurally the same two-product split InfoPlace currently has (Lawmatics + Clio Manage).

**Client communications actually run through a secure portal, not raw email — "Clio for Co-Counsel":** the matter Timeline shows entries like "read a secure message," "shared a secure message with [client]," "downloaded a document" — a client-facing portal where documents/folders get shared with custom messages, with read receipts. **Design implication:** add a secure client-portal messaging channel (client logs in to view/reply) alongside the tracked-email system, for post-engagement case communication specifically — email/tracking is better suited to pre-engagement and general correspondence.

**Phone call logging via Dialpad integration** — confirmed a real call log entry ("Call duration via Dialpad: 1m 40s") tied to a matter's Communications log. Worth a VoIP integration (Dialpad or similar) in the phase-2 integration list if call logging is wanted.

**Billing/time tracking is real and in use** — this specific matter was flagged `Billable: Yes, hourly` with real logged time ($917.60 / 45.88h) despite the firm's services generally being flat-fee per earlier Lawmatics findings. Confirms hourly billing is used at least selectively (e.g., for review/consultation services), not exclusively flat fee — the billing model needs to support both.

**Payment tracking currently happens via custom fields, not native invoicing** — this matter shows "1st Payment / 2nd Payment / 3rd Payment / Total Payment / Application Fees" as custom fields, mirroring what was found in Lawmatics. Suggests the firm isn't using either platform's native billing robustly today — worth confirming directly with the firm whether proper structured billing/invoicing is a real v1 requirement or whether the informal custom-field approach reflects how they actually want to keep working.

**Trust accounting is confirmed NOT set up in the firm's Clio account.** Checked directly: the matter Financial section only shows Time/Expenses (no Trust ledger), the global "Create new" menu has no Trust transaction/request option (the standard place it would appear if enabled), and a firm-wide search for "trust" returned nothing related. Combined with the confirmed advance-payment custom fields, this is very likely a real, current compliance gap against SOR-2022-128 — not just a feature gap in our future system. **Recommend flagging this to the founders directly and plainly**, since it may need addressing independent of this project's timeline.

**Conflict checking is a real, active feature here** (unlike Lawmatics where it existed but was unused) — "Run conflict check" / "Link conflict check" directly on the matter.

**KYC (Know Your Client) tracking exists on contact records** — an "Add KYC" action on the client contact, relevant to identity-verification/compliance requirements.

**Related contacts carry relationship labels** — e.g. a client's spouse shown as a distinct contact with "Spouse" relationship type and their own contact info, confirming the same relationship-linking pattern found in Lawmatics.

**Settings → Court Rules exists** — a deadline/rules-calculation feature, not yet explored in depth. Worth a follow-up look given its direct relevance to the deadline-engine design.

**The firm's Clio account currently shows as an active "Clio Work" (AI features) trial** — Clio has its own AI research/strategy tooling, competitively similar in spirit to Lawmatics' Merlin. Not yet in active use by the firm (trial banner, not configured).

### 8c. Phase 1 vs Phase 2 Scope

**Principle — two different meanings of "phase," kept separate on purpose:**
- **Launch/cutover framing (2 phases):** Phase 1 = everything needed before the single coordinated cutover that retires Lawmatics, Clio, and Wix at once (per the rollout strategy in Section 8d). Phase 2 = enhancements layered on afterward.
- **Build planning (Phase 1 broken into milestones):** Phase 1 is too large to treat as one flat bucket — it contains genuinely different tracks of work (backend practice management vs. a public website/SEO rebuild, in particular) and one component (trust accounting) that touches real money and deserves its own careful milestone. Sequencing below is for build order; all milestones still ship together at the single cutover, they are not separate go-lives.

**Phase 1 milestones (build order, one eventual cutover):**
1. **Foundation** — data model, auth/RBAC (Supabase Auth + RLS), infra setup (Vercel + Supabase projects, Canadian region). Nothing user-facing; everything else depends on it.
2. **Core CRM/Intake** — Contact→Lead pipeline, custom intake forms per practice area, practice-area/custom-fields framework, conflict checking.
3. **Case Management** — Matter creation off a Contact, documents + auto-generated folder checklists per practice area, unified Timeline, notes/tasks, e-signature (Documenso).
4. **Trust Accounting & Billing** — its own milestone given the regulatory stakes (SOR-2022-128), not folded into general billing work; billing supports both hourly and flat fee.
5. **Communications** — own tracked email send + matter-specific Reply-To capture, basic client portal (view/reply to shared documents and messages — core mechanism, not full polish).
6. **Website, Booking & Payments** — native replacement for Wix (public site, booking calendar, payment checkout). Genuinely different work (frontend/SEO-heavy vs. backend practice management) — can realistically be built in parallel with milestones 2–5 rather than strictly after. Needs its own staging validation for SEO preservation (redirects, metadata) before ever touching DNS.
7. **Migration & Cutover** — data migration from Lawmatics + Clio validated against originals, parallel/shadow-mode run against real data, staff UAT, then the single coordinated go-live retiring all three legacy systems at once.

**Phase 2 — Enhancements (after cutover):**
- Full Gmail/Outlook mailbox OAuth sync (complements, doesn't replace, Phase 1 email capture)
- AI Q&A "Copilot" bot (low risk — could move earlier if there's appetite)
- AI lead scoring
- AI autonomous outreach (deliberately last — RCIC professional-responsibility concern)
- SMS/MMS (Twilio)
- Calendar sync (Google/Outlook)
- Marketing email campaigns/drip sequences (CASL-compliant)
- Payment processor / online payments polish (Stripe or similar) beyond basic invoicing
- Client portal UX polish, advanced reporting/dashboards

### 8d. Wix — A Third, Previously Unaccounted-For System

The firm's public website runs on Wix, and it's doing far more than hosting — confirmed via direct account review:
- **Wix Forms**: real lead-capture forms ("School Admission - DIY", "In Canada- Google Lead") submitted directly on the site.
- **Wix Bookings**: consultation scheduling (Refusal Consultation, PR Consult, Study In Canada, etc.) — this is the actual public booking calendar, separate from Lawmatics' own booking-form feature.
- **Wix Stores/Payments**: real payments collected directly through Wix checkout, tied to bookings (e.g., a $294 CAD order tied to a booked PR consultation) — a third live payment stream, on top of whatever happens in Clio/Lawmatics.
- **Wix Blog**: SEO content marketing.

**Confirmed: no integration exists between Wix and Lawmatics.** Checked both angles:
- All 6 custom Automations were reviewed — the active, heavily-used one (225 runs) is `Form submitted → Send an email` only, an autoresponder, not a CRM push.
- All 32 installed Apps were reviewed — no Zapier, Make, Lawmatics connector, or generic webhook/integration app present. Only SEO tools, Mailchimp, Zoom, Gmail, and Wix's own native products.

**Implication:** leads captured and payments collected through the website do not automatically reach Lawmatics or our future unified system. This is a more concrete, higher-impact gap than the Lawmatics↔Clio sync question turned out to be (that one was confirmed automatic; this one is confirmed NOT automatic). Someone must be manually re-entering website leads/bookings today, or they're being missed entirely.

**DECIDED: full replacement, not webhook bridge.** Wix's website, booking calendar, and payment checkout get rebuilt natively inside the unified system (Next.js is well-suited for this — server-rendered pages are what makes a site SEO-friendly in the first place). A booking becomes a Lead record directly, in the same database — no integration layer at all, not even temporarily.

**Rollout strategy: build together, launch staged via parallel operation — not a big-bang cutover.**
- Lawmatics, Clio, and Wix all keep running independently, unchanged, for as long as needed.
- The full unified system (practice management + website + booking + payments) gets built as one codebase from the start — no throwaway webhook-bridge code, since there's no interim cutover to bridge.
- Before go-live: validate migrated data (Lawmatics contacts, Clio matters) against the originals; run the new system in parallel/shadow mode against real data before it becomes the system of record; get actual staff (not just the developer) to run real workflows through it (UAT); build and validate the new website on a staging URL — redirects, SEO metadata, content — before DNS ever points to it.
- Single coordinated cutover once all of the above is validated, not a piecemeal migration.

**Real risk worth remembering regardless of this strategy:** the firm's Wix site carries real organic search traffic (confirmed: ~4,000 sessions/30 days, real rankings for terms like "letter of explanation for study permit extension"). The website replacement specifically needs careful URL/redirect/metadata preservation — this is the one piece of the cutover most likely to cause real, hard-to-reverse business damage if rushed.

### 9. Open Questions / To Confirm With Firm

- ~~Is trust accounting in scope for v1, or deferred?~~ **RESOLVED: mandatory per SOR-2022-128, must be in v1.**
- ~~Is the Lawmatics → Clio sync automated or manual?~~ **RESOLVED: confirmed automatic by founders — moot anyway, since the unified system has no second database to sync to.**
- Confirm data residency requirement explicitly (currently defaulting to Canadian hosting regardless — not practice-area-dependent, this default stands either way).
- Full remaining practice-area document checklists (School Admission, Citizenship, LMIA, VRM, Consultation) not yet reviewed — only PR/Study Permit/Visiting Visa/Work Permit confirmed.
- Who is actually the "RCIC of record" on each matter today — none of Clio's existing staff-role fields map cleanly to this; needs a real answer from the firm, not inferred from field labels.
- Is hourly billing genuinely used firm-wide (confirmed on at least one real matter), or was that an exception — affects whether the billing model needs to support both hourly and flat-fee from day one.
- Is the informal custom-field payment tracking (seen in both systems) how the firm wants to keep working, or do they actually want proper structured invoicing/billing in v1?
- Canonical merged practice-area list reconciling Lawmatics' 10 categories and Clio's 12 (they don't map 1:1).
- ~~Is Wix staying as the public-facing website, or is that also being replaced/absorbed?~~ **RESOLVED: full replacement — website, booking, and payments rebuilt natively in the unified system. Wix keeps running unchanged until cutover (see Section 8d). Phase 1 scope.**
- How is website lead/booking data currently getting into Lawmatics, if at all — worth confirming whether this is a known manual process or an unnoticed gap (informs how urgently this webhook work should be prioritized within Phase 1).
