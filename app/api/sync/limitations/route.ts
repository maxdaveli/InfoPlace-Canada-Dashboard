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

// Two scans at once would double the load on Clio's shared request limit
// (reloading the page and clicking again leaves the first still running on
// the server). This only guards one running server process, which is enough
// for a single local server.
// A full scan takes about 3 minutes. If one has been "running" far longer
// than that it has almost certainly hung, so it no longer blocks a new one.
let runningSince: number | null = null
const STALE_AFTER_MS = 10 * 60 * 1000

export async function GET() {
  const denied = await requirePermission('refreshLimitations')
  if (denied) return denied

  if (runningSince !== null && Date.now() - runningSince < STALE_AFTER_MS) {
    const minutes = Math.max(1, Math.round((Date.now() - runningSince) / 60_000))
    return NextResponse.json(
      {
        error: `A refresh started about ${minutes} min ago is still running — wait for it to finish, then check the dashboard.`,
      },
      { status: 409 }
    )
  }

  const started = Date.now()
  runningSince = started
  try {
    return await refresh()
  } finally {
    // Only clear our own marker, not a newer run's if this one outlived the stale cutoff.
    if (runningSince === started) runningSince = null
  }
}

async function refresh() {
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
