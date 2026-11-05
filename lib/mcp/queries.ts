import { createAdminClient } from '@/lib/supabase/admin'
import {
  APPLICATION_SHARED_STAGE,
  ATTENTION_STAGES,
  PIPELINE_STAGE_ORDER,
  PRE_SUBMISSION_STAGES,
  SUBMISSION_SLA_DAYS,
  SUBMITTED_WAITING_STAGES,
} from '@/lib/dashboard/stages'
import { inSegment, type Segment } from '@/lib/dashboard/segments'

// Read-only data for the MCP tools. Everything here is a SELECT; nothing in
// this file can change data. It uses the server-side Supabase client because
// the MCP route does its own sign-in check (a secret bearer token) instead of
// a browser login. The same rules as the dashboard (stage groups, expected
// decision times) come from lib/dashboard/stages.ts so answers match the screen.

export type SegmentChoice = Segment | 'all'

type Row = {
  id: number
  display_number: string | null
  client_name: string | null
  practice_area: string | null
  matter_stage: string | null
  status: string | null
  responsible_attorney: string | null
  responsible_staff: string | null
  applicant_count: number | null
  open_date: string | null
  submission_date: string | null
  ircc_deadline: string | null
}

const FIELDS =
  'id, display_number, client_name, practice_area, matter_stage, status, responsible_attorney, responsible_staff, applicant_count, open_date, submission_date, ircc_deadline'

const KNOWN_STAGES = new Set([...PIPELINE_STAGE_ORDER, ...ATTENTION_STAGES])
const SLOW_AFTER_DAYS = 30
const MAX_ROWS = 100

function inChoice(row: Row, segment: SegmentChoice): boolean {
  return segment === 'all' || inSegment(row.practice_area, segment)
}

function daysSince(date: string | null): number | null {
  if (!date) return null
  return Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000)
}

function daysUntil(date: string | null): number | null {
  if (!date) return null
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86_400_000)
}

function isOtherStage(r: Row): boolean {
  return !r.matter_stage || !KNOWN_STAGES.has(r.matter_stage)
}

function view(r: Row) {
  return {
    matterNumber: r.display_number,
    client: r.client_name,
    caseType: r.practice_area,
    stage: r.matter_stage ?? 'No stage set',
    status: r.status,
    responsibleAttorney: r.responsible_attorney ?? 'Unassigned',
    responsibleStaff: r.responsible_staff,
    applicants: r.applicant_count,
    daysOpen: daysSince(r.open_date),
    submissionDate: r.submission_date,
    irccDeadline: r.ircc_deadline,
    daysUntilIrccDeadline: daysUntil(r.ircc_deadline),
  }
}

function capped<T>(rows: T[]) {
  return { total: rows.length, shown: Math.min(rows.length, MAX_ROWS), matters: rows.slice(0, MAX_ROWS) }
}

// Supabase returns at most 1000 rows per request, so page through.
async function loadMatters(activeOnly: boolean): Promise<Row[]> {
  const supabase = createAdminClient()
  const all: Row[] = []
  const pageSize = 1000
  for (let page = 0; ; page++) {
    let query = supabase.from('matters').select(FIELDS)
    if (activeOnly) query = query.neq('status', 'Closed')
    const { data, error } = await query
      .order('id')
      .range(page * pageSize, page * pageSize + pageSize - 1)
    if (error) throw new Error(error.message)
    all.push(...((data ?? []) as Row[]))
    if ((data ?? []).length < pageSize) break
  }
  return all
}

// Matters waiting on IRCC, split by whether they can be measured against an
// expected decision time (needs a benchmark for the case type AND a Submission Date).
function measureWaiting(rows: Row[]) {
  const waiting = rows.filter((r) => r.matter_stage && SUBMITTED_WAITING_STAGES.includes(r.matter_stage))
  const noBenchmark = waiting.filter(
    (r) => !r.practice_area || SUBMISSION_SLA_DAYS[r.practice_area] === undefined
  )
  const benchmarked = waiting.filter(
    (r) => r.practice_area && SUBMISSION_SLA_DAYS[r.practice_area] !== undefined
  )
  const missingDate = benchmarked.filter((r) => !r.submission_date)
  const measurable = benchmarked
    .filter((r) => r.submission_date)
    .map((r) => {
      const limit = SUBMISSION_SLA_DAYS[r.practice_area!]
      const daysWaiting = daysSince(r.submission_date)!
      return { row: r, limit, daysWaiting, daysOver: daysWaiting - limit }
    })
  return { waiting, noBenchmark, missingDate, measurable }
}

export async function summary(segment: SegmentChoice) {
  const rows = (await loadMatters(true)).filter((r) => inChoice(r, segment))
  const byStage: Record<string, number> = {}
  for (const r of rows) {
    const key = isOtherStage(r) ? 'OTHER / NO STAGE' : r.matter_stage!
    byStage[key] = (byStage[key] ?? 0) + 1
  }
  const { waiting, noBenchmark, missingDate, measurable } = measureWaiting(rows)
  return {
    segment,
    activeMatters: rows.length,
    byStage,
    needsAttention: {
      onHold: rows.filter((r) => r.matter_stage === 'ON HOLD').length,
      reconsideration: rows.filter((r) => r.matter_stage === 'RECONSIDERATION').length,
      notYetSubmittedOver30Days: rows.filter((r) => slowPreSubmission(r)).length,
    },
    awaitingIrcc: {
      total: waiting.length,
      pastExpectedDecisionTime: measurable.filter((m) => m.daysOver > 0).length,
      withinExpectedTime: measurable.filter((m) => m.daysOver <= 0).length,
      missingSubmissionDate: missingDate.length,
      noExpectedTimeForCaseType: noBenchmark.length,
    },
  }
}

