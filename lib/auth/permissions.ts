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

// Everyone lands on the tools home page after signing in; it lists the tools
// each role can open (see lib/tools/registry.ts).
export function homePathFor(_role: Role): string {
  return '/'
}

// Where each role's dashboard lives: the team view for admins, a consultant's
// own caseload for staff.
export function dashboardPathFor(role: Role): string {
  return role === 'staff' ? '/dashboard/consultant' : '/dashboard'
}
