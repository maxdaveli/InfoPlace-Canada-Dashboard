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

// The normal sync only fetches open and pending matters, so a matter that was
// closed first and given a Submission Date afterwards would never be seen.
// This reads every closed matter from Clio so Monthly Performance counts them.
//
// There can be thousands, and Clio's rate limit can make it slow, so one call
// works for about a minute and then hands back a token. The page calls again
// with that token until `done` comes back true.
const TIME_BUDGET_MS = 50_000

export async function GET(request: Request) {
  const denied = await requirePermission('sync')
  if (denied) return denied

  try {
    return await runClosedSync(new URL(request.url).searchParams.get('page_token'))
  } catch (err) {
    console.error('[sync/clio/closed] Unexpected failure', err)
    return NextResponse.json(
      {
        error: 'Closed-matter sync failed unexpectedly',
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    )
  }
}

async function runClosedSync(startToken: string | null) {
  const startedAt = Date.now()
  const accessToken = await getValidClioAccessToken()
  const supabase = createAdminClient()
  const applicantCountOptions = await getApplicantCountOptionMap(accessToken)

  const base = `https://app.clio.com/api/v4/matters.json?limit=200&status=closed&fields=${MATTER_FIELDS}`
  let token = startToken
  let synced = 0
  let newSubmissionDates = 0

  while (true) {
    // Only the token comes from the caller; the address stays ours.
    const url = token ? `${base}&page_token=${encodeURIComponent(token)}` : base
    const res = await clioFetch(url, accessToken)

    if (!res.ok) {
      const details = await res.text()
      console.error('[sync/clio/closed] Clio API request failed', res.status, details)
      return NextResponse.json({ error: 'Clio API request failed', details }, { status: 500 })
    }

    const json = await res.json()
    const rows = (json.data as ClioMatter[]).map((m) => toMatterRow(m, applicantCountOptions))

    if (rows.length > 0) {
      // What we already held, to report how many gained a submission date.
      const { data: before, error: beforeError } = await supabase
        .from('matters')
        .select('id, submission_date')
        .in(
          'id',
          rows.map((r) => r.id)
        )
      if (beforeError) throw new Error(`Failed to read existing matters: ${beforeError.message}`)
      const had = new Map((before ?? []).map((r) => [r.id as number, r.submission_date as string | null]))
      for (const row of rows) {
        if (row.submission_date && had.get(row.id) !== row.submission_date) newSubmissionDates++
      }

      await withRetry(async () => {
        const { error } = await supabase.from('matters').upsert(rows)
        if (error) throw new Error(error.message)
      })
      synced += rows.length
    }

    const next: string | null = json.meta?.paging?.next ?? null
    if (!next) return NextResponse.json({ success: true, done: true, synced, newSubmissionDates })

    token = new URL(next).searchParams.get('page_token')
    if (!token) {
      throw new Error('Clio gave a next page without a page token')
    }
    if (Date.now() - startedAt > TIME_BUDGET_MS) {
      return NextResponse.json({
        success: true,
        done: false,
        nextToken: token,
        synced,
        newSubmissionDates,
      })
    }
  }
}
