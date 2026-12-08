'use client'

import { useMemo, useState } from 'react'
import type { OwnerField } from '@/lib/dashboard/assistants'
import {
  ATTENTION_STAGES,
  PIPELINE_STAGE_ORDER,
  PRE_SUBMISSION_STAGES,
} from '@/lib/dashboard/stages'

type Matter = {
  id: number
  display_number: string | null
  client_name: string | null
  practice_area: string | null
  matter_stage: string | null
  applicant_count: number | null
  responsible_attorney: string | null
  responsible_staff: string | null
  open_date: string | null
  submission_date: string | null
}

type DateMode = 'opened' | 'submitted'

const ALL_STAGES_IN_ORDER = [...PIPELINE_STAGE_ORDER, ...ATTENTION_STAGES]

function daysOpen(openDate: string | null): number | null {
  if (!openDate) return null
  return Math.floor((Date.now() - new Date(openDate).getTime()) / (1000 * 60 * 60 * 24))
}

function monthOptions(count = 12) {
  const now = new Date()
  const opts: { value: string; label: string }[] = []
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    opts.push({ value, label: d.toLocaleString('en-US', { month: 'long', year: 'numeric' }) })
  }
  return opts
}

function MatterRow({ m, showStage = false }: { m: Matter; showStage?: boolean }) {
  const days = daysOpen(m.open_date)
  return (
    <div className="att-row">
      <div>
        <div className="who">
          {m.client_name ?? '—'}
          {m.display_number && <span className="meta"> &middot; {m.display_number}</span>}
        </div>
        <div className="meta">
          {m.practice_area ?? '—'}
          {showStage && m.matter_stage && <> &middot; {m.matter_stage}</>}
          {m.responsible_staff && <> &middot; Responsible Staff: {m.responsible_staff}</>}
          {days != null && <> &middot; {days}d open</>}
        </div>
      </div>
      {m.applicant_count != null && <div className="right meta">{m.applicant_count} apps</div>}
    </div>
  )
}

function StageGroups({ matters }: { matters: Matter[] }) {
  const stagesPresent = ALL_STAGES_IN_ORDER.filter((stage) =>
    matters.some((m) => m.matter_stage === stage)
  )
  const otherMatters = matters.filter(
    (m) => m.matter_stage && !ALL_STAGES_IN_ORDER.includes(m.matter_stage)
  )
  const unstaged = matters.filter((m) => !m.matter_stage)

  if (matters.length === 0) {
    return <div className="att-empty">No matters match this filter.</div>
  }

  return (
    <div>
      {stagesPresent.map((stage) => {
        const inStage = matters.filter((m) => m.matter_stage === stage)
        return (
          <div className="attention-group" key={stage}>
            <h3>
              {stage} ({inStage.length})
            </h3>
            {inStage.map((m) => (
              <MatterRow m={m} key={m.id} />
            ))}
          </div>
        )
      })}

      {otherMatters.length > 0 && (
        <div className="attention-group">
          <h3>Other ({otherMatters.length})</h3>
          {otherMatters.map((m) => (
            <MatterRow m={m} showStage key={m.id} />
          ))}
        </div>
      )}

      {unstaged.length > 0 && (
        <div className="attention-group">
          <h3>No stage set ({unstaged.length})</h3>
          {unstaged.map((m) => (
            <MatterRow m={m} key={m.id} />
          ))}
        </div>
      )}
    </div>
  )
}

export function StaffCaseloadBoard({
  matters,
  staff,
  by = 'responsible_attorney',
}: {
  matters: Matter[]
  staff: string[]
  by?: OwnerField
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const [month, setMonth] = useState<string>('all')
  const [dateMode, setDateMode] = useState<DateMode>('opened')
  const months = useMemo(() => monthOptions(12), [])

  const rows = staff.map((name) => ({
    name,
    matters: matters.filter((m) => (m[by] ?? 'Unassigned') === name),
  }))

  const activeRow = rows.find((r) => r.name === selected)

  const filteredMatters = useMemo(() => {
    if (!activeRow) return []
    if (month === 'all') return activeRow.matters
    const dateField = dateMode === 'opened' ? 'open_date' : 'submission_date'
    // Submitted mode goes by Submission Date alone, not stage: staff
    // sometimes submit and forget to move the stage off Document
    // Finalization, and the date is the more reliable signal.
    return activeRow.matters.filter((m) => (m[dateField] ?? '').slice(0, 7) === month)
  }, [activeRow, month, dateMode])

  function close() {
    setSelected(null)
    setMonth('all')
    setDateMode('opened')
  }

  return (
    <div>
      <div className="staff-row-list">
        {rows.map((r) => (
          <button key={r.name} className="staff-row" onClick={() => setSelected(r.name)}>
            <span>{r.name}</span>
            <span className="count">
              {r.matters.length} matters &middot;{' '}
              {
                r.matters.filter(
                  (m) => m.matter_stage && PRE_SUBMISSION_STAGES.includes(m.matter_stage)
                ).length
              }{' '}
              not submitted &rsaquo;
            </span>
          </button>
        ))}
      </div>

      {activeRow && (
        <>
          <div className="drawer-backdrop" onClick={close} />
          <div className="drawer">
            <div className="drawer-header">
              <div>
                <h2 style={{ margin: 0 }}>{activeRow.name}</h2>
                <div className="desc" style={{ margin: 0 }}>
                  {filteredMatters.length} matter{filteredMatters.length === 1 ? '' : 's'}
                  {month === 'all'
                    ? ' · all active'
                    : ` · ${dateMode} in ${months.find((m) => m.value === month)?.label}`}
                </div>
              </div>
              <button className="drawer-close" onClick={close} aria-label="Close">
                &times;
              </button>
            </div>

            <div className="drawer-filters">
              <select value={month} onChange={(e) => setMonth(e.target.value)}>
                <option value="all">All time</option>
                {months.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              {month !== 'all' && (
                <div className="segmented">
                  <button
                    className={dateMode === 'opened' ? 'active' : ''}
                    onClick={() => setDateMode('opened')}
                  >
                    Opened
                  </button>
                  <button
                    className={dateMode === 'submitted' ? 'active' : ''}
                    onClick={() => setDateMode('submitted')}
                  >
                    Submitted
                  </button>
                </div>
              )}
            </div>

            {month !== 'all' && dateMode === 'submitted' && (
              <div className="drawer-caveat">
                <span className="chip warning">
                  Based on Clio&rsquo;s Submission Date field, which isn&rsquo;t filled in on
                  every matter &mdash; treat as a lower bound
                </span>
              </div>
            )}

            <div className="drawer-body">
              <StageGroups matters={filteredMatters} />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
