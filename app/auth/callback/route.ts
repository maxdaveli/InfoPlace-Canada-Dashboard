import { NextResponse } from 'next/server'
import { createSessionClient } from '@/lib/supabase/server'
import { homePathFor } from '@/lib/auth/permissions'
import { accessRole } from '@/lib/auth/access'

// Where Google sends people back to after they choose an account. Trades the
// one-time code for a login session, then applies the same rule as the
// password form: no role on the account, no access.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const fail = (error: string) => NextResponse.redirect(`${origin}/login?error=${error}`)

  if (!code) return fail('google')

  const supabase = await createSessionClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  if (error || !data.user) return fail('google')

  const role = accessRole(data.user.app_metadata)
  if (!role) {
    await supabase.auth.signOut()
    return fail('no-access')
  }

  return NextResponse.redirect(`${origin}${homePathFor(role)}`)
}
