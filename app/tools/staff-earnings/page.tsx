import Link from 'next/link'
import { redirect } from 'next/navigation'
import { MyEarningsPanel } from '@/components/MyEarningsPanel'
import { computeCommissions } from '@/lib/commissions/commissions'
import { buildStatement } from '@/lib/commissions/statement'
import { getCurrentUser } from '@/lib/auth/session'
import { fetchSubmissionsWithHistory } from '@/lib/dashboard/submissions'
import { inSegment } from '@/lib/dashboard/segments'
import { canOpenTool } from '@/lib/tools/registry'
import { createAdminClient } from '@/lib/supabase/admin'

// For admins: the same statement each staff member sees on their own page, for
// whichever person is chosen. Conversion commissions and submission bonuses
// are kept in two separate sections, as on the staff page.
export default async function StaffEarningsPage({
  searchParams,
}: {
  searchParams: Promise<{ person?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')
  if (!canOpenTool(user.role, 'staff-earnings')) redirect('/')

  const { person } = await searchParams

  const thisYear = new Date().getFullYear()
  const years = [thisYear, thisYear - 1]

  const admin = createAdminClient()
  const [{ data, error }, active] = await Promise.all([
    fetchSubmissionsWithHistory(admin, `${thisYear - 1}-01-01`),
    // Who has immigration cases open right now: the current consultants.
    admin.from('matters').select('responsible_attorney, practice_area').neq('status', 'Closed'),
  ])
  if (error) {
    return <div className="p-8 text-red-600">Failed to load figures: {error}</div>
  }
  const submitted = data.flatMap((s) =>
    s.submission_date ? [{ ...s, submission_date: s.submission_date }] : []
  )

  // Everyone who earned something in either year, in name order.
  const names = [
    ...new Set(years.flatMap((y) => computeCommissions(submitted, y).people.map((p) => p.person))),
  ].sort((a, b) => a.localeCompare(b))

  // Only the current consultants are listed: people with immigration cases open
  // in Clio right now. Anyone else on a submitted case (old consultants) is left
  // out here, though their cases still count in the Monthly Submissions totals.
  const currentLower = new Set(
    (active.data ?? [])
      .filter((m) => inSegment(m.practice_area, 'immigration') && m.responsible_attorney)
      .map((m) => (m.responsible_attorney as string).trim().toLowerCase())
  )
  const current = names.filter((n) => currentLower.has(n.trim().toLowerCase()))
  const chosen = current.find((n) => n === person)
  const tab = (n: string) => (
    <Link
      key={n}
      href={`/tools/staff-earnings?person=${encodeURIComponent(n)}`}
      className={n === chosen ? 'tab active' : 'tab'}
      aria-current={n === chosen ? 'page' : undefined}
    >
      {n}
    </Link>
  )

  return (
    <main className="dash">
      <div className="top">
        <div>
          <h1>Staff commissions and bonuses</h1>
          <div className="sub">
            InfoPlace Canada · {chosen ? chosen : 'choose a staff member'}
          </div>
        </div>
      </div>

      <nav className="tabs" aria-label="Current consultants">
        {current.map(tab)}
      </nav>

      <div className="count-note" style={{ marginTop: 0, marginBottom: 12 }}>
        Worked out from Clio and still being checked against the finance sheet. For everyone at
        once, with a download, use Monthly Submissions. Only submitted applications count, in the
        quarter they were submitted. Immigration only.
      </div>

      {current.length === 0 ? (
        <div className="att-empty">No submitted immigration matters yet.</div>
      ) : chosen ? (
        <MyEarningsPanel key={chosen} statements={buildStatement(submitted, years, chosen)} />
      ) : (
        <div className="att-empty">Choose a staff member above to see their statement.</div>
      )}
    </main>
  )
}
