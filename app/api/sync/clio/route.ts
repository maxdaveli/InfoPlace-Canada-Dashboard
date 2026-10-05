import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getValidClioAccessToken } from '@/lib/clio/token'
import { withRetry } from '@/lib/clio/retry'

const FIELDS = [
  'id',
  'display_number',
  'description',
  'client{id,name}',
  'responsible_attorney{id,name}',
  'responsible_staff{id,name}',
  'originating_attorney{id,name}',
  'practice_area{id,name}',
  'status',
  'matter_stage{id,name}',
  'open_date',
  'pending_date',
  'close_date',
  'location',
  'billable',
  'custom_field_values{id,field_name,value}',
].join(',')

const APPLICANT_COUNT_FIELD = '# Of Applicants'
const SUBMISSION_DATE_FIELD = 'Submission Date'

// "# Of Applicants" is a Clio picklist field — its stored value is the
// picklist OPTION's internal id, not the number itself. Resolve that
// mapping once per sync run, not per matter.
async function getApplicantCountOptionMap(accessToken: string): Promise<Map<number, number>> {
  const res = await fetch(
    'https://app.clio.com/api/v4/custom_fields.json?limit=200&fields=id,name,field_type,picklist_options{id,option}',
    { headers: { Authorization: `Bearer ${accessToken}` } }
  )

  if (!res.ok) {
    throw new Error(`Failed to fetch custom field definitions: ${await res.text()}`)
  }

  const json = await res.json()
  const field = json.data?.find(
    (f: { name: string; picklist_options?: { id: number; option: string }[] }) =>
      f.name === APPLICANT_COUNT_FIELD
  )

  const map = new Map<number, number>()
  for (const opt of field?.picklist_options ?? []) {
    const n = parseInt(opt.option, 10)
    if (!Number.isNaN(n)) map.set(opt.id, n)
  }
  return map
}

type ClioMatter = {
  id: number
  display_number: string | null
  description: string | null
  client: { name: string } | null
  responsible_attorney: { name: string } | null
  responsible_staff: { name: string } | null
  originating_attorney: { name: string } | null
  practice_area: { name: string } | null
  status: string | null
  matter_stage: { name: string } | null
  open_date: string | null
  pending_date: string | null
  close_date: string | null
  location: string | null
  billable: boolean | null
  custom_field_values: { field_name: string; value: unknown }[]
}

