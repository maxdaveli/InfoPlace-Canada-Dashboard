import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createSessionClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/auth/session'
import { can, dashboardPathFor } from '@/lib/auth/permissions'
import { MattersTable } from '@/components/MattersTable'
import { SyncButton } from '@/components/SyncButton'
import { BarList } from '@/components/BarList'
import {
  AttentionPanel,
  FlaggedMattersPanel,
  OverdueSubmissionsPanel,
} from '@/components/AttentionPanel'
import { KpiRow } from '@/components/KpiRow'
import { MonthlyPerformance, type Submission } from '@/components/MonthlyPerformance'
import { StaffCaseloadBoard } from '@/components/StaffCaseloadBoard'
import { ConsultantPipelines } from '@/components/ConsultantPipelines'
import { StackedBarList } from '@/components/StackedBarList'
import { DashboardTabs } from '@/components/DashboardTabs'
import { SectionNav } from '@/components/SectionNav'
import { AdrPanel } from '@/components/AdrPanel'
import { CollapsiblePanel } from '@/components/CollapsiblePanel'
import {
  ADR_STAGE,
  ATTENTION_STAGES,
  PIPELINE_STAGE_ORDER,
  PRE_SUBMISSION_STAGES,
  STAGE_COLORS,
  SUBMITTED_WAITING_STAGES,
  normalizeStage,
  ordinalColor,
  stageSegments,
} from '@/lib/dashboard/stages'
import { SEGMENT_META, inSegment, type Segment } from '@/lib/dashboard/segments'
import { ASSISTANTS, isAssistant, ownerFieldFor } from '@/lib/dashboard/assistants'

type Matter = {
  id: number
  display_number: string | null
  description: string | null
  client_name: string | null
  responsible_attorney: string | null
  responsible_staff: string | null
  originating_attorney: string | null
  practice_area: string | null
  status: string | null
  matter_stage: string | null
  open_date: string | null
  pending_date: string | null
  close_date: string | null
  location: string | null
  billable: boolean | null
  applicant_count: number | null
  submission_date: string | null
  ircc_deadline: string | null
}

function daysOpen(openDate: string | null): number | null {
  if (!openDate) return null
  return Math.floor((Date.now() - new Date(openDate).getTime()) / (1000 * 60 * 60 * 24))
}

function groupCount<T>(
  items: T[],
  keyFn: (item: T) => string | null
): { label: string; count: number }[] {
  const map = new Map<string, number>()
  for (const item of items) {
    const key = keyFn(item) ?? 'Unassigned'
    map.set(key, (map.get(key) ?? 0) + 1)
  }
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
}

// Newest first. Keys are built from local date parts (not toISOString) so a
// timezone offset can't shift a month boundary.
function lastMonths(count: number): { key: string; label: string }[] {
  const now = new Date()
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    return {
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleString('en-US', { month: 'short', year: 'numeric' }),
    }
  })
}

type SubmissionRow = Omit<Submission, 'submission_date'> & { submission_date: string | null }

// Paged because Supabase returns at most 1000 rows per request.
async function fetchSubmissions(
  supabase: Awaited<ReturnType<typeof createSessionClient>>,
  fromDate: string
): Promise<{ data: SubmissionRow[]; error: string | null }> {
  const all: SubmissionRow[] = []
  const pageSize = 1000
  for (let page = 0; ; page++) {
    const { data, error } = await supabase
      .from('matters')
      .select(
        'id, display_number, client_name, practice_area, matter_stage, status, responsible_attorney, responsible_staff, applicant_count, submission_date'
      )
      .gte('submission_date', fromDate)
      .order('id')
      .range(page * pageSize, page * pageSize + pageSize - 1)
    if (error) return { data: [], error: error.message }
    all.push(...((data ?? []) as SubmissionRow[]))
    if ((data ?? []).length < pageSize) break
  }
  return { data: all, error: null }
}

