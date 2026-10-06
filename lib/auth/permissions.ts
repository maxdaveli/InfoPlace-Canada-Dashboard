export type Role = 'admin' | 'staff'

// What each role is allowed to do, in one place. Both roles can see the
// dashboards; these are the actions that change data or pull it out of the
// app. Change a role's list here to give staff more (or less).
export type Permission =
  | 'sync' // Sync from Clio, Refresh Limitations Dates
  | 'export' // Download CSV files
  | 'manageClio' // Connect or re-connect the Clio account (OAuth)

const PERMISSIONS: Record<Role, Permission[]> = {
  admin: ['sync', 'export', 'manageClio'],
  staff: [],
}

export function can(role: Role, permission: Permission): boolean {
  return PERMISSIONS[role].includes(permission)
}
