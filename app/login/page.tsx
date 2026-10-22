import { redirect } from 'next/navigation'
import { login } from './actions'
import { SubmitButton } from '@/components/SubmitButton'
import { getCurrentUser } from '@/lib/auth/session'
import { homePathFor } from '@/lib/auth/permissions'

const MESSAGES: Record<string, string> = {
  invalid: 'Incorrect email or password.',
  'no-access': "This account doesn't have access yet. Ask an admin to set it up.",
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const current = await getCurrentUser()
  if (current) redirect(homePathFor(current.role))

  const { error } = await searchParams
  const message = error ? MESSAGES[error] : undefined

  return (
    <main className="login-wrap">
      <form action={login} className="login-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="brand-logo" src="/infoplace-logo.png" alt="InfoPlace Canada" />
        <h1>Case load dashboard</h1>
        <div className="sub">Sign in to see your team&rsquo;s cases</div>

        {message && (
          <div className="login-error" role="alert">
            {message}
          </div>
        )}

        <label>
          Email
          <input name="email" type="email" required autoComplete="username" autoFocus />
        </label>
        <label>
          Password
          <input name="password" type="password" required autoComplete="current-password" />
        </label>

        <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
      </form>
    </main>
  )
}
