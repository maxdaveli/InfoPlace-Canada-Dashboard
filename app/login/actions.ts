'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createSessionClient } from '@/lib/supabase/server'
import { homePathFor } from '@/lib/auth/permissions'
import { accessRole } from '@/lib/auth/access'

export async function login(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  const supabase = await createSessionClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })

  if (error || !data.user) {
    redirect('/login?error=invalid')
  }

  const role = accessRole(data.user.app_metadata)
  if (!role) {
    await supabase.auth.signOut()
    redirect('/login?error=no-access')
  }

  redirect(homePathFor(role))
}

// Sends the person to Google to choose an account; Google then returns them to
// /auth/callback. A Google account only gets in if its email matches an account
// an admin has already set up with a role there, same as the password form.
export async function loginWithGoogle() {
  const headerList = await headers()
  const host = headerList.get('x-forwarded-host') ?? headerList.get('host')
  const protocol = headerList.get('x-forwarded-proto') ?? 'http'

  const supabase = await createSessionClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${protocol}://${host}/auth/callback`,
      // A hint to Google to offer work accounts first. Not a security check:
      // the role on the account is what decides access.
      queryParams: { hd: 'infoplacecanada.ca', prompt: 'select_account' },
    },
  })

  if (error || !data.url) redirect('/login?error=google')
  redirect(data.url)
}

export async function logout() {
  const supabase = await createSessionClient()
  await supabase.auth.signOut()
  redirect('/login')
}
