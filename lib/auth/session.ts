import { NextResponse } from 'next/server'
import { createSessionClient } from '@/lib/supabase/server'
import { can, type Permission, type Role } from './permissions'

export type CurrentUser = {
  id: string
  email: string
  role: Role
  // For staff: their name exactly as Clio spells it in "Responsible
  // Attorney" (e.g. "Omaima Junaid"). It decides which cases they can see.
  clioName: string | null
  // A staff account an admin has also let see every consultant's pipelines
  // (app_metadata.team_pipelines = true). Only the pipelines: no commissions,
  // no monthly report. Admins already see everything, so it is false for them.
  teamPipelines: boolean
}

// Returns the signed-in person, or null if nobody is signed in OR the
// account isn't set up yet. The role (and, for staff, their Clio name) comes
// from app_metadata, which only an admin (or the database) can set — a person
// can't edit their own — so an account someone created for themselves never
// gets in. A staff account with no Clio name is treated as not set up, since
// without it we couldn't tell which cases are theirs.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createSessionClient()
  // getUser() asks Supabase to verify the session, unlike reading the cookie.
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const role = user.app_metadata?.role
  const base = { id: user.id, email: user.email ?? '' }

  if (role === 'admin' || role === 'finance') {
    return { ...base, role, clioName: null, teamPipelines: false }
  }
  if (role === 'staff') {
    const name = user.app_metadata?.clio_name
    if (typeof name !== 'string' || !name.trim()) return null
    return {
      ...base,
      role,
      clioName: name.trim(),
      teamPipelines: user.app_metadata?.team_pipelines === true,
    }
  }
  return null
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
