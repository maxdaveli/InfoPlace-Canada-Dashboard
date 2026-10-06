'use client'

import { useMemo, useState } from 'react'

type MonthCol = { key: string; label: string }

export type Submission = {
  id: number
  display_number: string | null
  client_name: string | null
  practice_area: string | null
  matter_stage: string | null
  status: string | null
  responsible_attorney: string | null
  responsible_staff: string | null
  applicant_count: number | null
  submission_date: string
}

const ALL = 'all'

function csvEscape(value: string | number): string {
  const s = String(value)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function MonthlyPerformance({
  months,
  roster,
  submissions,
  exportName,
  canExport,
}: {
  months: MonthCol[]
  roster: string[]
  submissions: Submission[]
  exportName: string
  canExport: boolean
}) {
  const [period, setPeriod] = useState<string>(months[0].key)

  const inPeriod = useMemo(
    () =>
      submissions
        .filter((s) => period === ALL || s.submission_date.slice(0, 7) === period)
        .sort(
          (a, b) =>
            b.submission_date.localeCompare(a.submission_date) ||
            (a.client_name ?? '').localeCompare(b.client_name ?? '')
        ),
    [submissions, period]
  )

  const summary = useMemo(() => {
    const byAttorney = new Map<string, { matters: number; applications: number }>()
    for (const name of roster) byAttorney.set(name, { matters: 0, applications: 0 })
    for (const s of inPeriod) {
      const name = s.responsible_attorney ?? 'Unassigned'
      const cur = byAttorney.get(name) ?? { matters: 0, applications: 0 }
      cur.matters += 1
      cur.applications += s.applicant_count ?? 0
      byAttorney.set(name, cur)
    }
    return [...byAttorney.entries()]
      .map(([attorney, v]) => ({ attorney, ...v }))
      .sort(
        (a, b) =>
          b.applications - a.applications ||
          b.matters - a.matters ||
          a.attorney.localeCompare(b.attorney)
      )
  }, [roster, inPeriod])

  const totals = summary.reduce(
    (t, r) => ({ matters: t.matters + r.matters, applications: t.applications + r.applications }),
    { matters: 0, applications: 0 }
  )

  const periodLabel =
    period === ALL ? 'the last 12 months' : (months.find((m) => m.key === period)?.label ?? period)

  // Exports the matter-by-matter list for the selected period only.
  function exportCsv() {
    const header = [
      'Client',
      'Matter Number',
      'Case Type',
      'Current Stage',
      'Status',
      'Responsible Attorney',
      'Responsible Staff',
      'Submission Date',
      'Applications',
    ]
    const lines = inPeriod.map((s) => [
      s.client_name ?? '',
      s.display_number ?? '',
      s.practice_area ?? '',
      s.matter_stage ?? '',
      s.status ?? '',
      s.responsible_attorney ?? 'Unassigned',
      s.responsible_staff ?? '',
      s.submission_date,
      s.applicant_count ?? '',
    ])
    const csv = [header, ...lines].map((l) => l.map(csvEscape).join(',')).join('\r\n')

    // BOM so Excel reads the file as UTF-8 and keeps names intact.
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${exportName}-${period === ALL ? 'last-12-months' : period}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const show = (n: number) => (n === 0 ? '–' : n)
  const dash = '—'

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 12,
          flexWrap: 'wrap',
        }}
      >
        <select
          className="control-select"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          aria-label="Month"
        >
          {months.map((m) => (
            <option key={m.key} value={m.key}>
              {m.label}
            </option>
          ))}
          <option value={ALL}>All 12 months</option>
        </select>
        {canExport && (
          <button
            onClick={exportCsv}
            disabled={inPeriod.length === 0}
            style={{
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: '7px 12px',
              background: 'var(--surface-raised)',
              color: 'var(--ink)',
              fontSize: '0.83rem',
              fontWeight: 600,
              cursor: inPeriod.length === 0 ? 'default' : 'pointer',
              opacity: inPeriod.length === 0 ? 0.5 : 1,
            }}
          >
            Export {periodLabel} (CSV, opens in Excel)
          </button>
        )}
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th style={{ cursor: 'default' }}>Responsible Attorney</th>
              <th style={{ cursor: 'default', textAlign: 'right' }}>Matters Submitted</th>
              <th style={{ cursor: 'default', textAlign: 'right' }}>Applications Submitted</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((r) => (
              <tr key={r.attorney}>
                <td className="client">{r.attorney}</td>
                <td className="num">{show(r.matters)}</td>
                <td className="num">{show(r.applications)}</td>
              </tr>
            ))}
            <tr>
              <td className="client">Total</td>
              <td className="num client">{show(totals.matters)}</td>
              <td className="num client">{show(totals.applications)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="attention-group" style={{ marginTop: 22 }}>
        <h3>
          Matters submitted in {periodLabel} ({inPeriod.length})
        </h3>
        {inPeriod.length === 0 ? (
          <div className="att-empty">Nothing submitted in this period.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ cursor: 'default' }}>Client</th>
                  <th style={{ cursor: 'default' }}>Matter</th>
                  <th style={{ cursor: 'default' }}>Case Type</th>
                  <th style={{ cursor: 'default' }}>Current Stage</th>
                  <th style={{ cursor: 'default' }}>Responsible Attorney</th>
                  <th style={{ cursor: 'default' }}>Responsible Staff</th>
                  <th style={{ cursor: 'default' }}>Submitted</th>
                  <th style={{ cursor: 'default', textAlign: 'right' }}>Apps</th>
                </tr>
              </thead>
              <tbody>
                {inPeriod.map((s) => (
                  <tr key={s.id}>
                    <td className="client">{s.client_name ?? dash}</td>
                    <td>{s.display_number ?? dash}</td>
                    <td>{s.practice_area ?? dash}</td>
                    <td>
                      {s.matter_stage ? <span className="stage-pill">{s.matter_stage}</span> : dash}
                    </td>
                    <td>{s.responsible_attorney ?? 'Unassigned'}</td>
                    <td>{s.responsible_staff ?? dash}</td>
                    <td>{formatDate(s.submission_date)}</td>
                    <td className="num">{s.applicant_count ?? dash}</td>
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
