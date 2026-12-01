import {
  computeCommissions,
  type CommissionLine,
  type CommissionMatter,
} from '@/lib/commissions/commissions'

// One person's own commissions and bonuses, kept apart: the conversion
// commissions for clients they consulted, and the submission bonuses for
// applications they submitted. Built on the server so that what reaches that
// person's browser is only their own rows, with no one else's names or amounts.

export type StatementRow = {
  id: number
  quarter: 1 | 2 | 3 | 4
  client: string | null
  matter: string | null
  caseType: string | null
  applicants: number
  date: string
  amount: number
  note: string
}

export type QuarterAmounts = Record<1 | 2 | 3 | 4, number>

export type YearStatement = {
  year: number
  commissionTotals: QuarterAmounts
  bonusTotals: QuarterAmounts
  // How many applications they submitted in each quarter (the bonus only pays at the target).
  bonusCounts: QuarterAmounts
  commissions: StatementRow[]
  bonuses: StatementRow[]
}

const same = (a: string | null, b: string) => a !== null && a.trim().toLowerCase() === b.trim().toLowerCase()

const emptyQuarters = (): QuarterAmounts => ({ 1: 0, 2: 0, 3: 0, 4: 0 })

function row(l: CommissionLine, amount: number, note: string): StatementRow {
  return {
    id: l.matter.id,
    quarter: l.quarter,
    client: l.matter.client_name,
    matter: l.matter.display_number,
    caseType: l.matter.practice_area,
    applicants: l.applicants,
    date: l.matter.submission_date,
    amount,
    note,
  }
}

export function buildStatement(
  matters: CommissionMatter[],
  years: number[],
  person: string
): YearStatement[] {
  return years.map((year) => {
    const { lines } = computeCommissions(matters, year)
    const commissionTotals = emptyQuarters()
    const bonusTotals = emptyQuarters()
    const bonusCounts = emptyQuarters()
    const commissions: StatementRow[] = []
    const bonuses: StatementRow[] = []

    for (const l of lines) {
      if (same(l.consultedBy, person)) {
        commissions.push(row(l, l.conversion, l.conversionNote))
        commissionTotals[l.quarter] += l.conversion
      }
      if (same(l.submittedBy, person)) {
        bonuses.push(row(l, l.bonus, l.bonusNote))
        bonusTotals[l.quarter] += l.bonus
        bonusCounts[l.quarter] += 1
      }
    }
    return { year, commissionTotals, bonusTotals, bonusCounts, commissions, bonuses }
  })
}
