import { clioFetch } from '@/lib/clio/request'
import { normalizeStage } from '@/lib/dashboard/stages'

// What both Clio syncs (open/pending matters, and closed ones) ask Clio for and
// how a Clio matter becomes a row in the matters table, so the two can't drift.

export const MATTER_FIELDS = [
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
const IRCC_DEADLINE_FIELD = 'IRCC Deadline'

export type ClioMatter = {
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

// "# Of Applicants" is a Clio picklist field — its stored value is the
// picklist OPTION's internal id, not the number itself. Resolve that
// mapping once per sync run, not per matter.
export async function getApplicantCountOptionMap(accessToken: string): Promise<Map<number, number>> {
  const res = await clioFetch(
    'https://app.clio.com/api/v4/custom_fields.json?limit=200&fields=id,name,field_type,picklist_options{id,option}',
    accessToken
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

export function toMatterRow(m: ClioMatter, applicantCountOptions: Map<number, number>) {
  const applicantField = m.custom_field_values?.find((f) => f.field_name === APPLICANT_COUNT_FIELD)
  const applicantCount =
    typeof applicantField?.value === 'number'
      ? (applicantCountOptions.get(applicantField.value) ?? null)
      : null

  // Plain date custom field — stored directly as an ISO date string,
  // no picklist option mapping needed (unlike applicant count).
  const submissionField = m.custom_field_values?.find((f) => f.field_name === SUBMISSION_DATE_FIELD)
  const submissionDate = typeof submissionField?.value === 'string' ? submissionField.value : null

  // Same kind of field: a plain date, kept as an ISO date string. Empty in
  // Clio means no deadline, so it clears here too on the next sync.
  const irccDeadlineField = m.custom_field_values?.find((f) => f.field_name === IRCC_DEADLINE_FIELD)
  const irccDeadline =
    typeof irccDeadlineField?.value === 'string' ? irccDeadlineField.value : null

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
    // Normalized: Clio has the same logical stage stored with inconsistent
    // casing/whitespace across matters (e.g. "Onboarding" vs "ONBOARDING"),
    // which otherwise splits one stage into multiple entries everywhere
    // we group or filter by it.
    matter_stage: normalizeStage(m.matter_stage?.name),
    open_date: m.open_date,
    pending_date: m.pending_date,
    close_date: m.close_date,
    location: m.location,
    billable: m.billable,
    applicant_count: applicantCount,
    submission_date: submissionDate,
    ircc_deadline: irccDeadline,
    synced_at: new Date().toISOString(),
  }
}
