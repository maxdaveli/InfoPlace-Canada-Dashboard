// Admin sees the whole firm. Staff see only their own cases: where they are
// the responsible attorney in Clio, matched by the name on their account.
// That scoping is enforced where the data is loaded (and in the database), not here.
export type Role = 'admin' | 'staff'

// What each role is allowed to do, in one place. These are the actions that
// change data or pull it out of the app. Change a role's list to give it more
// (or less).
export type Permission =
  | 'sync' // Sync from Clio: quick (a few requests), safe to repeat
  | 'refreshLimitations' // Refresh Limitations Dates: ~3 minutes, uses most of Clio's request limit
  | 'export' // Download CSV files
  | 'manageClio' // Connect or re-connect the Clio account (OAuth)

const PERMISSIONS: Record<Role, Permission[]> = {
  admin: ['sync', 'refreshLimitations', 'export', 'manageClio'],
  staff: ['sync', 'refreshLimitations'],
}

export function can(role: Role, permission: Permission): boolean {
  return PERMISSIONS[role].includes(permission)
}

// Where each role lands after signing in.
export function homePathFor(role: Role): string {
  return role === 'staff' ? '/consultant' : '/'
}
