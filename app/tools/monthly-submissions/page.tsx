import { redirect } from 'next/navigation'
import { CollapsiblePanel } from '@/components/CollapsiblePanel'
import { MonthlyPerformance, type Submission } from '@/components/MonthlyPerformance'
import { DashboardTabs } from '@/components/DashboardTabs'
import { SubmissionsMatrix } from '@/components/SubmissionsMatrix'
import { inSegment, type Segment } from '@/lib/dashboard/segments'
import { can } from '@/lib/auth/permissions'
import { getCurrentUser } from '@/lib/auth/session'
import { fetchSubmissionsWithHistory, lastMonths } from '@/lib/dashboard/submissions'
import { CommissionsPanel } from '@/components/CommissionsPanel'
import { SERVICE_AREA } from '@/lib/commissions/commissions'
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
export default async function MonthlySubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ team?: string }>
}) {
  // Immigration and school admission are reported separately, as on the dashboard.
  const { team } = await searchParams
  const segment: Segment = team === 'school' ? 'school' : 'immigration'

  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')
  if (!canOpenTool(user.role, 'monthly-submissions')) redirect('/')

  const months = lastMonths(12)
  const rangeStart = `${months[months.length - 1].key}-01`
  // Commissions are by calendar quarter, so they can look back to the start of last year.
  const thisYear = new Date().getFullYear()
  const years = [thisYear, thisYear - 1]
  const fetchFrom = `${thisYear - 1}-01-01` < rangeStart ? `${thisYear - 1}-01-01` : rangeStart

  // Read with the server's own key, after the check above, so this page works
  // without giving the finance login any direct access to the matters table.
  // fetchSubmissions picks only the columns this report needs.
  const admin = createAdminClient()
  const [result, latest] = await Promise.all([
    fetchSubmissionsWithHistory(admin, fetchFrom),
    admin.from('matters').select('synced_at').order('synced_at', { ascending: false }).limit(1),
  ])

  if (result.error) {
    return <div className="p-8 text-red-600">Failed to load submissions: {result.error}</div>
  }

  const allSubmitted = result.data.filter((s): s is Submission => s.submission_date !== null)
  // The month views only show the last 12 months; commissions use everything fetched.
  // Service matters are in the commissions only: they have no Submission Date.
  const submissions = allSubmitted.filter(
    (s) =>
      s.submission_date >= rangeStart &&
      inSegment(s.practice_area, segment) &&
      s.practice_area !== SERVICE_AREA
  )
  const roster = [...new Set(submissions.map((s) => s.responsible_attorney ?? 'Unassigned'))].sort()
  const syncedAt = latest.data?.[0]?.synced_at as string | undefined

  return (
    <main className="dash">
      <div className="top">
        <div>
          <h1>Monthly Submissions</h1>
          <div className="sub">
            InfoPlace Canada · {segment === 'school' ? 'school admission team' : 'immigration team'}{' '}
            · matters and applications submitted, by consultant
          </div>
        </div>
      </div>

      <DashboardTabs active={segment} hrefFor={(s) => `/tools/monthly-submissions?team=${s}`} />

      <CollapsiblePanel
        id="submissions-by-month"
        title="Submitted per month"
        desc="Each consultant's figure for the last 12 months, oldest to newest"
      >
        <SubmissionsMatrix key={segment} months={months} submissions={submissions} />
      </CollapsiblePanel>

      <CollapsiblePanel
        id="submissions-detail"
        title="Month detail"
        desc="Pick a month to see the matters behind each number, and download them"
      >
        <MonthlyPerformance
          key={segment}
          months={months}
          roster={roster}
          submissions={submissions}
          exportName={`submitted-matters-${segment}`}
          canExport={can(user.role, 'export')}
          canSync={can(user.role, 'sync')}
          showConversions
        />
      </CollapsiblePanel>

      {segment === 'immigration' && (
        <CollapsiblePanel
          id="commissions"
          title="Commissions and bonuses"
          desc="Per consultant, by quarter. Only submitted applications count, in the quarter they were submitted (service matters, in the quarter they were closed)"
        >
          <CommissionsPanel
            matters={allSubmitted}
            years={years}
            canExport={can(user.role, 'export')}
          />
          <div className="count-note">
            Conversion commission goes to whoever consulted with the client before sign-up, by case
            type and number of applicants. A PR application where &ldquo;Was PNP App completed with
            IPC&rdquo; says yes in Clio pays 50%. Otherwise, a later PR or PNP application for a
            client who already had one earns no new conversion commission. The submission bonus goes
            to the responsible attorney who submitted it (single $50, couple $70, family $100), and
            is only paid once they have submitted 15 applications in the quarter (the number
            submitted is always shown). Service matters (Application Guidance and Review Service)
            have no Submission Date, so they count when closed; reconsideration, ADR and PFL pay the
            full bonus and review services pay half, read from the matter description. School
            admission has no commission rates, so it is not included.
          </div>
        </CollapsiblePanel>
      )}

      <div className="count-note">
        A matter counts in the month of its Submission Date, whether it is still open or has since
        closed. Applications are the number of applicants on each matter. A conversion is credited
        to the person who consulted with the client before sign-up, in the month the matter was
        submitted, even if someone else submitted it. School admission matters are counted on their
        own tab, not in the immigration figures.
        {syncedAt && <> Data last synced from Clio {formatSynced(syncedAt)}.</>}
      </div>
    </main>
  )
}
