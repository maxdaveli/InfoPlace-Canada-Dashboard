import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getValidClioAccessToken } from '@/lib/clio/token'
import { getLimitationsDateMap } from '@/lib/clio/limitations'
import { withRetry } from '@/lib/clio/retry'
import { requirePermission } from '@/lib/auth/session'

// Runs separately from the main matter sync (app/api/sync/clio) because
// Clio's tasks.json has no way to filter by matter, matter status, or task
// name server-side — the only way to find every "Limitations Date" task is
// to page through the WHOLE account's task list once, paced to stay under
// Clio's rate limit. That takes a couple of minutes, which is too slow to
// bundle into the main sync button every time.
export async function GET() {
  const denied = await requirePermission('sync')
  if (denied) return denied

  const accessToken = await getValidClioAccessToken()
  const supabase = createAdminClient()

  const { data: activeMatters, error } = await supabase
    .from('matters')
    .select('id')
    .neq('status', 'Closed')
  if (error) {
    return NextResponse.json({ error: 'Failed to load active matters', details: error.message }, { status: 500 })
  }

  const activeIds = new Set((activeMatters ?? []).map((m) => m.id))

  let limitationsDates: Map<number, string>
  try {
    limitationsDates = await getLimitationsDateMap(accessToken, activeIds)
  } catch (err) {
    return NextResponse.json(
      { error: 'Failed to fetch limitations dates', details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    )
  }

  if (limitationsDates.size > 0) {
    await withRetry(async () => {
      const updates = [...limitationsDates.entries()].map(([id, limitations_date]) => ({
        id,
        limitations_date,
      }))
      const { error } = await supabase.from('matters').upsert(updates)
      if (error) throw new Error(error.message)
    })
  }

  return NextResponse.json({
    success: true,
    activeMattersChecked: activeIds.size,
    limitationsDatesFound: limitationsDates.size,
  })
}
