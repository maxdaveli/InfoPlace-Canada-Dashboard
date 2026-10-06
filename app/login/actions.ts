'use server'

import { redirect } from 'next/navigation'
import { createSessionClient } from '@/lib/supabase/server'

export async function login(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  const supabase = await createSessionClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })

  if (error || !data.user) {
    redirect('/login?error=invalid')
  }

  // Signing in isn't enough: the account also needs a role assigned by an
  // admin, otherwise it has no access.
  const role = data.user.app_metadata?.role
  if (role !== 'admin' && role !== 'staff') {
    await supabase.auth.signOut()
    redirect('/login?error=no-access')
  }

  redirect('/')
}

export async function logout() {
  const supabase = await createSessionClient()
  await supabase.auth.signOut()
  redirect('/login')
}
