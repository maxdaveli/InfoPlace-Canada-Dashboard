import type { Role } from './permissions'

// Signing in isn't enough: the account also needs a role assigned by an admin
// (and staff also need their Clio name, which decides which cases they see),
// otherwise it has no access. Shared by every way of signing in, so a new
// one can't let in an account the password form would turn away.
export function accessRole(appMetadata: Record<string, unknown> | undefined): Role | null {
  const role = appMetadata?.role
  const clioName = appMetadata?.clio_name
  if (role === 'admin' || role === 'finance') return role
  if (role === 'staff' && typeof clioName === 'string' && clioName.trim() !== '') return role
  return null
}
