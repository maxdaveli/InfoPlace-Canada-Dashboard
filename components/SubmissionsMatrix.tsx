'use client'

import { useMemo, useState } from 'react'
import type { Submission } from '@/components/MonthlyPerformance'
import { isConsultant, nameResolver } from '@/lib/dashboard/conversions'

type Month = { key: string; label: string }
type Measure = 'matters' | 'applications' | 'conversions'

const MEASURES: { value: Measure; label: string }[] = [
  { value: 'matters', label: 'Matters submitted' },
  { value: 'applications', label: 'Applications submitted' },
  { value: 'conversions', label: 'Conversions (consulted, then submitted)' },
]

// One row per consultant, one column per month, so a month's figure for each
// person can be read straight across. Counted exactly like Monthly Performance:
// a matter counts in the month of its Submission Date, and its applications are
// the number of applicants on it.
export function SubmissionsMatrix({
  months,
  submissions,
}: {
  // Newest first, as lastMonths gives them; shown oldest to newest.
  months: Month[]
  submissions: Submission[]
}) {
  const [measure, setMeasure] = useState<Measure>('matters')
  const columns = useMemo(() => [...months].reverse(), [months])

  const { rows, columnTotals, grandTotal } = useMemo(() => {
    // Conversions go to whoever held the consultation, not whoever submitted.
    const resolve = nameResolver(
      submissions.flatMap((s) => (s.responsible_attorney ? [s.responsible_attorney] : []))
    )
    const byPerson = new Map<string, Map<string, number>>()
    for (const s of submissions) {
      const month = s.submission_date.slice(0, 7)
      if (!columns.some((c) => c.key === month)) continue
      if (measure === 'conversions' && !isConsultant(s.consulted_by)) continue
      const person =
        measure === 'conversions' ? resolve(s.consulted_by ?? '') : (s.responsible_attorney ?? 'Unassigned')
      const value = measure === 'applications' ? (s.applicant_count ?? 0) : 1
      const cells = byPerson.get(person) ?? new Map<string, number>()
      cells.set(month, (cells.get(month) ?? 0) + value)
      byPerson.set(person, cells)
    }

    const rows = [...byPerson.entries()]
      .map(([person, cells]) => ({
        person,
        cells,
        total: [...cells.values()].reduce((sum, n) => sum + n, 0),
      }))
      .sort((a, b) => b.total - a.total || a.person.localeCompare(b.person))

    const columnTotals = columns.map((c) =>
      rows.reduce((sum, r) => sum + (r.cells.get(c.key) ?? 0), 0)
    )
    return { rows, columnTotals, grandTotal: rows.reduce((sum, r) => sum + r.total, 0) }
  }, [submissions, columns, measure])

  const show = (n: number) => (n === 0 ? '–' : n)
  const currentKey = months[0]?.key

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <select
          className="control-select"
          value={measure}
          onChange={(e) => setMeasure(e.target.value as Measure)}
          aria-label="Measure"
        >
          {MEASURES.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {rows.length === 0 ? (
        <div className="att-empty">
          {measure === 'conversions'
            ? 'No conversions recorded. A matter shows here once it is submitted and "Who consulted with Client before sign up" is filled in on it in Clio.'
            : 'Nothing submitted in the last 12 months.'}
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ cursor: 'default' }}>Consultant</th>
                {columns.map((c) => (
                  <th
                    key={c.key}
                    style={{ cursor: 'default', textAlign: 'right', whiteSpace: 'nowrap' }}
                  >
                    {c.label}
                    {c.key === currentKey && <div style={{ fontWeight: 500 }}>so far</div>}
                  </th>
                ))}
                <th style={{ cursor: 'default', textAlign: 'right' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.person}>
                  <td className="client">{r.person}</td>
                  {columns.map((c) => (
                    <td key={c.key} className="num">
                      {show(r.cells.get(c.key) ?? 0)}
                    </td>
                  ))}
                  <td className="num client">{show(r.total)}</td>
                </tr>
              ))}
              <tr>
                <td className="client">Total</td>
                {columnTotals.map((n, i) => (
                  <td key={columns[i].key} className="num client">
                    {show(n)}
                  </td>
                ))}
                <td className="num client">{show(grandTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
