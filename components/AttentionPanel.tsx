'use client'

import { useState } from 'react'
import {
  PRE_SUBMISSION_STAGES,
  SUBMITTED_WAITING_STAGES,
  SUBMISSION_SLA_DAYS,
} from '@/lib/dashboard/stages'
import { daysUntil, deadlineChipClass, formatDate, relativeLabel } from '@/lib/dashboard/deadlines'

type Matter = {
  id: number
  display_number: string | null
  client_name: string | null
  matter_stage: string | null
  practice_area: string | null
  responsible_attorney: string | null
  open_date: string | null
  submission_date: string | null
  ircc_deadline: string | null
}

// A client can have several matters (e.g. a work permit and a PNP), so the
// matter number is what tells otherwise-identical rows apart.
function MatterNumber({ n }: { n: string | null }) {
  return n ? <span className="compact-meta">&middot; {n}</span> : null
}

// The four age bands, plus a view that ignores age and lists everything with an
// IRCC deadline, soonest first.
type AgeTier = '0' | '30' | '60' | '90'
type Tier = AgeTier | 'deadline'

const TIER_RANGES: Record<AgeTier, { min: number; max: number | null }> = {
  '0': { min: 0, max: 29 },
  '30': { min: 30, max: 59 },
  '60': { min: 60, max: 89 },
  '90': { min: 90, max: null },
}

function daysSince(date: string | null): number | null {
  if (!date) return null
  return Math.floor((Date.now() - new Date(date).getTime()) / (1000 * 60 * 60 * 24))
}

function agingChipClass(days: number): 'critical' | 'serious' | 'warning' {
  if (days >= 90) return 'critical'
  if (days >= 60) return 'serious'
  return 'warning'
}

function Group({
  title,
  count,
  children,
  empty,
}: {
  title: string
  count: number
  children: React.ReactNode
  empty: string
}) {
  return (
    <div className="attention-group">
      <h3>
        {title} ({count})
      </h3>
      {count > 0 ? children : <div className="att-empty">{empty}</div>}
    </div>
  )
}

function PaginationBar({
  safePage,
  totalPages,
  onPrev,
  onNext,
  rangeLabel,
}: {
  safePage: number
  totalPages: number
  onPrev: () => void
  onNext: () => void
  rangeLabel: string
}) {
  return (
    <div
      className="count-note"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
    >
      <span>{rangeLabel}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button
          onClick={onPrev}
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
          onClick={onNext}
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
    </div>
  )
}

const PAGE_SIZE = 15

