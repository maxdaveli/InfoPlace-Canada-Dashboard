import { redirect } from 'next/navigation'
import { login, loginWithGoogle } from './actions'
import { SubmitButton } from '@/components/SubmitButton'
import { getCurrentUser } from '@/lib/auth/session'
import { homePathFor } from '@/lib/auth/permissions'

const MESSAGES: Record<string, string> = {
  invalid: 'Incorrect email or password.',
  'no-access': "This account doesn't have access yet. Ask an admin to set it up.",
  google: "Google sign-in didn't work. Try again, or use your email and password.",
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

        <div className="login-or">
          <span>or</span>
        </div>
        {/* formNoValidate: the email and password boxes above are not needed to use Google. */}
        <button type="submit" formAction={loginWithGoogle} formNoValidate className="google-btn">
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
            <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
            <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
          </svg>
          Sign in with Google
        </button>
      </form>
    </main>
  )
}
