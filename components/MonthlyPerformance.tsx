'use client'

import { useMemo, useState } from 'react'
import type { OwnerField } from '@/lib/dashboard/assistants'
import { isConsultant, nameResolver } from '@/lib/dashboard/conversions'
import { SyncAllMattersButton } from '@/components/SyncAllMattersButton'

type MonthCol = { key: string; label: string }

export type Submission = {
  id: number
  display_number: string | null
  // Clio: "Was PNP App completed with IPC". Yes means this PR matter pays half commission.
  pnp_with_ipc: string | null
  client_name: string | null
  practice_area: string | null
  // Free text from Clio; tells which kind of service a service matter is.
  description: string | null
  matter_stage: string | null
  status: string | null
  responsible_attorney: string | null
  responsible_staff: string | null
  applicant_count: number | null
  // Who held the consultation before sign-up; the conversion is credited to them.
  consulted_by: string | null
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
  canSync,
  showConversions = false,
  by = 'responsible_attorney',
}: {
  months: MonthCol[]
  roster: string[]
  submissions: Submission[]
  exportName: string
  canExport: boolean
  canSync: boolean
  // Adds each person's conversions (the submitted matters they consulted on).
  showConversions?: boolean
  by?: OwnerField
}) {
  const ownerLabel = by === 'responsible_staff' ? 'Responsible Staff' : 'Responsible Attorney'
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
    type Counts = { matters: number; applications: number; conversions: number }
    const empty = (): Counts => ({ matters: 0, applications: 0, conversions: 0 })
    const byAttorney = new Map<string, Counts>()
    for (const name of roster) byAttorney.set(name, empty())
    for (const s of inPeriod) {
      const name = s[by] ?? 'Unassigned'
      const cur = byAttorney.get(name) ?? empty()
      cur.matters += 1
      cur.applications += s.applicant_count ?? 0
      byAttorney.set(name, cur)
    }
    if (showConversions) {
      const resolve = nameResolver([...byAttorney.keys()])
      for (const s of inPeriod) {
        if (!isConsultant(s.consulted_by)) continue
        const name = resolve(s.consulted_by)
        const cur = byAttorney.get(name) ?? empty()
        cur.conversions += 1
        byAttorney.set(name, cur)
      }
    }
    return [...byAttorney.entries()]
      .map(([attorney, v]) => ({ attorney, ...v }))
      .sort(
        (a, b) =>
          b.applications - a.applications ||
          b.matters - a.matters ||
          a.attorney.localeCompare(b.attorney)
      )
  }, [roster, inPeriod, by, showConversions])

  const totals = summary.reduce(
    (t, r) => ({
      matters: t.matters + r.matters,
      applications: t.applications + r.applications,
      conversions: t.conversions + r.conversions,
    }),
    { matters: 0, applications: 0, conversions: 0 }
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
      ...(showConversions ? ['Consulted Before Sign-up'] : []),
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
      ...(showConversions ? [s.consulted_by ?? ''] : []),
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
        {canSync && <SyncAllMattersButton />}
        {canExport && (
          <button onClick={exportCsv} disabled={inPeriod.length === 0} className="cp-btn">
            Export {periodLabel} (CSV, opens in Excel)
          </button>
        )}
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th style={{ cursor: 'default' }}>{ownerLabel}</th>
              <th style={{ cursor: 'default', textAlign: 'right' }}>Matters Submitted</th>
              <th style={{ cursor: 'default', textAlign: 'right' }}>Applications Submitted</th>
              {showConversions && (
                <th style={{ cursor: 'default', textAlign: 'right' }}>Conversions</th>
              )}
            </tr>
          </thead>
          <tbody>
            {summary.map((r) => (
              <tr key={r.attorney}>
                <td className="client">{r.attorney}</td>
                <td className="num">{show(r.matters)}</td>
                <td className="num">{show(r.applications)}</td>
                {showConversions && <td className="num">{show(r.conversions)}</td>}
              </tr>
            ))}
            <tr>
              <td className="client">Total</td>
              <td className="num client">{show(totals.matters)}</td>
              <td className="num client">{show(totals.applications)}</td>
              {showConversions && <td className="num client">{show(totals.conversions)}</td>}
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
                  {showConversions && <th style={{ cursor: 'default' }}>Consulted by</th>}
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
                    {showConversions && <td>{s.consulted_by ?? dash}</td>}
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