export function AttentionPanel({ matters }: { matters: Matter[] }) {
  const [tier, setTier] = useState<Tier>('90')
  const [page, setPage] = useState(1)
  const byDeadline = tier === 'deadline'

  const inPrep = matters.filter(
    (m) => m.matter_stage && PRE_SUBMISSION_STAGES.includes(m.matter_stage)
  )
  // Every matter still in prep that has an IRCC deadline, whatever its age.
  const withDeadline = inPrep.filter((m) => m.ircc_deadline)

  const notYetSubmittedAll = (
    byDeadline
      ? withDeadline
      : inPrep.filter((m) => {
          const range = TIER_RANGES[tier as AgeTier]
          const d = daysSince(m.open_date)
          if (d === null || d < range.min) return false
          if (range.max !== null && d > range.max) return false
          return true
        })
  )
    .map((m) => ({ ...m, days: daysSince(m.open_date) }))
    .sort((a, b) =>
      byDeadline
        ? // Soonest first; deadlines already passed come first of all.
          daysUntil(a.ircc_deadline!) - daysUntil(b.ircc_deadline!)
        : (b.days ?? 0) - (a.days ?? 0)
    )

  const totalPages = Math.max(1, Math.ceil(notYetSubmittedAll.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const notYetSubmitted = notYetSubmittedAll.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  )

  function selectTier(t: Tier) {
    setTier(t)
    setPage(1)
  }

  return (
    <div>
      <div className="segmented" style={{ marginBottom: 12 }}>
        <button className={tier === '0' ? 'active' : ''} onClick={() => selectTier('0')}>
          Under 30 days
        </button>
        <button className={tier === '30' ? 'active' : ''} onClick={() => selectTier('30')}>
          30+ days
        </button>
        <button className={tier === '60' ? 'active' : ''} onClick={() => selectTier('60')}>
          60+ days
        </button>
        <button className={tier === '90' ? 'active' : ''} onClick={() => selectTier('90')}>
          90+ days
        </button>
        <button
          className={tier === 'deadline' ? 'active' : ''}
          onClick={() => selectTier('deadline')}
          title="Every matter still in prep that has an IRCC deadline, soonest first"
        >
          By IRCC deadline ({withDeadline.length})
        </button>
      </div>
      {byDeadline && (
        <div className="count-note" style={{ marginTop: 0, marginBottom: 12 }}>
          Every matter still in prep that has an IRCC deadline, whatever its age &middot; soonest
          deadline first
        </div>
      )}
      {notYetSubmitted.length > 0 ? (
        notYetSubmitted.map((m) => (
          <div className="att-row" key={m.id}>
            <div>
              <div className="who">
                  {m.client_name ?? '—'}
                  <MatterNumber n={m.display_number} />
                </div>
              <div className="meta">
                {m.practice_area ?? '—'} &middot; {m.matter_stage} &middot;{' '}
                {m.responsible_attorney ?? '—'}
              </div>
            </div>
            <div className="right" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
              {(() => {
                const age =
                  m.days !== null ? (
                    <span key="age" className={`chip ${agingChipClass(m.days)}`}>
                      {m.days}d
                    </span>
                  ) : null
                const due = m.ircc_deadline
                  ? (() => {
                      const days = daysUntil(m.ircc_deadline)
                      return (
                        <span key="due" className={`chip ${deadlineChipClass(days)}`}>
                          IRCC deadline: {formatDate(m.ircc_deadline)} &middot; {relativeLabel(days)}
                        </span>
                      )
                    })()
                  : null
                // In the deadline view the deadline is what matters, so it leads.
                return byDeadline ? [due, age] : [age, due]
              })()}
            </div>
          </div>
        ))
      ) : (
        <div className="att-empty">
          {byDeadline
            ? 'No matter still in prep has an IRCC deadline set.'
            : 'Nothing in this range.'}
        </div>
      )}
      {notYetSubmittedAll.length > PAGE_SIZE && (
        <PaginationBar
          safePage={safePage}
          totalPages={totalPages}
          onPrev={() => setPage((p) => Math.max(1, p - 1))}
          onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
          rangeLabel={`${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
            safePage * PAGE_SIZE,
            notYetSubmittedAll.length
          )} of ${notYetSubmittedAll.length}`}
        />
      )}
    </div>
  )
}

export function FlaggedMattersPanel({ matters }: { matters: Matter[] }) {
  const onHold = matters.filter((m) => m.matter_stage === 'ON HOLD')
  const recon = matters.filter((m) => m.matter_stage === 'RECONSIDERATION')

  return (
    <div>
      <Group title="On hold" count={onHold.length} empty="Nothing on hold.">
        {onHold.map((m) => (
          <div className="att-row compact" key={m.id}>
            <div className="who">
              {m.client_name ?? '—'}
              <MatterNumber n={m.display_number} />
              <span className="compact-meta">&middot; {m.practice_area ?? '—'}</span>
            </div>
            <div className="right">
              <span className="chip hold">On hold</span>
            </div>
          </div>
        ))}
      </Group>

      <Group title="Reconsideration" count={recon.length} empty="None in reconsideration.">
        {recon.map((m) => (
          <div className="att-row compact" key={m.id}>
            <div className="who">
              {m.client_name ?? '—'}
              <MatterNumber n={m.display_number} />
              <span className="compact-meta">&middot; {m.practice_area ?? '—'}</span>
            </div>
            <div className="right">
              <span className="chip recon">Recon</span>
            </div>
          </div>
        ))}
      </Group>
    </div>
  )
}

function PaginatedRows<T extends { id: number }>({
  items,
  pageSize,
  renderRow,
  emptyText,
}: {
  items: T[]
  pageSize: number
  renderRow: (item: T) => React.ReactNode
  emptyText: string
}) {
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageItems = items.slice((safePage - 1) * pageSize, safePage * pageSize)

  if (items.length === 0) return <div className="att-empty">{emptyText}</div>

  return (
    <>
      {pageItems.map(renderRow)}
      {items.length > pageSize && (
        <PaginationBar
          safePage={safePage}
          totalPages={totalPages}
          onPrev={() => setPage((p) => Math.max(1, p - 1))}
          onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
          rangeLabel={`${(safePage - 1) * pageSize + 1}–${Math.min(
            safePage * pageSize,
            items.length
          )} of ${items.length}`}
        />
      )}
    </>
  )
}

const OVERDUE_PAGE_SIZE = 15

export function OverdueSubmissionsPanel({ matters }: { matters: Matter[] }) {
  // Every matter currently waiting on IRCC (SUBMITTED_WAITING_STAGES) falls
  // into exactly one of these four buckets, and the counts below always sum
  // to the "Submitted / awaiting decision" KPI total — nothing is silently
  // dropped, so the breakdown fully reconciles.
  const waiting = matters.filter(
    (m) => m.matter_stage && SUBMITTED_WAITING_STAGES.includes(m.matter_stage)
  )
  const noSla = waiting.filter(
    (m) => !m.practice_area || SUBMISSION_SLA_DAYS[m.practice_area] === undefined
  )
  const withSla = waiting.filter(
    (m) => m.practice_area && SUBMISSION_SLA_DAYS[m.practice_area] !== undefined
  )
  const missingDate = withSla.filter((m) => !m.submission_date)
  const withDate = withSla
    .filter((m) => m.submission_date)
    .map((m) => ({
      ...m,
      daysWaiting: daysSince(m.submission_date)!,
      slaLimit: SUBMISSION_SLA_DAYS[m.practice_area!],
    }))
  const overdue = withDate
    .filter((m) => m.daysWaiting > m.slaLimit)
    .sort((a, b) => b.daysWaiting - a.daysWaiting)
  const withinSla = withDate
    .filter((m) => m.daysWaiting <= m.slaLimit)
    .sort((a, b) => a.slaLimit - a.daysWaiting - (b.slaLimit - b.daysWaiting))

  return (
    <div>
      <div className="count-note" style={{ marginBottom: 16 }}>
        {waiting.length} matters waiting on IRCC &mdash; {overdue.length} past expected decision
        time, {withinSla.length} still within it, {missingDate.length} can&rsquo;t be checked
        (missing Submission Date), {noSla.length} have no defined benchmark for their case type.
      </div>

      <Group title="Overdue" count={overdue.length} empty="Nothing overdue for a decision.">
        <PaginatedRows
          items={overdue}
          pageSize={OVERDUE_PAGE_SIZE}
          emptyText="Nothing overdue for a decision."
          renderRow={(m) => (
            <div className="att-row" key={m.id}>
              <div>
                <div className="who">
                  {m.client_name ?? '—'}
                  <MatterNumber n={m.display_number} />
                </div>
                <div className="meta">
                  {m.practice_area} &middot; {m.matter_stage} &middot;{' '}
                  {m.responsible_attorney ?? '—'}
                </div>
              </div>
              <div className="right">
                <span className="chip critical">{m.daysWaiting - m.slaLimit}d over</span>
              </div>
            </div>
          )}
        />
      </Group>

      <Group title="Within Expected Time" count={withinSla.length} empty="None currently tracked.">
        <PaginatedRows
          items={withinSla}
          pageSize={OVERDUE_PAGE_SIZE}
          emptyText="None currently tracked."
          renderRow={(m) => (
            <div className="att-row" key={m.id}>
              <div>
                <div className="who">
                  {m.client_name ?? '—'}
                  <MatterNumber n={m.display_number} />
                </div>
                <div className="meta">
                  {m.practice_area} &middot; {m.matter_stage} &middot;{' '}
                  {m.responsible_attorney ?? '—'}
                </div>
              </div>
              <div className="right">
                <span className={`chip ${m.slaLimit - m.daysWaiting <= 14 ? 'warning' : 'hold'}`}>
                  {m.slaLimit - m.daysWaiting}d left
                </span>
              </div>
            </div>
          )}
        />
      </Group>

      <Group
        title="Missing Submission Date"
        count={missingDate.length}
        empty="Nothing missing a date."
      >
        <PaginatedRows
          items={missingDate}
          pageSize={OVERDUE_PAGE_SIZE}
          emptyText="Nothing missing a date."
          renderRow={(m) => (
            <div className="att-row" key={m.id}>
              <div>
                <div className="who">
                  {m.client_name ?? '—'}
                  <MatterNumber n={m.display_number} />
                </div>
                <div className="meta">
                  {m.practice_area} &middot; {m.matter_stage} &middot;{' '}
                  {m.responsible_attorney ?? '—'}
                </div>
              </div>
              <div className="right">
                <span className="chip hold">No date</span>
              </div>
            </div>
          )}
        />
      </Group>

      <Group title="No Defined Benchmark" count={noSla.length} empty="None.">
        <PaginatedRows
          items={noSla}
          pageSize={OVERDUE_PAGE_SIZE}
          emptyText="None."
          renderRow={(m) => (
            <div className="att-row" key={m.id}>
              <div>
                <div className="who">
                  {m.client_name ?? '—'}
                  <MatterNumber n={m.display_number} />
                </div>
                <div className="meta">
                  {m.practice_area ?? '—'} &middot; {m.matter_stage} &middot;{' '}
                  {m.responsible_attorney ?? '—'}
                </div>
              </div>
              <div className="right">
                <span className="chip hold">No expected time</span>
              </div>
            </div>
          )}
        />
      </Group>
    </div>
  )
}
