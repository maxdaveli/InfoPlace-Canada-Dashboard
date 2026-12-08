import { isConsultant, nameResolver } from '@/lib/dashboard/conversions'

// Consultant commissions and bonuses, from the firm's commission sheet. Both
// only exist for a SUBMITTED application (a matter with a Submission Date), and
// belong to the quarter of that date.
//
//  - Services: "Application Guidance and Review Service" matters never get a
//    Submission Date, so they count in the month they were closed. Reconsideration,
//    ADR and procedural fairness (PFL) responses pay the full bonus; review
//    services pay half of it. Which one is read from the matter's description.
//    They have no conversion commission rate yet.
//  - Conversion commission: paid to whoever consulted with the client before
//    sign-up, whoever submits the application. Rate depends on the service and
//    the number of applicants.
//  - Submission bonus: paid to the Responsible Attorney who submitted it, by
//    the number of applicants (one, a couple, a family). The amount only counts
//    once they have submitted 15 applications in the quarter; below that it is
//    $0, but the number submitted so far is always kept so it can be shown.
//  - Follow-on applications: a client's PNP and federal PR applications are two
//    matters. Only the first one submitted earns the conversion commission; a
//    later PR or PNP matter for the same client earns no new conversion, unless
//    the Clio field below says the PNP was done with IPC (then it pays 50%).
//  - PNP completed with IPC: a PR application whose Clio field "Was PNP App
//    completed with IPC" says yes pays 50% of the Economic PR conversion
//    commission. Anything else (No, N/A, left empty) pays in full.

export type CommissionMatter = {
  id: number
  // Clio: "Was PNP App completed with IPC". Yes means this PR matter pays half commission.
  pnp_with_ipc: string | null
  client_name: string | null
  display_number: string | null
  practice_area: string | null
  // Free text from Clio; used to tell which kind of service a service matter is.
  description: string | null
  responsible_attorney: string | null
  consulted_by: string | null
  applicant_count: number | null
  submission_date: string
}

type RateGroup = 'temporary' | 'economicPr' | 'sponsorship' | 'citizenship' | 'lmia'

export const PNP_AREA = 'Provincial Nomination Application'
export const PR_AREA = 'Permanent Residence Application'
export const SCHOOL_AREA = 'School Admission'
export const SERVICE_AREA = 'Application Guidance and Review Service'

// Full (1) for responses to IRCC (reconsideration, ADR, procedural fairness
// letter), half (0.5) for review services, or null when the description says
// neither. Responses are checked first, so "Review ... PFL" counts as a response.
export function serviceShare(description: string | null): 1 | 0.5 | null {
  const d = description ?? ''
  if (
    /reconsider|\brecon\b|procedural fairness|\bpfl\b|\badr\b|additional document request/i.test(d)
  )
    return 1
  if (/review|\beoi\b/i.test(d)) return 0.5
  return null
}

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

// The Clio answer is a dropdown or tick; "Yes" (any case, or true) is the only
// answer that halves the commission.
function isYes(answer: string | null): boolean {
  return /^(yes|y|true)\b/i.test(answer?.trim() ?? '')
}

// Submissions a person needs in a quarter before any bonus is paid.
export const BONUS_QUARTER_TARGET = 15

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

// `submissions` is the bonus amount; `submitted` is how many applications they
// submitted in the quarter (shown even when no bonus is due yet).
export type PersonQuarter = { conversions: number; submissions: number; submitted: number }

export function quarterOf(isoDate: string): 1 | 2 | 3 | 4 {
  return (Math.floor((Number(isoDate.slice(5, 7)) - 1) / 3) + 1) as 1 | 2 | 3 | 4
}

// Matters are grouped as one client's by name (case and spacing ignored); only PR
// and PNP matters can be follow-ons.
function followOnKey(m: CommissionMatter): string | null {
  if (m.practice_area !== PR_AREA && m.practice_area !== PNP_AREA) return null
  const name = m.client_name?.trim().toLowerCase()
  return name ? name : null
}

