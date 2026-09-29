import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { SUBMITTED_WAITING_STAGES, SUBMISSION_SLA_DAYS } from '@/lib/dashboard/stages'

export async function GET() {
  const supabase = createAdminClient()

  const { data: matters } = await supabase
    .from('matters')
    .select('client_name, matter_stage, practice_area, responsible_attorney, submission_date')
    .neq('status', 'Closed')

  const waiting = (matters ?? []).filter(
    (m) => m.matter_stage && SUBMITTED_WAITING_STAGES.includes(m.matter_stage)
  )

  function daysSince(date: string) {
    return Math.floor((Date.now() - new Date(date).getTime()) / (1000 * 60 * 60 * 24))
  }

  const noSla = waiting.filter(
    (m) => !m.practice_area || SUBMISSION_SLA_DAYS[m.practice_area] === undefined
  )
  const withinSla = waiting.filter((m) => {
    if (!m.practice_area || SUBMISSION_SLA_DAYS[m.practice_area] === undefined) return false
    if (!m.submission_date) return false
    return daysSince(m.submission_date) <= SUBMISSION_SLA_DAYS[m.practice_area]
  })

  return NextResponse.json({
    noSla: noSla.map((m) => ({
      client: m.client_name,
      practice_area: m.practice_area,
      stage: m.matter_stage,
      attorney: m.responsible_attorney,
    })),
    withinSla: withinSla.map((m) => ({
      client: m.client_name,
      practice_area: m.practice_area,
      stage: m.matter_stage,
      attorney: m.responsible_attorney,
      daysSinceSubmission: daysSince(m.submission_date!),
      slaLimit: SUBMISSION_SLA_DAYS[m.practice_area!],
      daysRemaining: SUBMISSION_SLA_DAYS[m.practice_area!] - daysSince(m.submission_date!),
    })),
  })
}
