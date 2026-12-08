'use client'

import { Fragment, useState } from 'react'
import { EarningsPie } from '@/components/EarningsPie'
import { BONUS_QUARTER_TARGET } from '@/lib/commissions/commissions'
import { groupByMonth, monthOf, monthsIn, type MonthChoice } from '@/lib/commissions/months'
import type { StatementRow, YearStatement } from '@/lib/commissions/statement'

const QUARTERS = [1, 2, 3, 4] as const
type QuarterChoice = 'all' | 1 | 2 | 3 | 4
const money = (n: number) => (n === 0 ? '–' : `$${n.toLocaleString('en-CA')}`)

function Section({
  title,
  desc,
  totals,
  rows,
  emptyText,
  quarter,
  month,
  counts,
}: {
  title: string
  desc: string
  totals: Record<1 | 2 | 3 | 4, number>
  rows: StatementRow[]
  emptyText: string
  quarter: QuarterChoice
  month: MonthChoice
  // For bonuses: how many applications were submitted each quarter. The amount
  // only appears once the quarter reaches the target, but the count always does.
  counts?: Record<1 | 2 | 3 | 4, number>
}) {
  // One quarter, or all four.
  const shown = quarter === 'all' ? QUARTERS : ([quarter] as const)
  const shownRows = rows.filter(
    (r) =>
      (quarter === 'all' || r.quarter === quarter) && (month === 'all' || monthOf(r.date) === month)
  )
  const byMonth = groupByMonth(shownRows, (r) => r.date)
  const monthAmount = (list: StatementRow[]) => list.reduce((t, r) => t + r.amount, 0)
  const total = shown.reduce((t, q) => t + totals[q], 0)
  const submittedTotal = counts ? shown.reduce((t, q) => t + counts[q], 0) : 0
  const progress = (n: number) =>
    n >= BONUS_QUARTER_TARGET
      ? 'Target reached'
      : `${BONUS_QUARTER_TARGET - n} more to reach ${BONUS_QUARTER_TARGET}`
  return (
    <div className="attention-group" style={{ marginTop: 22 }}>
      <h3>{title}</h3>
      <div className="count-note" style={{ marginTop: 0, marginBottom: 12 }}>
        {desc}
      </div>

      <div className="table-wrap" style={{ marginBottom: 16 }}>
        <table>
          <thead>
            <tr>
              <th style={{ cursor: 'default' }}>Period</th>
              {counts && <th style={{ cursor: 'default', textAlign: 'right' }}>Submitted</th>}
              <th style={{ cursor: 'default', textAlign: 'right' }}>Amount</th>
              {counts && <th style={{ cursor: 'default' }}>Progress</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((q) => (
              <tr key={q}>
                <td>Q{q}</td>
                {counts && <td className="num">{counts[q]}</td>}
                <td className="num">{money(totals[q])}</td>
                {counts && <td>{progress(counts[q])}</td>}
              </tr>
            ))}
            <tr>
              <td className="client">Total</td>
              {counts && <td className="num client">{submittedTotal}</td>}
              <td className="num client">{money(total)}</td>
              {counts && <td />}
            </tr>
          </tbody>
        </table>
      </div>

      {shownRows.length === 0 ? (
        <div className="att-empty">{emptyText}</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ cursor: 'default' }}>Quarter</th>
                <th style={{ cursor: 'default' }}>Client</th>
                <th style={{ cursor: 'default' }}>Matter</th>
                <th style={{ cursor: 'default' }}>Case Type</th>
                <th style={{ cursor: 'default', textAlign: 'right' }}>Applicants</th>
                <th style={{ cursor: 'default' }}>Submitted</th>
                <th style={{ cursor: 'default', textAlign: 'right' }}>Amount</th>
                <th style={{ cursor: 'default' }}>Notes</th>
              </tr>
            </thead>
            <tbody>
              {byMonth.map((g) => (
                <Fragment key={g.key}>
                  <tr>
                    <td colSpan={8} className="client" style={{ background: 'var(--warmgrey)' }}>
                      {g.label} · {g.rows.length} matter{g.rows.length === 1 ? '' : 's'}
                      {monthAmount(g.rows) > 0 && ` · ${money(monthAmount(g.rows))}`}
                    </td>
                  </tr>
                  {g.rows.map((r) => (
                    <tr key={r.id}>
                      <td>Q{r.quarter}</td>
                      <td className="client">{r.client ?? '—'}</td>
                      <td>{r.matter ?? '—'}</td>
                      <td>{r.caseType ?? '—'}</td>
                      <td className="num">{r.applicants}</td>
                      <td>{r.date}</td>
                      <td className="num">{money(r.amount)}</td>
                      <td>{r.note}</td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// A staff member's own statement: conversion commissions and submission bonuses
// as two separate sections, each with its quarterly totals and the cases behind
// them. Everything in `statements` is already only one person's (the signed-in
// staff member's own, or the one person an admin chose to look at).
export function MyEarningsPanel({ statements }: { statements: YearStatement[] }) {
  const [year, setYear] = useState(statements[0].year)
  const [quarter, setQuarter] = useState<QuarterChoice>('all')
  const [month, setMonth] = useState<MonthChoice>('all')
  const [open, setOpen] = useState<string | null>(null)
  const current = statements.find((s) => s.year === year) ?? statements[0]

  // What each part comes to in the period being looked at.
  const quarters = quarter === 'all' ? QUARTERS : ([quarter] as const)
  const sum = (t: Record<1 | 2 | 3 | 4, number>) => quarters.reduce((n, q) => n + t[q], 0)
  const commission = sum(current.commissionTotals)
  const bonus = sum(current.bonusTotals)
  // Details stay closed until a slice is chosen. With nothing earned there is no
  // pie to click, so show both (their notes and empty messages) instead.
  const nothing = commission + bonus === 0
  const showCommissions = nothing || open === 'commissions'
  const showBonuses = nothing || open === 'bonuses'

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <select
          className="control-select"
          value={year}
          onChange={(e) => {
            setYear(Number(e.target.value))
            setMonth('all')
          }}
          aria-label="Year"
        >
          {statements.map((s) => (
            <option key={s.year} value={s.year}>
              {s.year}
            </option>
          ))}
        </select>
        <select
          className="control-select"
          value={quarter}
          onChange={(e) => {
            setQuarter(e.target.value === 'all' ? 'all' : (Number(e.target.value) as 1 | 2 | 3 | 4))
            setMonth('all')
          }}
          aria-label="Quarter"
        >
          <option value="all">All quarters</option>
          {QUARTERS.map((q) => (
            <option key={q} value={q}>
              Q{q}
            </option>
          ))}
        </select>
        <select
          className="control-select"
          value={month}
          onChange={(e) =>
            setMonth(e.target.value === 'all' ? 'all' : (Number(e.target.value) as MonthChoice))
          }
          aria-label="Month"
        >
          <option value="all">All months</option>
          {monthsIn(quarter).map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      <EarningsPie
        slices={[
          {
            key: 'commissions',
            label: 'Conversion commissions',
            value: commission,
            color: 'var(--red)',
          },
          {
            key: 'bonuses',
            label: 'Submission bonuses',
            value: bonus,
            color: 'var(--gold)',
          },
        ]}
        selected={open}
        onSelect={setOpen}
      />

      {showCommissions && (
        <Section
          title="Conversion commissions"
          desc="Paid to the person who consulted with the client before sign-up once the application is submitted, whoever submits it. Counted in the quarter it was submitted."
          totals={current.commissionTotals}
          rows={current.commissions}
          quarter={quarter}
          month={month}
          emptyText={`No submitted applications credited as the consultant in this period.`}
        />
      )}

      {showBonuses && (
        <Section
          title="Submission bonuses"
          desc="Paid to the person who submitted the application: $50 single, $70 couple, $100 family. The amount is paid once you have submitted 15 applications in the quarter. Until then it shows $0, but your submissions are always counted here."
          totals={current.bonusTotals}
          counts={current.bonusCounts}
          rows={current.bonuses}
          quarter={quarter}
          month={month}
          emptyText={`No applications submitted in this period.`}
        />
      )}
    </div>
  )
}