// `lead` narrows the whole page to one person's cases (their own page, or an
// admin/staff preview of it). Without it this is a team dashboard. A consultant's
// cases are the ones where they're Responsible Attorney; an assistant's, where
// they're Responsible Staff (`by`, taken from the name).
export async function DashboardView({
  segment = 'immigration',
  lead,
}: {
  segment?: Segment
  lead?: string
}) {
  const by = ownerFieldFor(lead)
  const isAssistantPage = by === 'responsible_staff'
  // proxy.ts already turned away anyone not signed in, so reaching here
  // with no user means the account has no role assigned yet.
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')

  // Staff only ever see their own cases: the team dashboards, and anyone
  // else's page, send them back to their own.
  const ownCasesOnly = user.role === 'staff'
  if (ownCasesOnly && lead !== user.clioName) {
    redirect(dashboardPathFor('staff'))
  }

  const supabase = await createSessionClient()
  const firstName = lead?.split(' ')[0]
  const meta = lead
    ? {
        title: ownCasesOnly
          ? 'My caseload'
          : `${lead} — ${isAssistantPage ? 'assistant' : 'consultant'} view`,
        sub: ownCasesOnly
          ? `InfoPlace Canada · ${lead}`
          : `What ${firstName} sees when they sign in`,
      }
    : SEGMENT_META[segment]
  const canSync = can(user.role, 'sync')
  const canExport = can(user.role, 'export')
  const inScope = (m: {
    practice_area: string | null
    responsible_attorney: string | null
    responsible_staff: string | null
  }) => (lead ? m[by] === lead : inSegment(m.practice_area, segment))

  const months = lastMonths(12)
  const rangeStart = `${months[months.length - 1].key}-01`

  const [{ data, error }, submissionsResult] = await Promise.all([
    supabase.from('matters').select('*').neq('status', 'Closed').order('open_date', { ascending: false }),
    // Not scoped to active matters — a matter submitted and closed later
    // should still count toward the month it was submitted.
    fetchSubmissions(supabase, rangeStart),
  ])

  if (error) {
    return <div className="p-8 text-red-600">Failed to load matters: {error.message}</div>
  }
  if (submissionsResult.error) {
    return (
      <div className="p-8 text-red-600">
        Failed to load submission history: {submissionsResult.error}
      </div>
    )
  }

  // Stage names are tidied on every sync, but matters synced before a spelling
  // was recognised (e.g. "ADR- LETTER") still hold the old one until the next
  // sync, so tidy them here too.
  const matters = ((data ?? []) as Matter[])
    .map((m) => ({ ...m, matter_stage: normalizeStage(m.matter_stage) }))
    .filter(inScope)
  // Counted by Submission Date alone, not stage — staff sometimes submit
  // and forget to move the stage off Document Finalization.
  const submissions = submissionsResult.data.filter(inScope)
  const adrCount = matters.filter((m) => m.matter_stage === ADR_STAGE).length
  // Only on the team dashboard: the assistants' caseloads side by side.
  const showAssistants = !lead && segment === 'immigration'
  const assistantMatters = showAssistants
    ? matters.filter((m) => isAssistant(m.responsible_staff))
    : []

  const pipeline = PIPELINE_STAGE_ORDER.map((stage, i) => ({
    label: stage,
    count: matters.filter((m) => m.matter_stage === stage).length,
    color: ordinalColor(i, PIPELINE_STAGE_ORDER.length),
  }))
  // Matches the "Other / no stage" row on each consultant card, so the two
  // sections count the same matters.
  const otherStageCount = matters.filter(
    (m) =>
      !m.matter_stage ||
      (!PIPELINE_STAGE_ORDER.includes(m.matter_stage) &&
        !ATTENTION_STAGES.includes(m.matter_stage))
  ).length
  if (otherStageCount > 0) {
    pipeline.push({ label: 'Other / no stage', count: otherStageCount, color: '#b6aca6' })
  }

  const byLeadConsultant = groupCount(matters, (m) => m[by])
  const byCaseType = groupCount(matters, (m) => m.practice_area)

  const stagesInUse = new Set(matters.map((m) => m.matter_stage).filter(Boolean))
  const stageLegend = STAGE_COLORS.filter((s) => stagesInUse.has(s.stage))

  // Only submissions inside the 12 months shown, as plain rows for the
  // client component to total up and list. The roster is the current active
  // case load, so every lead shows up even with zero submissions in a month.
  const monthKeys = new Set(months.map((m) => m.key))
  const monthlySubmissions: Submission[] = submissions
    .filter((s) => s.submission_date && monthKeys.has(s.submission_date.slice(0, 7)))
    .map((s) => ({ ...s, submission_date: s.submission_date as string }))
  const performanceRoster = byLeadConsultant.map((lead) => lead.label)

  const onHoldCount = matters.filter((m) => m.matter_stage === 'ON HOLD').length
  const reconCount = matters.filter((m) => m.matter_stage === 'RECONSIDERATION').length
  const notYetSubmittedCount = matters.filter((m) => {
    if (!m.matter_stage || !PRE_SUBMISSION_STAGES.includes(m.matter_stage)) return false
    const d = daysOpen(m.open_date)
    return d !== null && d >= 30
  }).length
  const needsAttentionCount = onHoldCount + reconCount + notYetSubmittedCount
  const submittedWaitingCount = matters.filter(
    (m) => m.matter_stage && SUBMITTED_WAITING_STAGES.includes(m.matter_stage)
  ).length

  const kpis = [
    { label: 'Active matters', value: matters.length, foot: 'Open or pending, in Clio' },
    {
      label: 'Needs attention',
      value: needsAttentionCount,
      foot: `${onHoldCount} on hold · ${reconCount} reconsideration · ${notYetSubmittedCount} not yet submitted`,
      critical: needsAttentionCount > 0,
    },
    {
      label: 'Submitted / awaiting decision',
      value: submittedWaitingCount,
      foot: 'With IRCC or in post-submission follow-up',
    },
  ]

  return (
    <main className="dash">
      <div className="top">
        <div className="brandbox">
          <div>
            <h1>{meta.title}</h1>
            <div className="sub">{meta.sub}</div>
          </div>
        </div>
        <div className="top-actions">
          <span className="badge">
            <span className="dot" />
            Live &middot; synced from Clio Manage
          </span>
          {canSync && <SyncButton />}
        </div>
      </div>

      {lead ? (
        !ownCasesOnly && (
          <p className="back-link">
            <Link href="/dashboard">&larr; Back to the team dashboard</Link>
          </p>
        )
      ) : (
        <DashboardTabs active={segment} />
      )}

      <KpiRow kpis={kpis} />

      <SectionNav hasAdr={adrCount > 0} hasAssistants={showAssistants} />

      {/* defaultOpen is what a person sees until they fold or open a panel
          themselves; after that their own choice is remembered in their browser. */}
      <CollapsiblePanel
        id="consultants"
        title="Consultant pipelines"
        desc={
          <>
            Bars share one scale so consultants compare at a glance &middot; click any number to
            list the names
          </>
        }
      >
        <ConsultantPipelines
          matters={matters}
          by={by}
          viewBase={!lead && !ownCasesOnly ? '/dashboard/consultant' : undefined}
        />
      </CollapsiblePanel>

      {showAssistants && (
        <CollapsiblePanel
          id="assistants"
          title="Assistant caseloads"
          desc={
            <>
              Matters each assistant is Responsible Staff on &mdash; the same view as the
              consultants above
            </>
          }
        >
          <ConsultantPipelines
            matters={assistantMatters}
            by="responsible_staff"
            viewBase="/dashboard/assistant"
            cardsShown={ASSISTANTS.length}
            firmTotal={matters.length}
          />
        </CollapsiblePanel>
      )}

      {adrCount > 0 && (
        <CollapsiblePanel
          id="adr"
          title={<>Needs attention &mdash; ADR / PFL ({adrCount})</>}
          desc={<>IRCC has asked for documents or a response &middot; soonest deadline first</>}
        >
          <AdrPanel matters={matters} />
        </CollapsiblePanel>
      )}

      <CollapsiblePanel
        id="not-yet-submitted"
        title={<>Needs attention &mdash; Not Yet Submitted</>}
        desc={<>Matters still in prep that haven&rsquo;t been submitted after 30+ days</>}
      >
        <AttentionPanel matters={matters} />
      </CollapsiblePanel>

      <CollapsiblePanel
        id="flagged"
        title="Flagged Matters"
        desc="On hold or in reconsideration, regardless of submission status"
        defaultOpen={false}
      >
        <FlaggedMattersPanel matters={matters} />
      </CollapsiblePanel>

      <CollapsiblePanel
        id="by-case-type"
        title="Active matters by case type"
        desc="Practice area, across all active matters"
        defaultOpen={false}
      >
        <BarList items={byCaseType} />
      </CollapsiblePanel>

      <CollapsiblePanel
        id="caseload"
        title="Caseload by staff member"
        desc={<>Current active matters per person, by stage &mdash; click a name to expand</>}
        defaultOpen={false}
      >
        <StaffCaseloadBoard
          matters={matters}
          staff={byLeadConsultant.map((o) => o.label)}
          by={by}
        />
      </CollapsiblePanel>

      <CollapsiblePanel
        id="monthly"
        title="Monthly performance by team member"
        desc={`Matters and applications submitted in the selected month, by ${isAssistantPage ? 'responsible staff' : 'responsible attorney'}`}
        defaultOpen={false}
      >
        <MonthlyPerformance
          months={months}
          roster={performanceRoster}
          submissions={monthlySubmissions}
          exportName={`submitted-matters-${lead ? lead.toLowerCase().replace(/[^a-z0-9]+/g, '-') : segment}`}
          canExport={canExport}
          canSync={canSync}
          by={by}
        />
        <div className="count-note">
          Counted by each matter&rsquo;s Submission Date. History only includes matters currently
          in the system that have a Submission Date filled in, so older months can be lower than
          what was really submitted. Sync all matters reads every open, pending and closed matter
          from Clio, so submission dates added after a matter closed are picked up.
        </div>
      </CollapsiblePanel>

      <CollapsiblePanel
        id="past-expected"
        title="Submitted — Past Expected Decision Time"
        desc="Awaiting IRCC longer than the expected processing time for the case type"
        defaultOpen={false}
      >
        <OverdueSubmissionsPanel matters={matters} />
      </CollapsiblePanel>

      <CollapsiblePanel
        id="pipeline"
        title="Pipeline"
        desc="Active matters by stage, in order"
        defaultOpen={false}
      >
        <BarList items={pipeline} />
      </CollapsiblePanel>

      <CollapsiblePanel
        id="all-matters"
        title="All matters"
        desc="Search, filter, and sort every active matter"
        defaultOpen={false}
      >
        <MattersTable matters={matters} />
      </CollapsiblePanel>

      <footer className="site-foot">
        <a href="https://infoplacecanada.ca">infoplacecanada.ca</a>
        <span className="sep">|</span>(519) 900-0199<span className="sep">|</span>
        ask@InfoPlaceCanada.ca
        <div className="tag">InfoPlace Canada · Case Load Dashboard</div>
      </footer>
    </main>
  )
}
