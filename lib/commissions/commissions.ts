import { isConsultant, nameResolver } from '@/lib/dashboard/conversions'

// Consultant commissions and bonuses, from the firm's commission sheet. Both
// only exist for a SUBMITTED application (a matter with a Submission Date), and
// belong to the quarter of that date. Every matter is treated as full
// representation for now; the half-rate for review services is not applied.
//
//  - Conversion commission: paid to whoever consulted with the client before
//    sign-up, whoever submits the application. Rate depends on the service and
//    the number of applicants.
//  - Submission bonus: paid to the Responsible Attorney who submitted it, by
//    the number of applicants (one, a couple, a family), once they reach 5
//    submissions in the month or 15 in the quarter.
//  - A client who already had an application (any earlier submitted matter, of
//    any case type, such as a PNP) and then turns into a PR application: the PR
//    matter pays 50% of the Economic PR conversion commission.

export type CommissionMatter = {
  id: number
  client_id: number | null
  client_name: string | null
  display_number: string | null
  practice_area: string | null
  responsible_attorney: string | null
  consulted_by: string | null
  applicant_count: number | null
  submission_date: string
}

type RateGroup = 'temporary' | 'economicPr' | 'sponsorship' | 'citizenship' | 'lmia'

const PNP_AREA = 'Provincial Nomination Application'
const PR_AREA = 'Permanent Residence Application'
export const SCHOOL_AREA = 'School Admission'

// Clio case type -> the commission sheet's service heading. A case type that
// isn't listed has no conversion rate (shown as such, not guessed).
const RATE_GROUP: Record<string, RateGroup> = {
  'Study Permit Application': 'temporary',
  'Work Permit Application': 'temporary',
  'Visiting Visa Application': 'temporary',
  [PR_AREA]: 'economicPr',
  [PNP_AREA]: 'economicPr',
  'Sponsorship Application - PR': 'sponsorship',
  Citizenship: 'citizenship',
  'LMIA Application': 'lmia',
}

// Conversion commission, by number of applicants (a missing count is one).
function conversionBase(group: RateGroup, applicants: number): number {
  switch (group) {
    case 'temporary':
    case 'citizenship':
      return applicants > 1 ? 150 : 100
    case 'economicPr':
      return applicants >= 3 ? 250 : applicants === 2 ? 200 : 150
    case 'sponsorship':
      return 250
    case 'lmia':
      return 200
  }
}

// Single, couple (exactly two people), or family (more than two).
function submissionBonus(applicants: number): number {
  return applicants > 2 ? 100 : applicants === 2 ? 70 : 50
}

const MIN_PER_MONTH = 5
const MIN_PER_QUARTER = 15

export type CommissionLine = {
  matter: CommissionMatter
  quarter: 1 | 2 | 3 | 4
  applicants: number
  // Who is paid the submission bonus and how much (0 if they didn't reach the minimum).
  submittedBy: string | null
  bonus: number
  bonusNote: string
  // Who is paid the conversion commission and how much.
  consultedBy: string | null
  conversion: number
  conversionNote: string
}

export type PersonQuarter = { conversions: number; submissions: number }

export function quarterOf(isoDate: string): 1 | 2 | 3 | 4 {
  return (Math.floor((Number(isoDate.slice(5, 7)) - 1) / 3) + 1) as 1 | 2 | 3 | 4
}

export function computeCommissions(
  matters: CommissionMatter[],
  // Earliest submitted matter id (any case type) per client id.
  firstSubmittedByClient: Record<number, number>,
  year: number
) {
  const inYear = matters.filter(
    (m) => m.submission_date.startsWith(`${year}-`) && m.practice_area !== SCHOOL_AREA
  )
  const resolve = nameResolver(
    matters.flatMap((m) => (m.responsible_attorney ? [m.responsible_attorney] : []))
  )

  // How many each person submitted per month and per quarter, for the minimums.
  const perMonth = new Map<string, number>()
  const perQuarter = new Map<string, number>()
  for (const m of inYear) {
    if (!m.responsible_attorney) continue
    const person = resolve(m.responsible_attorney)
    const monthKey = `${person}|${m.submission_date.slice(0, 7)}`
    const quarterKey = `${person}|${quarterOf(m.submission_date)}`
    perMonth.set(monthKey, (perMonth.get(monthKey) ?? 0) + 1)
    perQuarter.set(quarterKey, (perQuarter.get(quarterKey) ?? 0) + 1)
  }

  const lines: CommissionLine[] = inYear
    .sort((a, b) => a.submission_date.localeCompare(b.submission_date) || a.id - b.id)
    .map((matter) => {
      const quarter = quarterOf(matter.submission_date)
      const applicants = Math.max(1, matter.applicant_count ?? 1)

      let submittedBy: string | null = null
      let bonus = 0
      let bonusNote = ''
      if (matter.responsible_attorney) {
        submittedBy = resolve(matter.responsible_attorney)
        const monthCount = perMonth.get(`${submittedBy}|${matter.submission_date.slice(0, 7)}`) ?? 0
        const quarterCount = perQuarter.get(`${submittedBy}|${quarter}`) ?? 0
        if (monthCount >= MIN_PER_MONTH || quarterCount >= MIN_PER_QUARTER) {
          bonus = submissionBonus(applicants)
        } else {
          bonusNote = `Below the minimum (${monthCount} this month, ${quarterCount} this quarter)`
        }
      } else {
        bonusNote = 'No responsible attorney'
      }

      let consultedBy: string | null = null
      let conversion = 0
      let conversionNote = ''
      if (isConsultant(matter.consulted_by)) {
        consultedBy = resolve(matter.consulted_by)
        const group = matter.practice_area ? RATE_GROUP[matter.practice_area] : undefined
        if (!group) {
          conversionNote = 'No commission rate for this case type'
        } else {
          conversion = conversionBase(group, applicants)
          if (matter.practice_area === PR_AREA) {
            if (matter.client_id == null) {
              conversionNote = 'Client not linked yet: sync, then check for an earlier application'
            } else if (firstSubmittedByClient[matter.client_id] < matter.id) {
              conversion = Math.round(conversion / 2)
              conversionNote = 'Client had an earlier application (50%)'
            }
          }
        }
      }

      return { matter, quarter, applicants, submittedBy, bonus, bonusNote, consultedBy, conversion, conversionNote }
    })

  // Per person, per quarter.
  const byPerson = new Map<string, Record<1 | 2 | 3 | 4, PersonQuarter>>()
  const cell = (person: string) => {
    const existing = byPerson.get(person)
    if (existing) return existing
    const fresh = {
      1: { conversions: 0, submissions: 0 },
      2: { conversions: 0, submissions: 0 },
      3: { conversions: 0, submissions: 0 },
      4: { conversions: 0, submissions: 0 },
    }
    byPerson.set(person, fresh)
    return fresh
  }
  for (const line of lines) {
    if (line.submittedBy) cell(line.submittedBy)[line.quarter].submissions += line.bonus
    if (line.consultedBy) cell(line.consultedBy)[line.quarter].conversions += line.conversion
  }

  const people = [...byPerson.entries()]
    .map(([person, quarters]) => ({ person, quarters }))
    .sort((a, b) => a.person.localeCompare(b.person))

  return { lines, people }
}
