import { redirect } from 'next/navigation'
import { CollapsiblePanel } from '@/components/CollapsiblePanel'
import { MonthlyPerformance, type Submission } from '@/components/MonthlyPerformance'
import { SubmissionsMatrix } from '@/components/SubmissionsMatrix'
import { can } from '@/lib/auth/permissions'
import { getCurrentUser } from '@/lib/auth/session'
import { fetchSubmissions, lastMonths } from '@/lib/dashboard/submissions'
import { canOpenTool } from '@/lib/tools/registry'
import { createAdminClient } from '@/lib/supabase/admin'

function formatSynced(iso: string): string {
  return new Date(iso).toLocaleString('en-CA', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Toronto',
  })
}

// The accountant's report: how many matters and applications each consultant
// submitted, month by month. It is the only thing the finance role can open.
export default async function MonthlySubmissionsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')
  if (!canOpenTool(user.role, 'monthly-submissions')) redirect('/')

  const months = lastMonths(12)
  const rangeStart = `${months[months.length - 1].key}-01`

  // Read with the server's own key, after the check above, so this page works
  // without giving the finance login any direct access to the matters table.
  // fetchSubmissions picks only the columns this report needs.
  const admin = createAdminClient()
  const [result, latest] = await Promise.all([
    fetchSubmissions(admin, rangeStart),
    admin.from('matters').select('synced_at').order('synced_at', { ascending: false }).limit(1),
  ])

  if (result.error) {
    return <div className="p-8 text-red-600">Failed to load submissions: {result.error}</div>
  }

  const submissions = result.data.filter((s): s is Submission => s.submission_date !== null)
  const roster = [...new Set(submissions.map((s) => s.responsible_attorney ?? 'Unassigned'))].sort()
  const syncedAt = latest.data?.[0]?.synced_at as string | undefined

  return (
    <main className="dash">
      <div className="top">
        <div>
          <h1>Monthly Submissions</h1>
          <div className="sub">
            InfoPlace Canada · matters and applications submitted, by consultant
          </div>
        </div>
      </div>

      <CollapsiblePanel
        id="submissions-by-month"
        title="Submitted per month"
        desc="Each consultant's figure for the last 12 months, oldest to newest"
      >
        <SubmissionsMatrix months={months} submissions={submissions} />
      </CollapsiblePanel>

      <CollapsiblePanel
        id="submissions-detail"
        title="Month detail"
        desc="Pick a month to see the matters behind each number, and download them"
      >
        <MonthlyPerformance
          months={months}
          roster={roster}
          submissions={submissions}
          exportName="submitted-matters"
          canExport={can(user.role, 'export')}
          canSync={can(user.role, 'sync')}
        />
      </CollapsiblePanel>

      <div className="count-note">
        A matter counts in the month of its Submission Date, whether it is still open or has since
        closed. Applications are the number of applicants on each matter. Both teams are included
        (immigration and school admission).
        {syncedAt && <> Data last synced from Clio {formatSynced(syncedAt)}.</>}
      </div>
    </main>
  )
}
