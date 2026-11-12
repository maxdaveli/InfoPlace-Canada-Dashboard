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
// Who held the consultation before the client signed up. The finance report
// credits a conversion to this person once the matter is submitted, whoever
// ends up submitting it.
const CONSULTED_BY_FIELD = 'Who consulted with Client before sign up'

// Whether a PNP application was completed with IPC. The finance report pays a
// PR application at half commission when this says yes.
const PNP_WITH_IPC_FIELD = 'Was PNP App completed with IPC ( if applicable)'

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
// For field names whose spacing and punctuation can't be trusted
// ("IPC ( if applicable)"): compare letters and digits only.
const looseName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const sameFieldLoosely = (a: string, b: string) => looseName(a) === looseName(b)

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

// Picklist custom fields store the picklist OPTION's internal id, not the text
// or number shown on screen. These maps turn the id back into what people see,
// and are resolved once per sync run, not per matter.
export type FieldOptions = {
  // "# Of Applicants": option id -> the number
  applicantCount: Map<number, number>
  // "Who consulted with Client before sign up": option id -> the name
  consultedBy: Map<number, string>
  // "Was PNP App completed with IPC": option id -> the answer (Yes / No ...)
  pnpWithIpc: Map<number, string>
}

export async function getFieldOptionMaps(accessToken: string): Promise<FieldOptions> {
  const res = await clioFetch(
    'https://app.clio.com/api/v4/custom_fields.json?limit=200&fields=id,name,field_type,picklist_options{id,option}',
    accessToken
  )

  if (!res.ok) {
    throw new Error(`Failed to fetch custom field definitions: ${await res.text()}`)
  }

  type Definition = { name: string; picklist_options?: { id: number; option: string }[] }
  const definitions: Definition[] = (await res.json()).data ?? []

  const applicantCount = new Map<number, number>()
  const applicantField = definitions.find((f) => f.name === APPLICANT_COUNT_FIELD)
  for (const opt of applicantField?.picklist_options ?? []) {
    const n = parseInt(opt.option, 10)
    if (!Number.isNaN(n)) applicantCount.set(opt.id, n)
  }

  const consultedBy = new Map<number, string>()
  const consultedField = definitions.find((f) => sameName(f.name, CONSULTED_BY_FIELD))
  for (const opt of consultedField?.picklist_options ?? []) consultedBy.set(opt.id, opt.option.trim())

  const pnpWithIpc = new Map<number, string>()
  const pnpField = definitions.find((f) => sameFieldLoosely(f.name, PNP_WITH_IPC_FIELD))
  for (const opt of pnpField?.picklist_options ?? []) pnpWithIpc.set(opt.id, opt.option.trim())

  return { applicantCount, consultedBy, pnpWithIpc }
}

// A text-like custom field's value comes back as plain text, a picklist option
// id, a yes/no tick, or a person ({ name }), depending on how it was set up in
// Clio; read all of them as the text people see.
function fieldText(value: unknown, options: Map<number, string>): string | null {
  let name: string | null = null
  if (typeof value === 'string') name = value
  else if (typeof value === 'boolean') name = value ? 'Yes' : 'No'
  else if (typeof value === 'number') name = options.get(value) ?? null
  else if (value && typeof value === 'object' && 'name' in value) {
    const inner = (value as { name: unknown }).name
    if (typeof inner === 'string') name = inner
  }
  const trimmed = name?.trim()
  return trimmed ? trimmed : null
}

export function toMatterRow(m: ClioMatter, options: FieldOptions) {
  const applicantField = m.custom_field_values?.find((f) => f.field_name === APPLICANT_COUNT_FIELD)
  const applicantCount =
    typeof applicantField?.value === 'number'
      ? (options.applicantCount.get(applicantField.value) ?? null)
      : null

  const consultedField = m.custom_field_values?.find((f) => sameName(f.field_name, CONSULTED_BY_FIELD))
  const consultedBy = fieldText(consultedField?.value, options.consultedBy)

  const pnpField = m.custom_field_values?.find((f) => sameFieldLoosely(f.field_name, PNP_WITH_IPC_FIELD))
  const pnpWithIpc = fieldText(pnpField?.value, options.pnpWithIpc)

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
    consulted_by: consultedBy,
    pnp_with_ipc: pnpWithIpc,
    submission_date: submissionDate,
    ircc_deadline: irccDeadline,
    synced_at: new Date().toISOString(),
  }
}
