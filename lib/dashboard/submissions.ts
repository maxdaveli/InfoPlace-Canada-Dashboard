import type { SupabaseClient } from '@supabase/supabase-js'
import { PNP_AREA, PR_AREA, SERVICE_AREA } from '@/lib/commissions/commissions'
import type { Submission } from '@/components/MonthlyPerformance'

// Shared by the dashboard's Monthly Performance panel and the finance report,
// so both count a month's submissions the same way.

// Newest first. Keys are built from local date parts (not toISOString) so a
// timezone offset can't shift a month boundary.
export function lastMonths(count: number): { key: string; label: string }[] {
  const now = new Date()
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    return {
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleString('en-US', { month: 'short', year: 'numeric' }),
    }
  })
}

const SUBMISSION_COLUMNS =
  'id, display_number, client_name, practice_area, description, matter_stage, status, responsible_attorney, responsible_staff, applicant_count, consulted_by, pnp_with_ipc, submission_date'

export type SubmissionRow = Omit<Submission, 'submission_date'> & { submission_date: string | null }

// Every matter submitted on or after `fromDate`, open or closed. Paged because
// Supabase returns at most 1000 rows per request.
export async function fetchSubmissions(
  supabase: SupabaseClient,
  fromDate: string
): Promise<{ data: SubmissionRow[]; error: string | null }> {
  const all: SubmissionRow[] = []
  const pageSize = 1000
  for (let page = 0; ; page++) {
    const { data, error } = await supabase
      .from('matters')
      .select(SUBMISSION_COLUMNS)
      .gte('submission_date', fromDate)
      .order('id')
      .range(page * pageSize, page * pageSize + pageSize - 1)
    if (error) return { data: [], error: error.message }
    all.push(...((data ?? []) as SubmissionRow[]))
    if ((data ?? []).length < pageSize) break
  }
  return { data: all, error: null }
}

// Like fetchSubmissions, but for the commission calculation. It also keeps every
// older PR and PNP matter, so a new PR application can be seen to follow an
// earlier one for the same client (a follow-on pays no new conversion commission),
// and it adds the service matters (Application Guidance and Review Service), which
// never get a Submission Date: those come back dated by when they were closed.
export async function fetchSubmissionsWithHistory(
  supabase: SupabaseClient,
  fromDate: string
): Promise<{ data: SubmissionRow[]; error: string | null }> {
  const { data, error } = await fetchSubmissions(supabase, '1900-01-01')
  if (error) return { data: [], error }
  const rows = data.filter(
    (s) =>
      (s.submission_date ?? '') >= fromDate ||
      s.practice_area === PR_AREA ||
      s.practice_area === PNP_AREA
  )

  const pageSize = 1000
  for (let page = 0; ; page++) {
    const { data: services, error: serviceError } = await supabase
      .from('matters')
      .select(SUBMISSION_COLUMNS + ', close_date')
      .eq('practice_area', SERVICE_AREA)
      .is('submission_date', null)
      .gte('close_date', fromDate)
      .order('id')
      .range(page * pageSize, page * pageSize + pageSize - 1)
    if (serviceError) return { data: [], error: serviceError.message }
    for (const s of (services ?? []) as unknown as (SubmissionRow & { close_date: string })[]) {
      const { close_date, ...rest } = s
      rows.push({ ...rest, submission_date: close_date })
    }
    if ((services ?? []).length < pageSize) break
  }
  return { data: rows, error: null }
}
