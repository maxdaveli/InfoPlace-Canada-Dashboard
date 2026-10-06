import { NextResponse } from 'next/server'
import { createSessionClient } from '@/lib/supabase/server'
import { can, type Permission, type Role } from './permissions'

export type CurrentUser = { id: string; email: string; role: Role }

// Returns the signed-in person, or null if nobody is signed in OR the
// account has no role yet. The role comes from app_metadata, which only an
// admin (or the database) can set — a person can't edit their own — so an
// account someone created for themselves never gets in.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createSessionClient()
  // getUser() asks Supabase to verify the session, unlike reading the cookie.
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const role = user.app_metadata?.role
  if (role !== 'admin' && role !== 'staff') return null

  return { id: user.id, email: user.email ?? '', role }
}

// For route handlers: returns an error response to send back, or null if the
// caller is allowed to continue.
export async function requirePermission(permission: Permission): Promise<NextResponse | null> {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  if (!can(user.role, permission)) {
    return NextResponse.json({ error: 'Not allowed for your account' }, { status: 403 })
  }
  return null
}
