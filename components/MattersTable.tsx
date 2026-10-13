'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { MATTERS_PRESET_EVENT, type MattersPresetDetail } from '@/components/ConsultantPipelines'

type Matter = {
  id: number
  display_number: string | null
  client_name: string | null
  practice_area: string | null
  status: string | null
  matter_stage: string | null
  responsible_attorney: string | null
  responsible_staff: string | null
  open_date: string | null
  applicant_count: number | null
}

type SortKey =
  | 'client_name'
  | 'practice_area'
  | 'status'
  | 'matter_stage'
  | 'responsible_attorney'
  | 'responsible_staff'
  | 'days_open'
  | 'applicant_count'

const ALL = '__all__'
const PAGE_SIZE = 10

function daysOpen(openDate: string | null): number | null {
  if (!openDate) return null
  return Math.floor((Date.now() - new Date(openDate).getTime()) / (1000 * 60 * 60 * 24))
}

function uniqueSorted(values: (string | null)[]): string[] {
  return Array.from(new Set(values.filter((v): v is string => Boolean(v)))).sort((a, b) =>
    a.localeCompare(b)
  )
}

const COLUMNS: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: 'client_name', label: 'Client' },
  { key: 'practice_area', label: 'Case Type' },
  { key: 'status', label: 'Status' },
  { key: 'matter_stage', label: 'Stage' },
  { key: 'responsible_attorney', label: 'Responsible Attorney' },
  { key: 'responsible_staff', label: 'Responsible Staff' },
  { key: 'days_open', label: 'Days Open', numeric: true },
  { key: 'applicant_count', label: 'Apps', numeric: true },
]

