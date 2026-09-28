'use client'

import { useMemo, useState } from 'react'

type Matter = {
  id: number
  display_number: string | null
  client_name: string | null
  practice_area: string | null
  matter_stage: string | null
  responsible_attorney: string | null
  responsible_staff: string | null
  open_date: string | null
  applicant_count: number | null
}

type SortKey =
  | 'client_name'
  | 'practice_area'
  | 'matter_stage'
  | 'responsible_attorney'
  | 'responsible_staff'
  | 'days_open'
  | 'applicant_count'

function daysOpen(openDate: string | null): number | null {
  if (!openDate) return null
  
  return Math.floor((Date.now() - new Date(openDate).getTime()) / (1000 * 60 * 60 * 24))
}

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'client_name', label: 'Client' },
  { key: 'practice_area', label: 'Case Type' },
  { key: 'matter_stage', label: 'Stage' },
  { key: 'responsible_attorney', label: 'Lead' },
  { key: 'responsible_staff', label: 'Case Officer' },
  { key: 'days_open', label: 'Days Open' },
  { key: 'applicant_count', label: 'Apps' },
]

export function MattersTable({ matters }: { matters: Matter[] }) {
  const [search, setSearch] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('days_open')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    let result = matters.map((m) => ({ ...m, days_open: daysOpen(m.open_date) }))

    if (q) {
      result = result.filter((m) =>
        [m.display_number, m.client_name, m.practice_area, m.matter_stage]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(q))
      )
    }

    result.sort((a, b) => {
      const av = a[sortKey]
      const bv = b[sortKey]
      if (av == null) return 1
      if (bv == null) return -1
      const cmp = typeof av === 'number' ? av - (bv as number) : String(av).localeCompare(String(bv))
      return sortDir === 'asc' ? cmp : -cmp
    })

    return result
  }, [matters, search, sortKey, sortDir])

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  return (
    <div>
      <input
        type="text"
        placeholder="Search by client, case type, stage..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-3 w-full max-w-sm rounded-md border border-gray-300 px-3 py-2 text-sm"
      />
      <div className="overflow-x-auto bg-white rounded-lg border border-gray-200">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-gray-500">
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  onClick={() => toggleSort(col.key)}
                  className="px-3 py-2 font-medium cursor-pointer select-none whitespace-nowrap"
                >
                  {col.label}
                  {sortKey === col.key && (sortDir === 'asc' ? ' ▲' : ' ▼')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} className="border-b border-gray-100 last:border-0">
                <td className="px-3 py-2 text-gray-900">{m.client_name ?? '—'}</td>
                <td className="px-3 py-2 text-gray-700">{m.practice_area ?? '—'}</td>
                <td className="px-3 py-2 text-gray-700">{m.matter_stage ?? '—'}</td>
                <td className="px-3 py-2 text-gray-700">{m.responsible_attorney ?? '—'}</td>
                <td className="px-3 py-2 text-gray-700">{m.responsible_staff ?? '—'}</td>
                <td className="px-3 py-2 text-gray-700">{m.days_open ?? '—'}</td>
                <td className="px-3 py-2 text-gray-700">{m.applicant_count ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-gray-400">
        {rows.length} of {matters.length} matters
      </p>
    </div>
  )
}
