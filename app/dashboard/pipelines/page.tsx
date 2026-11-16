import Link from 'next/link'
import { redirect } from 'next/navigation'
import { CollapsiblePanel } from '@/components/CollapsiblePanel'
import { ConsultantPipelines } from '@/components/ConsultantPipelines'
import { DashboardTabs } from '@/components/DashboardTabs'
import { getCurrentUser } from '@/lib/auth/session'
import { normalizeStage } from '@/lib/dashboard/stages'
import { inSegment, type Segment } from '@/lib/dashboard/segments'
import { createAdminClient } from '@/lib/supabase/admin'

// Every consultant's pipeline, for a staff member an admin has given this access
// to (app_metadata.team_pipelines) and for admins. It is the pipelines and
// nothing else: no commissions, bonuses, conversions or monthly report, and the
// query below doesn't even select those columns.
export default async function TeamPipelinesPage({
  searchParams,
}: {
  searchParams: Promise<{ team?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')
  if (user.role !== 'admin' && !user.teamPipelines) redirect('/')

  const { team } = await searchParams
  const segment: Segment = team === 'school' ? 'school' : 'immigration'

  // A staff login can only read its own cases through the database rules, so this
  // reads with the server's own key, after the check above, and only these columns.
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('matters')
    .select(
      'id, display_number, client_name, practice_area, matter_stage, applicant_count, responsible_attorney, responsible_staff, open_date, submission_date, ircc_deadline'
    )
    .neq('status', 'Closed')
    .order('open_date', { ascending: false })

  if (error) {
    return <div className="p-8 text-red-600">Failed to load matters: {error.message}</div>
  }

  const matters = (data ?? [])
    .map((m) => ({ ...m, matter_stage: normalizeStage(m.matter_stage) }))
    .filter((m) => inSegment(m.practice_area, segment))

  const backHref = user.role === 'admin' ? '/dashboard' : '/dashboard/consultant'

  return (
    <main className="dash">
      <div className="top">
        <div>
          <h1>Team Pipelines</h1>
          <div className="sub">
            InfoPlace Canada · {segment === 'school' ? 'school admission team' : 'immigration team'}{' '}
            · where each consultant&rsquo;s cases sit
          </div>
        </div>
      </div>

      <p className="back-link">
        <Link href={backHref}>
          &larr; Back to {user.role === 'admin' ? 'the team dashboard' : 'my caseload'}
        </Link>
      </p>

      <DashboardTabs active={segment} hrefFor={(s) => `/dashboard/pipelines?team=${s}`} />

      <CollapsiblePanel
        id="consultants"
        title="Consultant pipelines"
        desc={
          <>
            Bars share one scale so consultants compare at a glance &middot; click any number to
            list the names
          </>
        }
      >
        <ConsultantPipelines key={segment} matters={matters} fullList={false} />
      </CollapsiblePanel>
    </main>
  )
}
