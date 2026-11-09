'use client'

import { Fragment, useMemo, useState } from 'react'
import {
  computeCommissions,
  type CommissionLine,
  type CommissionMatter,
} from '@/lib/commissions/commissions'

const QUARTERS = [1, 2, 3, 4] as const
const money = (n: number) => (n === 0 ? '–' : `$${n.toLocaleString('en-CA')}`)

function csvEscape(value: string | number): string {
  const s = String(value)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// The quarterly commission table: for each consultant, what they earn from
// conversions and from submissions in each quarter, then the same for the firm.
// Under it, every submitted matter behind those numbers, so each figure can be
// checked and downloaded.
export function CommissionsPanel({
  matters,
  firstSubmittedByClient,
  years,
  canExport,
}: {
  matters: CommissionMatter[]
  firstSubmittedByClient: Record<number, number>
  // Newest first.
  years: number[]
  canExport: boolean
}) {
  const [year, setYear] = useState(years[0])
  const [quarter, setQuarter] = useState<'all' | 1 | 2 | 3 | 4>('all')

  const { lines, people } = useMemo(
    () => computeCommissions(matters, firstSubmittedByClient, year),
    [matters, firstSubmittedByClient, year]
  )

  const quarterTotals = QUARTERS.map((q) =>
    people.reduce(
      (t, p) => ({
        conversions: t.conversions + p.quarters[q].conversions,
        submissions: t.submissions + p.quarters[q].submissions,
      }),
      { conversions: 0, submissions: 0 }
    )
  )
  const grand = quarterTotals.reduce(
    (t, q) => ({ conversions: t.conversions + q.conversions, submissions: t.submissions + q.submissions }),
    { conversions: 0, submissions: 0 }
  )

  const detail = lines.filter((l) => quarter === 'all' || l.quarter === quarter)
  const noRateLines = lines.filter((l) => l.conversionNote === 'No commission rate for this case type')
  const noRate = noRateLines.length
  // Which case types are missing a rate, with how many conversions each.
  const noRateTypes = [
    ...noRateLines
      .reduce((m, l) => m.set(l.matter.practice_area ?? 'No case type', (m.get(l.matter.practice_area ?? 'No case type') ?? 0) + 1), new Map<string, number>())
      .entries(),
  ]
    .sort((a, b) => b[1] - a[1])
    .map(([type, n]) => `${type} (${n})`)
    .join(', ')
  const notLinked = lines.filter((l) => l.conversionNote.startsWith('Client not linked')).length

  function exportCsv() {
    const header = [
      'Quarter',
      'Client',
      'Matter Number',
      'Case Type',
      'Applicants',
      'Submission Date',
      'Submitted By',
      'Submission Bonus',
      'Consulted By',
      'Conversion Commission',
      'Notes',
    ]
    const rows = detail.map((l: CommissionLine) => [
      `Q${l.quarter}`,
      l.matter.client_name ?? '',
      l.matter.display_number ?? '',
      l.matter.practice_area ?? '',
      l.applicants,
      l.matter.submission_date,
      l.submittedBy ?? '',
      l.bonus,
      l.consultedBy ?? '',
      l.conversion,
      [l.bonusNote, l.conversionNote].filter(Boolean).join('; '),
    ])
    const csv = [header, ...rows].map((r) => r.map(csvEscape).join(',')).join('\r\n')
    // BOM so Excel reads the file as UTF-8 and keeps names intact.
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `commissions-${year}-${quarter === 'all' ? 'all-quarters' : `q${quarter}`}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const th = { cursor: 'default' } as const
  const thNum = { cursor: 'default', textAlign: 'right' } as const

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <select
          className="control-select"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          aria-label="Year"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>

      {(noRate > 0 || notLinked > 0) && (
        <div className="fc-note" style={{ marginBottom: 12 }}>
          <span>
            {noRate > 0 &&
              `${noRate} conversion${noRate === 1 ? '' : 's'} on a case type with no commission rate (counted as $0): ${noRateTypes}. `}
            {notLinked > 0 &&
              `${notLinked} PR matter${notLinked === 1 ? '' : 's'} not linked to a client yet, so the earlier-application check was skipped: run Sync all matters.`}
          </span>
        </div>
      )}

      {people.length === 0 ? (
        <div className="att-empty">No submitted immigration matters in {year}.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={th}>Consultant</th>
                <th style={th}>Period</th>
                <th style={thNum}>Conversions</th>
                <th style={thNum}>Submissions</th>
                <th style={thNum}>Total</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => {
                const total = QUARTERS.reduce(
                  (t, q) => ({
                    conversions: t.conversions + p.quarters[q].conversions,
                    submissions: t.submissions + p.quarters[q].submissions,
                  }),
                  { conversions: 0, submissions: 0 }
                )
                return (
                  <Fragment key={p.person}>
                    {QUARTERS.map((q, i) => (
                      <tr key={q}>
                        <td className="client">{i === 0 ? p.person : ''}</td>
                        <td>Q{q}</td>
                        <td className="num">{money(p.quarters[q].conversions)}</td>
                        <td className="num">{money(p.quarters[q].submissions)}</td>
                        <td className="num">
                          {money(p.quarters[q].conversions + p.quarters[q].submissions)}
                        </td>
                      </tr>
                    ))}
                    <tr>
                      <td></td>
                      <td className="client">Total</td>
                      <td className="num client">{money(total.conversions)}</td>
                      <td className="num client">{money(total.submissions)}</td>
                      <td className="num client">{money(total.conversions + total.submissions)}</td>
                    </tr>
                  </Fragment>
                )
              })}
              {QUARTERS.map((q, i) => (
                <tr key={`firm-${q}`}>
                  <td className="client">{i === 0 ? 'All consultants' : ''}</td>
                  <td>Q{q}</td>
                  <td className="num">{money(quarterTotals[i].conversions)}</td>
                  <td className="num">{money(quarterTotals[i].submissions)}</td>
                  <td className="num">
                    {money(quarterTotals[i].conversions + quarterTotals[i].submissions)}
                  </td>
                </tr>
              ))}
              <tr>
                <td></td>
                <td className="client">Total</td>
                <td className="num client">{money(grand.conversions)}</td>
                <td className="num client">{money(grand.submissions)}</td>
                <td className="num client">{money(grand.conversions + grand.submissions)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="attention-group" style={{ marginTop: 22 }}>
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
            Matters behind these numbers ({detail.length})
          </h3>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <select
              className="control-select"
              value={quarter}
              onChange={(e) =>
                setQuarter(e.target.value === 'all' ? 'all' : (Number(e.target.value) as 1 | 2 | 3 | 4))
              }
              aria-label="Quarter"
            >
              <option value="all">All quarters</option>
              {QUARTERS.map((q) => (
                <option key={q} value={q}>
                  Q{q}
                </option>
              ))}
            </select>
            {canExport && (
              <button onClick={exportCsv} disabled={detail.length === 0} className="cp-btn">
                Export (CSV, opens in Excel)
              </button>
            )}
          </div>
        </div>

        {detail.length === 0 ? (
          <div className="att-empty">Nothing submitted in this period.</div>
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
                  <th style={th}>Submitted by</th>
                  <th style={thNum}>Bonus</th>
                  <th style={th}>Consulted by</th>
                  <th style={thNum}>Conversion</th>
                  <th style={th}>Notes</th>
                </tr>
              </thead>
              <tbody>
                {detail.map((l) => (
                  <tr key={l.matter.id}>
                    <td className="client">{l.matter.client_name ?? '—'}</td>
                    <td>{l.matter.display_number ?? '—'}</td>
                    <td>{l.matter.practice_area ?? '—'}</td>
                    <td className="num">{l.applicants}</td>
                    <td>{l.matter.submission_date}</td>
                    <td>{l.submittedBy ?? '—'}</td>
                    <td className="num">{money(l.bonus)}</td>
                    <td>{l.consultedBy ?? '—'}</td>
                    <td className="num">{money(l.conversion)}</td>
                    <td>{[l.bonusNote, l.conversionNote].filter(Boolean).join('; ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
