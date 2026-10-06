import { logout } from '@/app/login/actions'
import type { Role } from '@/lib/auth/permissions'

export function UserMenu({ email, role }: { email: string; role: Role }) {
  return (
    <form action={logout} className="user-menu">
      <span className="user-chip">
        {email} &middot; {role === 'admin' ? 'Admin' : 'Staff'}
      </span>
      <button type="submit" className="link-btn">
        Sign out
      </button>
    </form>
  )
}
