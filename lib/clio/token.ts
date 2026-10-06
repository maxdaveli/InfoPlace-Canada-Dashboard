import { createAdminClient } from '@/lib/supabase/admin'

// Returns a valid Clio access token, transparently refreshing it if it's
// expired or about to expire. Callers never need to think about refresh.
export async function getValidClioAccessToken(): Promise<string> {
  const supabase = createAdminClient()
  const { data: tokenRow, error } = await supabase
    .from('clio_tokens')
    .select('access_token, refresh_token, expires_at')
    .eq('id', 1)
    .single()

  // PGRST116 = the query ran fine but there's no row. Any other error means
  // the lookup itself failed (network, Supabase down), which is not the same
  // as having no token and shouldn't send anyone off to redo the OAuth flow.
  if (error && error.code !== 'PGRST116') {
    throw new Error(`Could not read the stored Clio token from Supabase: ${error.message}`)
  }
  if (!tokenRow) {
    throw new Error('No stored Clio token — complete the OAuth flow at /api/auth/clio/login first')
  }

  const expiresAt = new Date(tokenRow.expires_at).getTime()
  const bufferMs = 5 * 60 * 1000 // refresh 5 minutes before actual expiry

  if (expiresAt - Date.now() > bufferMs) {
    return tokenRow.access_token
  }

  const res = await fetch('https://app.clio.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: tokenRow.refresh_token,
      client_id: process.env.CLIO_CLIENT_ID!,
      client_secret: process.env.CLIO_CLIENT_SECRET!,
    }),
  })

  if (!res.ok) {
    throw new Error(`Failed to refresh Clio token: ${await res.text()}`)
  }

  const tokens = await res.json()
  const newExpiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString()

  await supabase.from('clio_tokens').upsert({
    id: 1,
    access_token: tokens.access_token,
    // Clio may or may not issue a new refresh token on refresh — keep the old one if not.
    refresh_token: tokens.refresh_token ?? tokenRow.refresh_token,
    expires_at: newExpiresAt,
    updated_at: new Date().toISOString(),
  })

  return tokens.access_token
}