export async function GET() {
  try {
    return await runSync()
  } catch (err) {
    // Setup steps (token refresh, picklist lookup, loading previous state)
    // aren't individually caught below, so without this a failure there
    // surfaces as a bare 500 with no message.
    console.error('[sync/clio] Unexpected failure', err)
    return NextResponse.json(
      {
        error: 'Sync failed unexpectedly',
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    )
  }
}

async function runSync() {
  const accessToken = await getValidClioAccessToken()
  const supabase = createAdminClient()
  const applicantCountOptions = await getApplicantCountOptionMap(accessToken)

  // Snapshot of each matter's stage as of the LAST sync, so we can detect
  // real transitions this run — this is what makes matter_stage_history
  // possible without Clio ever giving us that history directly. Also tracks
  // which matters were previously Open/Pending, so we can tell afterward
  // which ones disappeared from this run because they were closed in Clio
  // (the sync only fetches status=open,pending, so a newly-closed matter
  // just silently stops appearing rather than coming back with status=Closed).
  const previousStages = new Map<number, string | null>()
  const previouslyActiveIds = new Set<number>()
  {
    let page = 0
    const pageSize = 1000
    while (true) {
      const { data, error } = await supabase
        .from('matters')
        .select('id, matter_stage, status')
        .range(page * pageSize, page * pageSize + pageSize - 1)
      if (error) throw new Error(`Failed to load previous stages: ${error.message}`)
      if (!data || data.length === 0) break
      for (const row of data) {
        previousStages.set(row.id, row.matter_stage)
        if (row.status !== 'Closed') previouslyActiveIds.add(row.id)
      }
      if (data.length < pageSize) break
      page++
    }
  }

  let url: string | null = `https://app.clio.com/api/v4/matters.json?limit=200&status=open,pending&fields=${FIELDS}`
  let totalSynced = 0
  let transitionsLogged = 0
  const syncedIds = new Set<number>()

  while (url) {
    const res = await withRetry(() =>
      fetch(url as string, { headers: { Authorization: `Bearer ${accessToken}` } })
    )

    if (!res.ok) {
      const details = await res.text()
      console.error('[sync/clio] Clio API request failed', res.status, details)
      return NextResponse.json(
        { error: 'Clio API request failed', details, totalSynced },
        { status: 500 }
      )
    }

    const json = await res.json()
    const matters: ClioMatter[] = json.data
    const stageChanges: { matter_id: number; from_stage: string | null; to_stage: string }[] = []

    const rows = matters.map((m) => {
      const applicantField = m.custom_field_values?.find(
        (f) => f.field_name === APPLICANT_COUNT_FIELD
      )
      const applicantCount =
        typeof applicantField?.value === 'number'
          ? (applicantCountOptions.get(applicantField.value) ?? null)
          : null

      // Plain date custom field — stored directly as an ISO date string,
      // no picklist option mapping needed (unlike applicant count).
      const submissionField = m.custom_field_values?.find(
        (f) => f.field_name === SUBMISSION_DATE_FIELD
      )
      const submissionDate =
        typeof submissionField?.value === 'string' ? submissionField.value : null

      // Normalized: Clio has the same logical stage stored with inconsistent
      // casing/whitespace across matters (e.g. "Onboarding" vs "ONBOARDING"),
      // which otherwise splits one stage into multiple entries everywhere
      // we group or filter by it.
      const newStage = m.matter_stage?.name?.trim().toUpperCase() ?? null
      const oldStage = previousStages.has(m.id) ? previousStages.get(m.id)! : undefined

      // Only log a transition when we've seen this matter before AND its
      // stage genuinely changed — a matter appearing for the first time
      // isn't a "transition," it's just the start of our own tracking.
      if (oldStage !== undefined && oldStage !== newStage && newStage) {
        stageChanges.push({ matter_id: m.id, from_stage: oldStage, to_stage: newStage })
      }
      previousStages.set(m.id, newStage)
      syncedIds.add(m.id)

      return {
        id: m.id,
        display_number: m.display_number,
        description: m.description,
        client_name: m.client?.name ?? null,
        responsible_attorney: m.responsible_attorney?.name ?? null,
        responsible_staff: m.responsible_staff?.name ?? null,
        originating_attorney: m.originating_attorney?.name ?? null,
        practice_area: m.practice_area?.name ?? null,
        status: m.status,
        matter_stage: newStage,
        open_date: m.open_date,
        pending_date: m.pending_date,
        close_date: m.close_date,
        location: m.location,
        billable: m.billable,
        applicant_count: applicantCount,
        submission_date: submissionDate,
        synced_at: new Date().toISOString(),
      }
    })

    try {
      await withRetry(async () => {
        const { error } = await supabase.from('matters').upsert(rows)
        if (error) throw new Error(error.message)
      })

      if (stageChanges.length > 0) {
        await withRetry(async () => {
          const { error } = await supabase.from('matter_stage_history').insert(stageChanges)
          if (error) throw new Error(error.message)
        })
      }
    } catch (err) {
      console.error('[sync/clio] Failed to write to Supabase', err)
      return NextResponse.json(
        {
          error: 'Failed to write to Supabase',
          details: err instanceof Error ? err.message : String(err),
          totalSynced,
          transitionsLogged,
        },
        { status: 500 }
      )
    }

    totalSynced += rows.length
    transitionsLogged += stageChanges.length
    url = json.meta?.paging?.next ?? null
  }

  // Anything that was Open/Pending last sync but didn't come back in this
  // run's status=open,pending fetch was closed in Clio since then. Mark it
  // Closed rather than delete it — every active view already filters
  // status=Closed out, but Monthly Performance intentionally still counts
  // a matter's submission after it closes, which needs the row to still
  // exist. Deleting would also erase its matter_stage_history permanently,
  // and Clio has no API for us to ever recover that timing data again.
  const closedIds = [...previouslyActiveIds].filter((id) => !syncedIds.has(id))
  if (closedIds.length > 0) {
    await withRetry(async () => {
      const { error } = await supabase
        .from('matters')
        .update({ status: 'Closed', synced_at: new Date().toISOString() })
        .in('id', closedIds)
      if (error) throw new Error(error.message)
    })
  }

  return NextResponse.json({
    success: true,
    totalSynced,
    transitionsLogged,
    newlyClosed: closedIds.length,
  })
}