export function MattersTable({ matters }: { matters: Matter[] }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState(ALL)
  const [stage, setStage] = useState(ALL)
  const [attorney, setAttorney] = useState(ALL)
  const [staff, setStaff] = useState(ALL)
  const [sortKey, setSortKey] = useState<SortKey>('days_open')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)
  const [preset, setPreset] = useState<{ label: string; ids: Set<number> } | null>(null)
  const topRef = useRef<HTMLDivElement>(null)

  // "Open in full list" from the consultant cards: show exactly that set of
  // matters, starting from a clean slate of filters.
  useEffect(() => {
    function onPreset(e: Event) {
      const { label, ids } = (e as CustomEvent<MattersPresetDetail>).detail
      setPreset({ label, ids: new Set(ids) })
      setSearch('')
      setStatus(ALL)
      setStage(ALL)
      setAttorney(ALL)
      setStaff(ALL)
      setSortKey('days_open')
      setSortDir('desc')
      setPage(1)
    }
    window.addEventListener(MATTERS_PRESET_EVENT, onPreset)
    return () => window.removeEventListener(MATTERS_PRESET_EVENT, onPreset)
  }, [])

  function goToPage(p: number) {
    setPage(p)
    topRef.current?.scrollIntoView({ block: 'start' })
  }

  const statusOptions = useMemo(() => uniqueSorted(matters.map((m) => m.status)), [matters])
  const stageOptions = useMemo(() => uniqueSorted(matters.map((m) => m.matter_stage)), [matters])
  const attorneyOptions = useMemo(
    () => uniqueSorted(matters.map((m) => m.responsible_attorney)),
    [matters]
  )
  const staffOptions = useMemo(
    () => uniqueSorted(matters.map((m) => m.responsible_staff)),
    [matters]
  )

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    let result = matters.map((m) => ({ ...m, days_open: daysOpen(m.open_date) }))

    if (preset) result = result.filter((m) => preset.ids.has(m.id))
    if (q) {
      result = result.filter((m) =>
        [m.display_number, m.client_name, m.practice_area, m.matter_stage]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(q))
      )
    }
    if (status !== ALL) result = result.filter((m) => m.status === status)
    if (stage !== ALL) result = result.filter((m) => m.matter_stage === stage)
    if (attorney !== ALL) result = result.filter((m) => m.responsible_attorney === attorney)
    if (staff !== ALL) result = result.filter((m) => m.responsible_staff === staff)

    result.sort((a, b) => {
      const av = a[sortKey]
      const bv = b[sortKey]
      if (av == null) return 1
      if (bv == null) return -1
      const cmp = typeof av === 'number' ? av - (bv as number) : String(av).localeCompare(String(bv))
      return sortDir === 'asc' ? cmp : -cmp
    })

    return result
  }, [matters, preset, search, status, stage, attorney, staff, sortKey, sortDir])

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
    setPage(1)
  }

  function updateFilter(setter: (v: string) => void) {
    return (e: React.ChangeEvent<HTMLSelectElement>) => {
      setter(e.target.value)
      setPage(1)
    }
  }

  return (
    <div>
      <div ref={topRef} />
      {preset && (
        <div className="preset-bar">
          <span className="chip recon">Showing: {preset.label}</span>
          <button
            className="link-btn"
            onClick={() => {
              setPreset(null)
              setPage(1)
            }}
          >
            Clear
          </button>
        </div>
      )}
      <div className="filters">
        <input
          type="text"
          placeholder="Search by client, case type, stage..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
        <select value={status} onChange={updateFilter(setStatus)}>
          <option value={ALL}>All statuses</option>
          {statusOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select value={stage} onChange={updateFilter(setStage)}>
          <option value={ALL}>All stages</option>
          {stageOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select value={attorney} onChange={updateFilter(setAttorney)}>
          <option value={ALL}>All responsible attorneys</option>
          {attorneyOptions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <select value={staff} onChange={updateFilter(setStaff)}>
          <option value={ALL}>All responsible staff</option>
          {staffOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div className="table-wrap">
        <table className="matters-table">
          <colgroup>
            <col style={{ width: '16%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '9%' }} />
          </colgroup>
          <thead>
            <tr>
              {COLUMNS.map((col) => (
                <th key={col.key} onClick={() => toggleSort(col.key)}>
                  {col.label}
                  {sortKey === col.key && (sortDir === 'asc' ? ' ▲' : ' ▼')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((m) => (
              <tr key={m.id}>
                <td className="client">{m.client_name ?? '—'}</td>
                <td>{m.practice_area ?? '—'}</td>
                <td>{m.status ?? '—'}</td>
                <td>
                  {m.matter_stage ? (
                    <span className="stage-pill">{m.matter_stage}</span>
                  ) : (
                    '—'
                  )}
                </td>
                <td>{m.responsible_attorney ?? '—'}</td>
                <td>{m.responsible_staff ?? '—'}</td>
                <td className="num">{m.days_open ?? '—'}</td>
                <td className="num">{m.applicant_count ?? '—'}</td>
              </tr>
            ))}
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length} style={{ textAlign: 'center', padding: '20px 12px' }}>
                  No matters match these filters.
                </td>
              </tr>
            )}
            {pageRows.length > 0 &&
              Array.from({ length: PAGE_SIZE - pageRows.length }).map((_, i) => (
                <tr key={`filler-${i}`} aria-hidden>
                  <td colSpan={COLUMNS.length}>&nbsp;</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <div
        className="count-note"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
      >
        <span>
          {rows.length === 0
            ? '0 of'
            : `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, rows.length)} of`}{' '}
          {rows.length} matters
        </span>
        {totalPages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => goToPage(Math.max(1, safePage - 1))}
              disabled={safePage <= 1}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '4px 10px',
                background: 'var(--surface-raised)',
                color: 'var(--ink)',
                opacity: safePage <= 1 ? 0.4 : 1,
                cursor: safePage <= 1 ? 'default' : 'pointer',
              }}
            >
              Previous
            </button>
            <span>
              Page {safePage} of {totalPages}
            </span>
            <button
              onClick={() => goToPage(Math.min(totalPages, safePage + 1))}
              disabled={safePage >= totalPages}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '4px 10px',
                background: 'var(--surface-raised)',
                color: 'var(--ink)',
                opacity: safePage >= totalPages ? 0.4 : 1,
                cursor: safePage >= totalPages ? 'default' : 'pointer',
              }}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
