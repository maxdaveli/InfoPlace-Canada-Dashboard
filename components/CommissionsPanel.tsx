'use client'

import { Fragment, useMemo, useState } from 'react'
import { EarningsPie } from '@/components/EarningsPie'
import {
  BONUS_QUARTER_TARGET,
  computeCommissions,
  type CommissionLine,
  type CommissionMatter,
} from '@/lib/commissions/commissions'
import { groupByMonth, monthOf, monthsIn, type MonthChoice } from '@/lib/commissions/months'

const QUARTERS = [1, 2, 3, 4] as const
type Kind = 'commissions' | 'bonuses'
const money = (n: number) => (n === 0 ? '–' : `$${n.toLocaleString('en-CA')}`)

function csvEscape(value: string | number): string {
  const s = String(value)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// The firm's commissions and bonuses, as two separate sections: conversion
// commissions (paid to whoever consulted with the client) and submission
// bonuses (paid to whoever submitted the application). Each has a quarterly
// table per consultant, then every submitted matter behind it, so each figure
// can be checked and downloaded.
export function CommissionsPanel({
  matters,
  years,
  canExport,
}: {
  matters: CommissionMatter[]
  // Newest first.
  years: number[]
  canExport: boolean
}) {
  const [year, setYear] = useState(years[0])
  const [quarter, setQuarter] = useState<'all' | 1 | 2 | 3 | 4>('all')
  const [month, setMonth] = useState<MonthChoice>('all')
  const [open, setOpen] = useState<string | null>(null)

  const { lines, people } = useMemo(() => computeCommissions(matters, year), [matters, year])

  const noRateLines = lines.filter(
    (l) => l.conversionNote === 'No commission rate for this case type'
  )
  const noRate = noRateLines.length
  // Which case types are missing a rate, with how many conversions each.
  const noRateTypes = [
    ...noRateLines
      .reduce(
        (m, l) =>
          m.set(
            l.matter.practice_area ?? 'No case type',
            (m.get(l.matter.practice_area ?? 'No case type') ?? 0) + 1
          ),
        new Map<string, number>()
      )
      .entries(),
  ]
    .sort((a, b) => b[1] - a[1])
    .map(([type, n]) => `${type} (${n})`)
    .join(', ')

  const inPeriod = (l: CommissionLine) =>
    (quarter === 'all' || l.quarter === quarter) &&
    (month === 'all' || monthOf(l.matter.submission_date) === month)
  // Commissions list the matters someone consulted on; bonuses, the ones someone submitted.
  const commissionDetail = lines.filter((l) => l.consultedBy && inPeriod(l))
  const bonusDetail = lines.filter((l) => l.submittedBy && inPeriod(l))

  function exportCsv(kind: Kind) {
    const isCommission = kind === 'commissions'
    const detail = isCommission ? commissionDetail : bonusDetail
    const header = [
      'Quarter',
      'Client',
      'Matter Number',
      'Case Type',
      'Applicants',
      'Submission Date',
      isCommission ? 'Consulted By' : 'Submitted By',
      isCommission ? 'Conversion Commission' : 'Submission Bonus',
      'Notes',
    ]
    const rows = detail.map((l) => [
      `Q${l.quarter}`,
      l.matter.client_name ?? '',
      l.matter.display_number ?? '',
      l.matter.practice_area ?? '',
      l.applicants,
      l.matter.submission_date,
      (isCommission ? l.consultedBy : l.submittedBy) ?? '',
      isCommission ? l.conversion : l.bonus,
      isCommission ? l.conversionNote : l.bonusNote,
    ])
    const csv = [header, ...rows].map((r) => r.map(csvEscape).join(',')).join('\r\n')
    // BOM so Excel reads the file as UTF-8 and keeps names intact.
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    const period =
      month !== 'all' ? `m${month}` : quarter === 'all' ? 'all-quarters' : `q${quarter}`
    a.download = `${kind}-${year}-${period}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const th = { cursor: 'default' } as const
  const thNum = { cursor: 'default', textAlign: 'right' } as const

  // One person's amount in a quarter, for the section being drawn.
  const amountOf = (p: (typeof people)[number], q: 1 | 2 | 3 | 4, kind: Kind) =>
    kind === 'commissions' ? p.quarters[q].conversions : p.quarters[q].submissions

  // What the firm pays in each part, for the period being looked at.
  const periodQuarters = quarter === 'all' ? QUARTERS : ([quarter] as const)
  const firmTotal = (kind: Kind) =>
    people.reduce((t, p) => t + periodQuarters.reduce((n, q) => n + amountOf(p, q, kind), 0), 0)
  const commissionTotal = firmTotal('commissions')
  const bonusTotal = firmTotal('bonuses')
  // Details stay closed until a slice is chosen; with nothing to pay there is no
  // pie to click, so show both.
  const nothing = commissionTotal + bonusTotal === 0
  const showCommissions = nothing || open === 'commissions'
  const showBonuses = nothing || open === 'bonuses'

  // How many applications they submitted in a quarter (bonuses only).
  const countOf = (p: (typeof people)[number], q: 1 | 2 | 3 | 4) => p.quarters[q].submitted

  function quarterTable(kind: Kind) {
    const shown = quarter === 'all' ? QUARTERS : ([quarter] as const)
    // Bonuses list everyone who submitted anything, even if no bonus is due yet.
    const rows = people.filter((p) =>
      shown.some((q) => (kind === 'bonuses' ? countOf(p, q) : amountOf(p, q, kind)) > 0)
    )
    if (rows.length === 0) {
      return <div className="att-empty">Nothing to pay in this period.</div>
    }
    const isBonus = kind === 'bonuses'
    // A bonus cell shows the amount, with how many were submitted under it.
    const cellOf = (amount: number, submitted: number) =>
      isBonus ? (
        <>
          {money(amount)}
          <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 400 }}>
            {submitted} submitted
            {amount === 0 &&
              submitted < BONUS_QUARTER_TARGET &&
              ` · ${BONUS_QUARTER_TARGET - submitted} to go`}
          </div>
        </>
      ) : (
        money(amount)
      )
    const firm = shown.map((q) => rows.reduce((t, p) => t + amountOf(p, q, kind), 0))
    const firmCount = shown.map((q) => rows.reduce((t, p) => t + countOf(p, q), 0))
    const grand = firm.reduce((t, n) => t + n, 0)
    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th style={th}>Consultant</th>
              {shown.map((q) => (
                <th key={q} style={thNum}>
                  Q{q}
                </th>
              ))}
              <th style={thNum}>Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const total = shown.reduce((t, q) => t + amountOf(p, q, kind), 0)
              return (
                <tr key={p.person}>
                  <td className="client">{p.person}</td>
                  {shown.map((q) => (
                    <td key={q} className="num">
                      {cellOf(amountOf(p, q, kind), countOf(p, q))}
                    </td>
                  ))}
                  <td className="num client">
                    {cellOf(
                      total,
                      shown.reduce((t, q) => t + countOf(p, q), 0)
                    )}
                  </td>
                </tr>
              )
            })}
            <tr>
              <td className="client">All consultants</td>
              {firm.map((n, i) => (
                <td key={i} className="num client">
                  {isBonus ? (
                    <>
                      {money(n)}
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 400 }}>
                        {firmCount[i]} submitted
                      </div>
                    </>
                  ) : (
                    money(n)
                  )}
                </td>
              ))}
              <td className="num client">
                {money(grand)}
                {isBonus && (
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 400 }}>
                    {firmCount.reduce((t, n) => t + n, 0)} submitted
                  </div>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    )
  }

  function detailTable(kind: Kind) {
    const isCommission = kind === 'commissions'
    const detail = isCommission ? commissionDetail : bonusDetail
    return (
      <div className="attention-group" style={{ marginTop: 18 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <h3>
            {isCommission ? 'Matters behind the commissions' : 'Matters behind the bonuses'} (
            {detail.length})
          </h3>
          {canExport && (
            <button
              onClick={() => exportCsv(kind)}
              disabled={detail.length === 0}
              className="cp-btn"
            >
              Export {isCommission ? 'commissions' : 'bonuses'} (CSV, opens in Excel)
            </button>
          )}
        </div>

        {detail.length === 0 ? (
          <div className="att-empty">Nothing in this period.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={th}>Client</th>
                  <th style={th}>Matter</th>
                  <th style={th}>Case Type</th>
                  <th style={thNum}>Applicants</th>
                  <th style={th}>Submitted</th>
                  <th style={th}>{isCommission ? 'Consulted by' : 'Submitted by'}</th>
                  <th style={thNum}>{isCommission ? 'Commission' : 'Bonus'}</th>
                  <th style={th}>Notes</th>
                </tr>
              </thead>
              <tbody>
                {groupByMonth(detail, (l) => l.matter.submission_date).map((g) => {
                  const total = g.rows.reduce(
                    (t, l) => t + (isCommission ? l.conversion : l.bonus),
                    0
                  )
                  return (
                    <Fragment key={g.key}>
                      <tr>
                        <td
                          colSpan={8}
                          className="client"
                          style={{ background: 'var(--warmgrey)' }}
                        >
                          {g.label} · {g.rows.length} matter{g.rows.length === 1 ? '' : 's'}
                          {total > 0 && ` · ${money(total)}`}
                        </td>
                      </tr>
                      {g.rows.map((l) => (
                        <tr key={l.matter.id}>
                          <td className="client">{l.matter.client_name ?? '—'}</td>
                          <td>{l.matter.display_number ?? '—'}</td>
                          <td>{l.matter.practice_area ?? '—'}</td>
                          <td className="num">{l.applicants}</td>
                          <td>{l.matter.submission_date}</td>
                          <td>{(isCommission ? l.consultedBy : l.submittedBy) ?? '—'}</td>
                          <td className="num">{money(isCommission ? l.conversion : l.bonus)}</td>
                          <td>{isCommission ? l.conversionNote : l.bonusNote}</td>
                        </tr>
                      ))}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <select
          className="control-select"
          value={year}
          onChange={(e) => {
            setYear(Number(e.target.value))
            setMonth('all')
          }}
          aria-label="Year"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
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

      {people.length === 0 ? (
        <div className="att-empty">No submitted immigration matters in {year}.</div>
      ) : (
        <>
          <EarningsPie
            slices={[
              {
                key: 'commissions',
                label: 'Conversion commissions',
                value: commissionTotal,
                color: 'var(--red)',
              },
              {
                key: 'bonuses',
                label: 'Submission bonuses',
                value: bonusTotal,
                color: 'var(--gold)',
              },
            ]}
            selected={open}
            onSelect={setOpen}
          />

          {showCommissions && (
            <div className="attention-group">
              <h3>Conversion commissions</h3>
              <div className="count-note" style={{ marginTop: 0, marginBottom: 12 }}>
                Paid to whoever consulted with the client before sign-up.
              </div>
              {noRate > 0 && (
                <div className="fc-note" style={{ marginBottom: 12 }}>
                  <span>
                    {`${noRate} conversion${noRate === 1 ? '' : 's'} on a case type with no commission rate (counted as $0): ${noRateTypes}.`}
                  </span>
                </div>
              )}
              {quarterTable('commissions')}
              {detailTable('commissions')}
            </div>
          )}

          {showBonuses && (
            <div className="attention-group" style={{ marginTop: 28 }}>
              <h3>Submission bonuses</h3>
              <div className="count-note" style={{ marginTop: 0, marginBottom: 12 }}>
                Paid to the responsible attorney who submitted the application, once they have
                submitted 15 applications in the quarter. Below that the amount is $0, but the
                number submitted is always shown.
              </div>
              {quarterTable('bonuses')}
              {detailTable('bonuses')}
            </div>
          )}
        </>
      )}
    </div>
  )
}
