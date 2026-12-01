import { redirect } from 'next/navigation'
import { MyEarningsPanel } from '@/components/MyEarningsPanel'
import { buildStatement } from '@/lib/commissions/statement'
import { getCurrentUser } from '@/lib/auth/session'
import { fetchSubmissionsWithHistory } from '@/lib/dashboard/submissions'
import { canOpenTool } from '@/lib/tools/registry'
import { createAdminClient } from '@/lib/supabase/admin'

// A staff member's own commissions and bonuses, and only theirs. The person comes
// from their account (never the address), and the statement is worked out here on
// the server, so nobody else's cases or amounts are ever sent to their browser.
export default async function MyEarningsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')
  if (!canOpenTool(user.role, 'my-earnings') || !user.clioName) redirect('/')

  const thisYear = new Date().getFullYear()
  const years = [thisYear, thisYear - 1]

  // A staff login can only read its own cases through the database rules, and a
  // bonus depends on the whole firm's submissions per consultant, so this reads
  // with the server's key after the check above.
  const { data, error } = await fetchSubmissionsWithHistory(createAdminClient(), `${thisYear - 1}-01-01`)
  if (error) {
    return <div className="p-8 text-red-600">Failed to load your figures: {error}</div>
  }

  const submitted = data.flatMap((s) => (s.submission_date ? [{ ...s, submission_date: s.submission_date }] : []))
  const statements = buildStatement(submitted, years, user.clioName)

  return (
    <main className="dash">
      <div className="top">
        <div>
          <h1>My commissions and bonuses</h1>
          <div className="sub">InfoPlace Canada · {user.clioName}</div>
        </div>
      </div>

      <div className="count-note" style={{ marginTop: 0, marginBottom: 12 }}>
        These figures are worked out from Clio and are still being checked by finance. If
        something looks wrong, check the case in Clio (Submission Date, who consulted before
        sign-up, number of applicants) and tell finance. Their statement is the final word.
        Only submitted applications count, in the quarter they were submitted. Immigration only.
      </div>

      <MyEarningsPanel statements={statements} />
    </main>
  )
}
