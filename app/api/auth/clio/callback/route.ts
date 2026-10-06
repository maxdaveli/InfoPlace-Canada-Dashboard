import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requirePermission } from '@/lib/auth/session'

export async function GET(request: NextRequest) {
  const denied = await requirePermission('manageClio')
  if (denied) return denied

  const code = request.nextUrl.searchParams.get('code')

  if (!code) {
    return NextResponse.json({ error: 'No code provided' }, { status: 400 })
  }

  const tokenResponse = await fetch('https://app.clio.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: process.env.CLIO_CLIENT_ID!,
      client_secret: process.env.CLIO_CLIENT_SECRET!,
      redirect_uri: process.env.CLIO_REDIRECT_URI!,
    }),
  })

  if (!tokenResponse.ok) {
    const details = await tokenResponse.text()
    return NextResponse.json({ error: 'Token exchange failed', details }, { status: 500 })
  }

  const tokens = await tokenResponse.json()
  const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString()

  const supabase = createAdminClient()
  const { error } = await supabase.from('clio_tokens').upsert({
    id: 1,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: expiresAt,
    updated_at: new Date().toISOString(),
  })

  if (error) {
    return NextResponse.json({ error: 'Failed to store tokens', details: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true, message: 'Clio connected — you can close this tab.' })
}