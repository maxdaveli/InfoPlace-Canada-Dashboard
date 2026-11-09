import type { SupabaseClient } from '@supabase/supabase-js'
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
      .select(
        'id, display_number, client_id, client_name, practice_area, matter_stage, status, responsible_attorney, responsible_staff, applicant_count, consulted_by, submission_date'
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

// The earliest matter each client had that was submitted, of any case type, by
// Clio client id. A later PR matter for the same client is a client who already
// had an application and turned into a PR one, which earns a reduced conversion
// commission. Matter ids rise in the order matters are created, so a smaller id
// is the earlier matter.
export async function fetchFirstSubmittedMatterByClient(
  supabase: SupabaseClient
): Promise<{ data: Record<number, number>; error: string | null }> {
  const first: Record<number, number> = {}
  const pageSize = 1000
  for (let page = 0; ; page++) {
    const { data, error } = await supabase
      .from('matters')
      .select('id, client_id')
      .not('submission_date', 'is', null)
      .not('client_id', 'is', null)
      .order('id')
      .range(page * pageSize, page * pageSize + pageSize - 1)
    if (error) return { data: {}, error: error.message }
    for (const row of data ?? []) {
      const clientId = row.client_id as number
      if (first[clientId] === undefined || row.id < first[clientId]) first[clientId] = row.id
    }
    if ((data ?? []).length < pageSize) break
  }
  return { data: first, error: null }
}