export function computeCommissions(matters: CommissionMatter[], year: number) {
  const inYear = matters.filter(
    (m) => m.submission_date.startsWith(`${year}-`) && m.practice_area !== SCHOOL_AREA
  )
  const resolve = nameResolver(
    matters.flatMap((m) => (m.responsible_attorney ? [m.responsible_attorney] : []))
  )

  // A client's later PR/PNP matters are follow-ons. Looked up across every matter
  // given (any year), by client name, since the first application may be years back.
  const firstOf = new Map<string, CommissionMatter>()
  for (const m of matters) {
    const key = followOnKey(m)
    if (!key) continue
    const first = firstOf.get(key)
    if (
      !first ||
      m.submission_date < first.submission_date ||
      (m.submission_date === first.submission_date && m.id < first.id)
    ) {
      firstOf.set(key, m)
    }
  }
  const isFollowOn = (m: CommissionMatter) => {
    const key = followOnKey(m)
    return key !== null && firstOf.get(key)?.id !== m.id
  }

  // How many each person submitted per quarter, for the bonus target.
  const perQuarter = new Map<string, number>()
  for (const m of inYear) {
    if (!m.responsible_attorney) continue
    const person = resolve(m.responsible_attorney)
    const quarterKey = `${person}|${quarterOf(m.submission_date)}`
    perQuarter.set(quarterKey, (perQuarter.get(quarterKey) ?? 0) + 1)
  }

  const lines: CommissionLine[] = inYear
    .sort((a, b) => a.submission_date.localeCompare(b.submission_date) || a.id - b.id)
    .map((matter) => {
      const quarter = quarterOf(matter.submission_date)
      const applicants = Math.max(1, matter.applicant_count ?? 1)

      const isService = matter.practice_area === SERVICE_AREA
      const share = isService ? serviceShare(matter.description) : 1
      const serviceNote = !isService
        ? ''
        : share === 1
          ? 'Service: counted by close date'
          : share === 0.5
            ? 'Review service: half rate, counted by close date'
            : 'Service type not recognised from the description: $0'

      let submittedBy: string | null = null
      let bonus = 0
      let bonusNote = ''
      if (matter.responsible_attorney) {
        submittedBy = resolve(matter.responsible_attorney)
        const quarterCount = perQuarter.get(`${submittedBy}|${quarter}`) ?? 0
        if (quarterCount >= BONUS_QUARTER_TARGET) {
          bonus = Math.round(submissionBonus(applicants) * (share ?? 0))
          bonusNote = serviceNote
        } else {
          bonusNote = [
            `Not paid yet: ${quarterCount} of ${BONUS_QUARTER_TARGET} submitted this quarter`,
            serviceNote,
          ]
            .filter(Boolean)
            .join(' · ')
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
        } else if (matter.practice_area === PR_AREA && isYes(matter.pnp_with_ipc)) {
          // The PNP was completed with IPC: this PR application pays half.
          conversion = Math.round(conversionBase(group, applicants) / 2)
          conversionNote = 'PNP completed with IPC (50%)'
        } else if (isFollowOn(matter)) {
          conversionNote = 'Follow-on application: no new conversion commission'
        } else {
          conversion = conversionBase(group, applicants)
        }
      }

      return {
        matter,
        quarter,
        applicants,
        submittedBy,
        bonus,
        bonusNote,
        consultedBy,
        conversion,
        conversionNote,
      }
    })

  // Per person, per quarter.
  const byPerson = new Map<string, Record<1 | 2 | 3 | 4, PersonQuarter>>()
  const cell = (person: string) => {
    const existing = byPerson.get(person)
    if (existing) return existing
    const fresh = {
      1: { conversions: 0, submissions: 0, submitted: 0 },
      2: { conversions: 0, submissions: 0, submitted: 0 },
      3: { conversions: 0, submissions: 0, submitted: 0 },
      4: { conversions: 0, submissions: 0, submitted: 0 },
    }
    byPerson.set(person, fresh)
    return fresh
  }
  for (const line of lines) {
    if (line.submittedBy) {
      cell(line.submittedBy)[line.quarter].submissions += line.bonus
      cell(line.submittedBy)[line.quarter].submitted += 1
    }
    if (line.consultedBy) cell(line.consultedBy)[line.quarter].conversions += line.conversion
  }

  const people = [...byPerson.entries()]
    .map(([person, quarters]) => ({ person, quarters }))
    .sort((a, b) => a.person.localeCompare(b.person))

  return { lines, people }
}
