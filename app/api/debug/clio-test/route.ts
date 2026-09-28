import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET() {
  const supabase = createAdminClient()
  const { data: tokenRow } = await supabase
    .from('clio_tokens')
    .select('access_token')
    .eq('id', 1)
    .single()

  if (!tokenRow) {
    return NextResponse.json({ error: 'No stored token' }, { status: 400 })
  }

  // Testing whether Clio's API exposes anything like the UI's Timeline
  // (e.g. "Asha Ali assigned matter stage 'SUBMITTED'" with a timestamp).
  const candidates = [
    'https://app.clio.com/api/v4/activities.json?limit=3',
    'https://app.clio.com/api/v4/matter_stages.json?limit=3',
  ]

  const results: Record<string, unknown> = {}
  for (const url of candidates) {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${tokenRow.access_token}` },
    })
    results[url] = { status: res.status, body: await res.json() }
  }

  return NextResponse.json(results)
}