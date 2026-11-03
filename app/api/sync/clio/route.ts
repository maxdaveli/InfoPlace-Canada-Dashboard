import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getValidClioAccessToken } from '@/lib/clio/token'
import { withRetry } from '@/lib/clio/retry'
import { clioFetch } from '@/lib/clio/request'
import {
  getApplicantCountOptionMap,
  MATTER_FIELDS,
  toMatterRow,
  type ClioMatter,
} from '@/lib/clio/matters'
import { requirePermission } from '@/lib/auth/session'

export async function GET() {
  const denied = await requirePermission('sync')
  if (denied) return denied

  try {
    return await runSync()
  } catch (err) {
    // Setup steps (token refresh, picklist lookup, loading previous state)
    // aren't individually caught below, so without this a failure there
    // surfaces as a bare 500 with no message.
    console.error('[sync/clio] Unexpected failure', err)
    return NextResponse.json(
      {
        error: 'Sync failed unexpectedly',
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    )
  }
}

async function runSync() {
  const accessToken = await getValidClioAccessToken()
  const supabase = createAdminClient()
  const applicantCountOptions = await getApplicantCountOptionMap(accessToken)

  // Which matters were Open/Pending as of the last sync, so we can tell
  // afterward which ones disappeared from this run because they were closed
  // in Clio (the sync only fetches status=open,pending, so a newly-closed
  // matter just silently stops appearing rather than coming back with
  // status=Closed).
  const previouslyActiveIds = new Set<number>()
  {
    let page = 0
    const pageSize = 1000
    while (true) {
      const { data, error } = await supabase
        .from('matters')
        .select('id, status')
        .range(page * pageSize, page * pageSize + pageSize - 1)
      if (error) throw new Error(`Failed to load previous matters: ${error.message}`)
      if (!data || data.length === 0) break
      for (const row of data) {
        if (row.status !== 'Closed') previouslyActiveIds.add(row.id)
      }
      if (data.length < pageSize) break
      page++
    }
  }

  let url: string | null = `https://app.clio.com/api/v4/matters.json?limit=200&status=open,pending&fields=${MATTER_FIELDS}`
  let totalSynced = 0
  const syncedIds = new Set<number>()

  while (url) {
    const res = await clioFetch(url as string, accessToken)

    if (!res.ok) {
      const details = await res.text()
      console.error('[sync/clio] Clio API request failed', res.status, details)
      return NextResponse.json(
        { error: 'Clio API request failed', details, totalSynced },
        { status: 500 }
      )
    }

    const json = await res.json()
    const matters: ClioMatter[] = json.data

    const rows = matters.map((m) => toMatterRow(m, applicantCountOptions))
    for (const row of rows) syncedIds.add(row.id)

    try {
      await withRetry(async () => {
        const { error } = await supabase.from('matters').upsert(rows)
        if (error) throw new Error(error.message)
      })
    } catch (err) {
      console.error('[sync/clio] Failed to write to Supabase', err)
      return NextResponse.json(
        {
          error: 'Failed to write to Supabase',
          details: err instanceof Error ? err.message : String(err),
          totalSynced,
        },
        { status: 500 }
      )
    }

    totalSynced += rows.length
    url = json.meta?.paging?.next ?? null
  }

  // Anything that was Open/Pending last sync but didn't come back in this
  // run's status=open,pending fetch was closed in Clio since then. Mark it
  // Closed rather than delete it — every active view already filters
  // status=Closed out, but Monthly Performance intentionally still counts
  // a matter's submission after it closes, which needs the row to still
  // exist.
  const closedIds = [...previouslyActiveIds].filter((id) => !syncedIds.has(id))
  if (closedIds.length > 0) {
    await withRetry(async () => {
      const { error } = await supabase
        .from('matters')
        .update({ status: 'Closed', synced_at: new Date().toISOString() })
        .in('id', closedIds)
      if (error) throw new Error(error.message)
    })
  }

  return NextResponse.json({
    success: true,
    totalSynced,
    newlyClosed: closedIds.length,
  })
}
