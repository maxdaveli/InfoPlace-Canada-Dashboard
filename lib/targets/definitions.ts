// Staff Targets: who is measured, on what, and where each actual comes from.
//
// Targets and manual actuals live in Supabase (staff_targets and
// staff_manual_actuals), seeded from the Staff Targets sheet for
// Jan to May 2027 and edited by admins in the tool. Auto actuals are counted
// from the synced matters table. Measures with no feed in the synced data
// (consultations held, clients signed, final reviews, lead management, the
// timeline block, school admission) are manual in this version: an admin
// types the month's number in, from the team's own records.

export type MeasureSource = 'auto-submissions' | 'auto-supported' | 'manual'

export type MeasureDef = {
  key: string
  label: string
  source: MeasureSource
  lowerIsBetter?: boolean
  unit?: string
  // No numeric target by design: the number is shown, never scored.
  shownOnly?: boolean
}

export type BlockDef = {
  group: string
  // The person name stored in staff_targets / staff_manual_actuals.
  person: string
  label: string
  // Names this person appears under in Clio and in sign-in records. Used to
  // match auto actuals and to show a staff member their own block.
  aliases: string[]
  measures: MeasureDef[]
}

const CONSULTANT_MEASURES: MeasureDef[] = [
  { key: 'applications_submitted', label: 'Applications submitted', source: 'auto-submissions' },
  { key: 'consultations_held', label: 'Consultations held', source: 'manual' },
  { key: 'clients_signed', label: 'Clients signed', source: 'manual' },
]

const CASE_OFFICER_MEASURES: MeasureDef[] = [
  { key: 'applications_supported', label: 'Applications supported to completion', source: 'auto-supported' },
  { key: 'complaints', label: 'Client complaints (count)', source: 'manual', lowerIsBetter: true },
  { key: 'files_bridging', label: 'Files bridging past the internal clock (count)', source: 'manual', lowerIsBetter: true },
  { key: 'cadence_bridges', label: 'Cadence bridges (count)', source: 'manual', lowerIsBetter: true },
]

