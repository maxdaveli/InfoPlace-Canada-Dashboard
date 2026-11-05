import { logout } from '@/app/login/actions'
import type { Role } from '@/lib/auth/permissions'

const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  staff: 'Staff',
  finance: 'Finance',
}

export function UserMenu({ email, role }: { email: string; role: Role }) {
  return (
    <form action={logout} className="user-menu">
      <span className="user-chip">
        {email} &middot; {ROLE_LABEL[role]}
      </span>
      <button type="submit" className="link-btn">
        Sign out
      </button>
    </form>
  )
}
