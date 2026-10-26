import Link from 'next/link'
import { UserMenu } from '@/components/UserMenu'
import type { Role } from '@/lib/auth/permissions'

// The bar across the top of every signed-in page: the firm's name (a link home
// to the tools list), a way back to all tools, and who is signed in.
export function AppHeader({ email, role }: { email: string; role: Role }) {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <Link href="/" className="app-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/infoplace-logo.png" alt="InfoPlace Canada" />
        </Link>
        <nav className="app-nav">
          <Link href="/">All tools</Link>
        </nav>
        <UserMenu email={email} role={role} />
      </div>
    </header>
  )
}