export const BLOCKS: BlockDef[] = [
  {
    group: 'Consultants',
    person: 'Omaima',
    label: 'Omaima Junaid',
    aliases: ['Omaima', 'Omaima Junaid'],
    measures: CONSULTANT_MEASURES,
  },
  {
    group: 'Consultants',
    person: 'Hailey',
    label: 'Hailey Nguyen',
    aliases: ['Hailey', 'Hailey Nguyen'],
    measures: CONSULTANT_MEASURES,
  },
  {
    group: 'Consultants',
    person: 'Asha',
    label: 'Asha Ali',
    aliases: ['Asha', 'Asha Ali'],
    measures: CONSULTANT_MEASURES,
  },
  {
    group: 'Final reviews',
    person: 'Florence',
    label: 'Florence Akpan',
    aliases: ['Florence', 'Florence Akpan'],
    measures: [
      { key: 'final_reviews', label: 'Final reviews completed', source: 'manual' },
    ],
  },
  {
    group: 'Final reviews',
    person: 'Asha',
    label: 'Asha Ali',
    aliases: ['Asha', 'Asha Ali'],
    measures: [
      { key: 'final_reviews', label: 'Final reviews completed', source: 'manual' },
    ],
  },
  {
    group: 'Case officers',
    person: 'Sifon',
    label: 'Sifon',
    aliases: ['Sifon', 'Sifonobong', 'Sifonobong A.'],
    measures: CASE_OFFICER_MEASURES,
  },
  {
    group: 'Case officers',
    person: 'Winifred',
    label: 'Winifred Akang',
    aliases: ['Winifred', 'Winifred Akang'],
    measures: CASE_OFFICER_MEASURES,
  },
  {
    group: 'Case officers',
    person: 'Anietie',
    label: 'Anietie Etuk',
    aliases: ['Anietie', 'Anietie Etuk'],
    measures: CASE_OFFICER_MEASURES,
  },
  {
    group: 'Support',
    person: 'Support Staff',
    label: 'Support Staff',
    aliases: [],
    measures: [
      { key: 'pr_portals', label: 'PR portals completed', source: 'manual' },
      { key: 'discovery_calls', label: 'Discovery calls taken', source: 'manual', shownOnly: true },
      { key: 'files_review_stage', label: 'Files supported at review stage', source: 'manual' },
    ],
  },
  {
    group: 'Lead management',
    person: 'Esther',
    label: 'Esther',
    aliases: ['Esther'],
    measures: [
      { key: 'leads_received', label: 'Leads received', source: 'manual' },
      { key: 'consultations_booked', label: 'Consultations booked from leads', source: 'manual' },
      { key: 'first_reply_sla', label: 'First replies within the 48-hour SLA (%)', source: 'manual', unit: '%' },
      { key: 'retainer_sla', label: 'Consultation retainers sent within 24 working hours (%)', source: 'manual', unit: '%' },
    ],
  },
  {
    group: 'Finance',
    person: 'Merce',
    label: 'Merce',
    aliases: ['Merce'],
    measures: [
      { key: 'monthly_close', label: 'Monthly close completed by the 5th business day', source: 'manual' },
    ],
  },
  {
    group: 'Team timeline',
    person: 'Team',
    label: 'Team',
    aliases: [],
    measures: [
      { key: 'pfl_adr_days', label: 'PFL / ADR responses, average days to complete (internal)', source: 'manual', lowerIsBetter: true, unit: 'days' },
      { key: 'app_review_days', label: 'Application Review Service, average days to complete', source: 'manual', lowerIsBetter: true, unit: 'days' },
      { key: 'fs_our_time_days', label: 'Full Service, average our-time days per submitted file', source: 'manual', lowerIsBetter: true, unit: 'days' },
      { key: 'fs_client_wait_days', label: 'Full Service, average client-wait days per submitted file', source: 'manual', unit: 'days', shownOnly: true },
      { key: 'gathering_chases_pct', label: 'Gathering, chases sent on schedule (%)', source: 'manual', unit: '%' },
      { key: 'gathering_waiting_count', label: 'Gathering, files waiting on client over 10 business days (count)', source: 'manual', shownOnly: true },
      { key: 'adr_answer_days', label: 'ADR, average days for clients to answer', source: 'manual', unit: 'days' },
      { key: 'adr_inside_cadence_pct', label: 'ADR, answered inside the cadence (%)', source: 'manual', unit: '%' },
    ],
  },
  {
    group: 'School admission',
    person: 'School Admission',
    label: 'School Admission (Ime and Glory)',
    aliases: [],
    measures: [
      { key: 'school_submissions', label: 'Application submissions', source: 'manual' },
      { key: 'school_offers', label: 'Offers received', source: 'manual' },
      { key: 'school_converts', label: 'Converts (paid $300)', source: 'manual' },
      { key: 'school_deposits', label: 'Tuition deposits', source: 'manual' },
      { key: 'school_sp_converts', label: 'Study permit converts', source: 'manual' },
    ],
  },
]

// The months the tool covers: December 2026 is the warm-up month, then the
// Jan to May 2027 target season from the sheet.
export const MONTHS = [
  '2026-12',
  '2027-01',
  '2027-02',
  '2027-03',
  '2027-04',
  '2027-05',
]

export function isKnownMonth(month: string): boolean {
  return MONTHS.includes(month)
}

// Does a name from Clio or a sign-in record belong to this block's person?
// Names are compared loosely: full equality, or one side starting with the
// other ("Sifon" matches "Sifonobong A.", "Asha" matches "Asha Ali").
export function matchesPerson(value: string | null | undefined, aliases: string[]): boolean {
  if (!value) return false
  const v = value.trim().toLowerCase()
  if (!v) return false
  return aliases.some((alias) => {
    const a = alias.trim().toLowerCase()
    return v === a || v.startsWith(a) || a.startsWith(v)
  })
      }
