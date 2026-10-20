'use server'

import { redirect } from 'next/navigation'
import { createSessionClient } from '@/lib/supabase/server'
import { homePathFor } from '@/lib/auth/permissions'

export async function login(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  const supabase = await createSessionClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })

  if (error || !data.user) {
    redirect('/login?error=invalid')
  }

  // Signing in isn't enough: the account also needs a role assigned by an
  // admin (and staff also need their Clio name, which decides which cases
  // they see), otherwise it has no access.
  const role = data.user.app_metadata?.role
  const clioName = data.user.app_metadata?.clio_name
  const hasAccess =
    role === 'admin' ||
    (role === 'staff' && typeof clioName === 'string' && clioName.trim() !== '')
  if (!hasAccess) {
    await supabase.auth.signOut()
    redirect('/login?error=no-access')
  }

  redirect(homePathFor(role))
}

export async function logout() {
  const supabase = await createSessionClient()
  await supabase.auth.signOut()
  redirect('/login')
}