function slowPreSubmission(r: Row): boolean {
  if (!r.matter_stage || !PRE_SUBMISSION_STAGES.includes(r.matter_stage)) return false
  const d = daysSince(r.open_date)
  return d !== null && d >= SLOW_AFTER_DAYS
}

export async function findMatters(query: string, segment: SegmentChoice) {
  const q = query.trim().toLowerCase()
  // Includes closed matters: asking about a specific file shouldn't miss it.
  const rows = (await loadMatters(false)).filter((r) => inChoice(r, segment))
  const hits = rows.filter(
    (r) =>
      (r.client_name ?? '').toLowerCase().includes(q) ||
      (r.display_number ?? '').toLowerCase().includes(q)
  )
  return capped(hits.map(view))
}

export async function notYetSubmitted(minDays: number, segment: SegmentChoice) {
  const rows = (await loadMatters(true)).filter((r) => inChoice(r, segment))
  const hits = rows
    .filter((r) => r.matter_stage && PRE_SUBMISSION_STAGES.includes(r.matter_stage))
    .filter((r) => (daysSince(r.open_date) ?? -1) >= minDays)
    .sort((a, b) => (daysSince(b.open_date) ?? 0) - (daysSince(a.open_date) ?? 0))
  return { minDaysOpen: minDays, ...capped(hits.map(view)) }
}

export async function overdueSubmissions(segment: SegmentChoice) {
  const rows = (await loadMatters(true)).filter((r) => inChoice(r, segment))
  const { measurable, missingDate, noBenchmark, waiting } = measureWaiting(rows)
  const overdue = measurable
    .filter((m) => m.daysOver > 0)
    .sort((a, b) => b.daysOver - a.daysOver)
    .map((m) => ({ ...view(m.row), expectedDays: m.limit, daysWaiting: m.daysWaiting, daysOverExpected: m.daysOver }))
  return {
    awaitingIrccTotal: waiting.length,
    notCheckable: {
      missingSubmissionDate: missingDate.length,
      noExpectedTimeForCaseType: noBenchmark.length,
    },
    pastExpectedDecisionTime: capped(overdue),
  }
}

export async function consultantWorkload(segment: SegmentChoice) {
  const rows = (await loadMatters(true)).filter((r) => inChoice(r, segment))
  const byLead = new Map<string, Row[]>()
  for (const r of rows) {
    const lead = r.responsible_attorney ?? 'Unassigned'
    byLead.set(lead, [...(byLead.get(lead) ?? []), r])
  }
  const stage = (ms: Row[], stages: string[]) =>
    ms.filter((m) => m.matter_stage && stages.includes(m.matter_stage)).length
  const submissionStages = PIPELINE_STAGE_ORDER.slice(PIPELINE_STAGE_ORDER.indexOf('SUBMITTED'))
  return [...byLead.entries()]
    .map(([consultant, ms]) => ({
      consultant,
      active: ms.length,
      onboarding: stage(ms, ['ONBOARDING']),
      documentGathering: stage(ms, ['DOCUMENT GATHERING']),
      documentReview: stage(ms, ['DOCUMENT REVIEW']),
      documentFinalization: stage(ms, ['DOCUMENT FINALIZATION']),
      applicationShared: stage(ms, [APPLICATION_SHARED_STAGE]),
      submittedOrLater: stage(ms, submissionStages),
      otherOrNoStage: ms.filter(isOtherStage).length,
      onHold: stage(ms, ['ON HOLD']),
      reconsideration: stage(ms, ['RECONSIDERATION']),
      notYetSubmittedOver30Days: ms.filter(slowPreSubmission).length,
    }))
    .sort((a, b) => b.active - a.active)
}

export async function monthlySubmissions(month: string, segment: SegmentChoice) {
  // Counted by Submission Date alone, including matters closed since — the
  // same rule as the dashboard's Monthly performance table.
  const rows = (await loadMatters(false)).filter(
    (r) => inChoice(r, segment) && (r.submission_date ?? '').slice(0, 7) === month
  )
  const byAttorney = new Map<string, { matters: number; applications: number }>()
  for (const r of rows) {
    const name = r.responsible_attorney ?? 'Unassigned'
    const cur = byAttorney.get(name) ?? { matters: 0, applications: 0 }
    cur.matters += 1
    cur.applications += r.applicant_count ?? 0
    byAttorney.set(name, cur)
  }
  return {
    month,
    totalMatters: rows.length,
    totalApplications: rows.reduce((s, r) => s + (r.applicant_count ?? 0), 0),
    byAttorney: [...byAttorney.entries()]
      .map(([attorney, v]) => ({ attorney, ...v }))
      .sort((a, b) => b.applications - a.applications),
    ...capped(
      rows
        .sort((a, b) => (b.submission_date ?? '').localeCompare(a.submission_date ?? ''))
        .map(view)
    ),
  }
}
