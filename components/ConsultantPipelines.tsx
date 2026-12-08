'use client'

import { useState } from 'react'
import Link from 'next/link'
import { OPEN_PANEL_EVENT } from '@/components/CollapsiblePanel'
import { daysUntil, deadlineChipClass, formatDate, relativeLabel } from '@/lib/dashboard/deadlines'
import type { OwnerField } from '@/lib/dashboard/assistants'
import {
  ADR_STAGE,
  APPLICATION_SHARED_STAGE,
  ATTENTION_STAGES,
  PIPELINE_STAGE_ORDER,
  PRE_SUBMISSION_STAGES,
  SUBMISSION_SLA_DAYS,
  SUBMITTED_WAITING_STAGES,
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
  ircc_deadline: string | null
}

// Same rule as the "Past Expected Decision Time" panel: only matters still
// waiting on IRCC, with a benchmark for their case type and a Submission
// Date, can be measured. Negative means days left before it's overdue.
function daysOverExpected(m: Matter): number | null {
  if (!m.matter_stage || !SUBMITTED_WAITING_STAGES.includes(m.matter_stage)) return null
  const limit = m.practice_area ? SUBMISSION_SLA_DAYS[m.practice_area] : undefined
  if (limit === undefined || !m.submission_date) return null
  return daysOpen(m.submission_date)! - limit
}

// Event the All matters table listens for, so "Open in full list" can hand
// it exactly the matters shown here.
export const MATTERS_PRESET_EVENT = 'matters-table:preset'
export type MattersPresetDetail = { label: string; ids: number[] }

// Everything from Submitted onward folds into one column — the card is about
// where prep work sits, not which IRCC follow-up a matter is waiting on. ADR /
// PFL matters count here too (they have been submitted), and also get their own
// line on the card, because IRCC is waiting on us by a deadline.
// `short` is the axis label, kept brief so seven bars fit across a narrow card;
// `label` is the full name used in tooltips and the detail list.
const COLUMNS = [
  { key: 'onboarding', label: 'Onboarding', short: 'Onboard', stages: ['ONBOARDING'] },
  { key: 'gathering', label: 'Gathering', short: 'Gather', stages: ['DOCUMENT GATHERING'] },
  { key: 'review', label: 'Review', short: 'Review', stages: ['DOCUMENT REVIEW'] },
  {
    key: 'finalization',
    label: 'Finalization',
    short: 'Finalize',
    stages: ['DOCUMENT FINALIZATION'],
  },
  {
    key: 'shared',
    label: 'Application Shared',
    short: 'Shared',
    stages: [APPLICATION_SHARED_STAGE],
  },
  {
    key: 'submission',
    label: 'Submission',
    short: 'Submit',
    stages: PIPELINE_STAGE_ORDER.slice(PIPELINE_STAGE_ORDER.indexOf('SUBMITTED')),
  },
  // Everything not covered by a bar or flag here — other stages (Approved,
  // Tuition Deposit, Letter of Introduction, ...) and matters with no stage —
  // so each card's buckets add up to its total. Matched in bucketMatters.
  { key: 'other', label: 'Other / no stage', short: 'Other', stages: [] as string[] },
]

const FLAGS = [
  { key: 'slow', label: 'slow pre-submission', className: 'serious' },
  { key: 'hold', label: 'on hold', className: 'warning' },
  { key: 'recon', label: 'reconsideration', className: 'recon' },
] as const

const KNOWN_STAGES = new Set([...PIPELINE_STAGE_ORDER, ...ATTENTION_STAGES])

const SLOW_AFTER_DAYS = 30
const CARDS_SHOWN = 3
const MAX_BAR_PX = 96
// Two columns of five.
const DETAIL_PAGE_SIZE = 10

function daysOpen(openDate: string | null): number | null {
  if (!openDate) return null
  return Math.floor((Date.now() - new Date(openDate).getTime()) / (1000 * 60 * 60 * 24))
}

// The bucket for clicking the card's active total: every active matter.
const ACTIVE = 'active'
// Everything still in prep, before Submitted, whatever its age.
const NOT_SUBMITTED = 'not-submitted'

function bucketMatters(matters: Matter[], key: string): Matter[] {
  if (key === ACTIVE) return matters
  if (key === NOT_SUBMITTED) {
    return matters.filter((m) => m.matter_stage && PRE_SUBMISSION_STAGES.includes(m.matter_stage))
  }
  if (key === 'other') {
    return matters.filter((m) => !m.matter_stage || !KNOWN_STAGES.has(m.matter_stage))
  }
  const column = COLUMNS.find((c) => c.key === key)
  if (column) return matters.filter((m) => m.matter_stage && column.stages.includes(m.matter_stage))
  if (key === 'adr') return matters.filter((m) => m.matter_stage === ADR_STAGE)
  if (key === 'hold') return matters.filter((m) => m.matter_stage === 'ON HOLD')
  if (key === 'recon') return matters.filter((m) => m.matter_stage === 'RECONSIDERATION')
  // slow: still in prep 30+ days after opening
  return matters.filter((m) => {
    if (!m.matter_stage || !PRE_SUBMISSION_STAGES.includes(m.matter_stage)) return false
    const d = daysOpen(m.open_date)
    return d !== null && d >= SLOW_AFTER_DAYS
  })
}

function bucketLabel(key: string): string {
  if (key === ACTIVE) return 'All active matters'
  if (key === NOT_SUBMITTED) return 'Not yet submitted'
  const column = COLUMNS.find((c) => c.key === key)
  if (column) return column.label
  if (key === 'adr') return ADR_STAGE
  const flag = FLAGS.find((f) => f.key === key)!
  return flag.label.charAt(0).toUpperCase() + flag.label.slice(1)
}

function firstName(name: string): string {
  return name.split(' ')[0]
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

// Age reads as status: a month in is worth a glance, three months is a problem.
function ageClass(days: number): string {
  if (days >= 90) return 'critical'
  if (days >= 30) return 'warning'
  return 'neutral'
}

function SubmissionPill({ m }: { m: Matter }) {
  const over = daysOverExpected(m)
  if (over === null) {
    const waiting = m.matter_stage && SUBMITTED_WAITING_STAGES.includes(m.matter_stage)
    const hasBenchmark = m.practice_area && SUBMISSION_SLA_DAYS[m.practice_area] !== undefined
    const reason = !waiting
      ? `${m.matter_stage ?? 'No stage'} — no longer waiting on IRCC`
      : !hasBenchmark
        ? 'No expected decision time defined for this case type'
        : 'Missing Submission Date in Clio'
    return (
      <span className="cp-age muted" title={reason}>
        {waiting && hasBenchmark ? 'no date' : '—'}
      </span>
    )
  }
  if (over > 0) {
    return (
      <span className="cp-age critical" title="Past expected decision time">
        {over}d over
      </span>
    )
  }
  return (
    <span className="cp-age neutral" title="Within expected decision time">
      {-over}d left
    </span>
  )
}

type Selection = { lead: string; bucket: string }

// `viewBase` (admin/staff only) adds a link on each card to that person's own page.
// `by` is whose caseload a card counts: consultants (Responsible Attorney) or
// assistants (Responsible Staff). `cardsShown` lets a short, fixed list show in
// full; `firmTotal` is the number "% of firm" is out of, when `matters` is
// already narrowed to part of the firm.
export function ConsultantPipelines({
  matters,
  viewBase,
  by = 'responsible_attorney',
  cardsShown = CARDS_SHOWN,
  firmTotal = matters.length,
  fullList = true,
}: {
  matters: Matter[]
  viewBase?: string
  by?: OwnerField
  cardsShown?: number
  firmTotal?: number
  // Offers "Open in full list", which needs the All matters panel on the same page.
  fullList?: boolean
}) {
  const [selected, setSelected] = useState<Selection | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [page, setPage] = useState(1)
  // Narrow the open list by stage and by case type; "" means all.
  const [stageFilter, setStageFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const isAssistants = by === 'responsible_staff'

  const leads = Array.from(
    matters.reduce((map, m) => {
      const lead = m[by] ?? 'Unassigned'
      map.set(lead, [...(map.get(lead) ?? []), m])
      return map
    }, new Map<string, Matter[]>())
  )
    .map(([name, theirs]) => ({ name, matters: theirs }))
    .sort((a, b) => b.matters.length - a.matters.length)

  const visible = showAll ? leads : leads.slice(0, cardsShown)
  const hidden = leads.slice(cardsShown)
  const hiddenTotal = hidden.reduce((sum, l) => sum + l.matters.length, 0)

  // One scale across every visible card so consultants compare at a glance.
  const maxCount = Math.max(
    1,
    ...visible.flatMap((l) => COLUMNS.map((c) => bucketMatters(l.matters, c.key).length))
  )

  const selectedLead = selected && leads.find((l) => l.name === selected.lead)
  const isSubmission = selected?.bucket === 'submission'
  const isOther = selected?.bucket === 'other'
  const isAdr = selected?.bucket === 'adr'
  const isActiveList = selected?.bucket === ACTIVE
  const isNotSubmitted = selected?.bucket === NOT_SUBMITTED
  const bucketRows = selectedLead ? bucketMatters(selectedLead.matters, selected.bucket) : []
  // What the two filters can choose from: the stages and case types actually in this list.
  const NO_STAGE = '__none'
  const stageOptions = [...new Set(bucketRows.map((m) => m.matter_stage ?? NO_STAGE))].sort((a, b) =>
    a === NO_STAGE ? 1 : b === NO_STAGE ? -1 : a.localeCompare(b)
  )
  const typeOptions = [...new Set(bucketRows.map((m) => m.practice_area ?? ''))].filter(Boolean).sort()
  const detail = selectedLead
    ? bucketRows
        .filter(
          (m) =>
            (!stageFilter || (m.matter_stage ?? NO_STAGE) === stageFilter) &&
            (!typeFilter || m.practice_area === typeFilter)
        )
        .sort((a, b) => {
        if (isAdr) {
          // Soonest deadline first; matters with no deadline set go last.
          const soon = (m: Matter) => (m.ircc_deadline ? daysUntil(m.ircc_deadline) : Infinity)
          const diff = soon(a) - soon(b)
          if (diff !== 0 && !Number.isNaN(diff)) return diff
        }
        if (isNotSubmitted) {
          // Soonest IRCC deadline first; matters with none follow, oldest first.
          const soon = (m: Matter) => (m.ircc_deadline ? daysUntil(m.ircc_deadline) : Infinity)
          const diff = soon(a) - soon(b)
          if (diff !== 0 && !Number.isNaN(diff)) return diff
        }
        if (isSubmission) {
          // Most overdue first; anything that can't be measured goes last.
          const diff =
            (daysOverExpected(b) ?? -Infinity) - (daysOverExpected(a) ?? -Infinity)
          if (diff !== 0 && !Number.isNaN(diff)) return diff
        }
        return (daysOpen(b.open_date) ?? -1) - (daysOpen(a.open_date) ?? -1)
      })
    : []
  const detailApplicants = detail.reduce((sum, m) => sum + (m.applicant_count ?? 1), 0)
  const detailTitle = selected ? `${selected.lead} · ${bucketLabel(selected.bucket)}` : ''

  const totalPages = Math.max(1, Math.ceil(detail.length / DETAIL_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = detail.slice((safePage - 1) * DETAIL_PAGE_SIZE, safePage * DETAIL_PAGE_SIZE)

  function toggle(lead: string, bucket: string) {
    setSelected((s) => (s?.lead === lead && s.bucket === bucket ? null : { lead, bucket }))
    setPage(1)
    setStageFilter('')
    setTypeFilter('')
  }

  function openInFullList() {
    window.dispatchEvent(
      new CustomEvent<MattersPresetDetail>(MATTERS_PRESET_EVENT, {
        detail: { label: detailTitle, ids: detail.map((m) => m.id) },
      })
    )
    // All matters may be folded away; open it, then scroll once it has expanded.
    window.dispatchEvent(new CustomEvent<string>(OPEN_PANEL_EVENT, { detail: 'all-matters' }))
    requestAnimationFrame(() =>
      document.getElementById('all-matters')?.scrollIntoView({ block: 'start' })
    )
  }

  return (
    <div>
      <div className="cp-grid">
        {visible.map((lead) => {
          const total = lead.matters.length
          const notSubmitted = bucketMatters(lead.matters, NOT_SUBMITTED).length
          const share = firmTotal ? Math.round((total / firmTotal) * 100) : 0
          return (
            <div
              className={`cp-card${selected?.lead === lead.name ? ' selected' : ''}`}
              key={lead.name}
            >
              <div className="cp-head">
                <div className="cp-avatar" aria-hidden>
                  {initials(lead.name)}
                </div>
                <div className="cp-ident">
                  <div className="cp-name">{lead.name}</div>
                  <div className="cp-role">{isAssistants ? 'Assistant' : 'Lead consultant'}</div>
                  {viewBase && lead.name !== 'Unassigned' && (
                    <Link
                      className="cp-view-link"
                      href={`${viewBase}/${encodeURIComponent(lead.name)}`}
                    >
                      See their page &rsaquo;
                    </Link>
                  )}
                </div>
                <div className="cp-totals">
                  <button
                    className={`cp-total${selected?.lead === lead.name && selected.bucket === ACTIVE ? ' active' : ''}`}
                    disabled={total === 0}
                    onClick={() => toggle(lead.name, ACTIVE)}
                    aria-pressed={selected?.lead === lead.name && selected.bucket === ACTIVE}
                    aria-label={`${lead.name}, all ${total} active matters`}
                    title="See all of their active matters"
                  >
                    <span className="cp-total-num">{total}</span>
                    <span className="cp-role">active</span>
                  </button>
                  {/* A small caseload can hide a big pile of work not yet submitted. */}
                  <button
                    className={`cp-total alt${selected?.lead === lead.name && selected.bucket === NOT_SUBMITTED ? ' active' : ''}`}
                    disabled={notSubmitted === 0}
                    onClick={() => toggle(lead.name, NOT_SUBMITTED)}
                    aria-pressed={selected?.lead === lead.name && selected.bucket === NOT_SUBMITTED}
                    aria-label={`${lead.name}, ${notSubmitted} matters not yet submitted`}
                    title="Matters still in prep, not yet submitted"
                  >
                    <span className="cp-total-num">{notSubmitted}</span>
                    <span className="cp-role">not submitted</span>
                  </button>
                </div>
              </div>

              <div className="cp-share">
                <div className="cp-share-track">
                  <div className="cp-share-fill" style={{ width: `${share}%` }} />
                </div>
                <span className="cp-share-label">{share}% of firm</span>
              </div>

              <div className="cp-chart">
                {COLUMNS.map((col) => {
                  const count = bucketMatters(lead.matters, col.key).length
                  const isActive = selected?.lead === lead.name && selected.bucket === col.key
                  const pctOfLead = total ? Math.round((count / total) * 100) : 0
                  return (
                    <button
                      key={col.key}
                      className={`cp-col${isActive ? ' active' : ''}`}
                      disabled={count === 0}
                      onClick={() => toggle(lead.name, col.key)}
                      aria-pressed={isActive}
                      aria-label={`${lead.name}, ${col.label}: ${count} matters`}
                    >
                      <span className="cp-plot">
                        <span className={`cp-count${count === 0 ? ' zero' : ''}`}>{count}</span>
                        <span
                          className="cp-bar"
                          style={{
                            height: count ? Math.max(3, (count / maxCount) * MAX_BAR_PX) : 0,
                          }}
                        />
                        {count > 0 && (
                          <span className="cp-tip" role="tooltip">
                            <strong>{col.label}</strong>
                            <span>
                              {count} matter{count === 1 ? '' : 's'} &middot; {pctOfLead}% of
                              caseload
                            </span>
                          </span>
                        )}
                      </span>
                      <span className="cp-col-label">{col.short}</span>
                    </button>
                  )
                })}
              </div>

              <div className="cp-flags">
                {(() => {
                  // Only consultants who have one see this line.
                  const adr = bucketMatters(lead.matters, 'adr')
                  if (adr.length === 0) return null
                  const isActive = selected?.lead === lead.name && selected.bucket === 'adr'
                  const soonest = adr
                    .flatMap((m) => (m.ircc_deadline ? [daysUntil(m.ircc_deadline)] : []))
                    .sort((a, b) => a - b)[0]
                  return (
                    <button
                      className={`cp-flag adr${isActive ? ' active' : ''}`}
                      onClick={() => toggle(lead.name, 'adr')}
                      aria-pressed={isActive}
                    >
                      <span className="cp-flag-dot" aria-hidden />
                      <span className="cp-flag-label">
                        {ADR_STAGE}
                        {soonest !== undefined && (
                          <span className={`cp-flag-due ${deadlineChipClass(soonest)}`}>
                            next due {relativeLabel(soonest)}
                          </span>
                        )}
                      </span>
                      <span className="cp-flag-num">{adr.length}</span>
                    </button>
                  )
                })()}
                {FLAGS.map((flag) => {
                  const count = bucketMatters(lead.matters, flag.key).length
                  const isActive = selected?.lead === lead.name && selected.bucket === flag.key
                  return (
                    <button
                      key={flag.key}
                      className={`cp-flag ${flag.className}${isActive ? ' active' : ''}`}
                      disabled={count === 0}
                      onClick={() => toggle(lead.name, flag.key)}
                      aria-pressed={isActive}
                    >
                      <span className="cp-flag-dot" aria-hidden />
                      <span className="cp-flag-label">{bucketLabel(flag.key)}</span>
                      <span className="cp-flag-num">{count}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {hidden.length > 0 && (
        <div className="cp-others">
          <span>
            {showAll ? (
              <>Showing all {leads.length} leads</>
            ) : (
              <>
                <strong>{hiddenTotal} active</strong> with {hidden.length} other lead
                {hidden.length === 1 ? '' : 's'} ({hidden.map((l) => l.name).join(', ')}) &mdash;
                included in the firm total
              </>
            )}
          </span>
          <button className="cp-btn" onClick={() => setShowAll((v) => !v)}>
            {showAll ? `Show top ${cardsShown} only` : 'Show all'}
          </button>
        </div>
      )}

      {selected && (
        <div className="cp-detail">
          <div className="cp-detail-head">
            <div>
              <div className="cp-eyebrow">{selected.lead}</div>
              <h3 className="cp-detail-title">{bucketLabel(selected.bucket)}</h3>
              <div className="cp-role">
                {detail.length} case{detail.length === 1 ? '' : 's'} &middot; {detailApplicants}{' '}
                applicant{detailApplicants === 1 ? '' : 's'} &middot;{' '}
                {isAdr || isNotSubmitted
                  ? 'soonest deadline first, then oldest'
                  : isSubmission
                    ? 'most overdue first'
                    : 'oldest first'}
              </div>
            </div>
            <div className="cp-detail-actions">
              {fullList && (
                <button className="cp-btn" onClick={openInFullList} disabled={detail.length === 0}>
                  Open in full list
                </button>
              )}
              <button className="cp-btn" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
          </div>

          {(stageOptions.length > 1 || typeOptions.length > 1) && (
            <div className="cp-filters">
              <select
                className="control-select"
                value={stageFilter}
                onChange={(e) => {
                  setStageFilter(e.target.value)
                  setPage(1)
                }}
                aria-label="Filter by matter stage"
              >
                <option value="">All matter stages</option>
                {stageOptions.map((stage) => (
                  <option key={stage} value={stage}>
                    {stage === NO_STAGE ? 'No stage set' : stage}
                  </option>
                ))}
              </select>
              <select
                className="control-select"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value)
                  setPage(1)
                }}
                aria-label="Filter by matter type"
              >
                <option value="">All matter types</option>
                {typeOptions.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              {(stageFilter || typeFilter) && (
                <button
                  className="cp-btn"
                  onClick={() => {
                    setStageFilter('')
                    setTypeFilter('')
                    setPage(1)
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}

          {detail.length === 0 ? (
            <div className="att-empty">
              {stageFilter || typeFilter ? 'No matters match these filters.' : 'No matters here right now.'}
            </div>
          ) : (
            <div className="cp-detail-list">
              {pageRows.map((m) => {
                const days = daysOpen(m.open_date)
                // The other person on the file: the assistant on a consultant's
                // card, the consultant on an assistant's.
                const other = isAssistants ? m.responsible_attorney : m.responsible_staff
                const withStaff =
                  other && other !== m[by] ? firstName(other) : null
                return (
                  <div className="cp-row" key={m.id}>
                    <div className="cp-row-main">
                      <div className="cp-row-name">
                        <span className="cp-row-name-text">{m.client_name ?? '—'}</span>
                        {m.display_number && (
                          <span className="cp-row-num">&middot; {m.display_number}</span>
                        )}
                      </div>
                      <div className="cp-row-meta">
                        {(isOther || isActiveList) && (
                          <>{m.matter_stage ?? 'No stage set'} &middot; </>
                        )}
                        {m.practice_area ?? '—'}
                        {withStaff && <> &middot; w/ {withStaff}</>}
                        {m.applicant_count != null && m.applicant_count > 1 && (
                          <> &middot; {m.applicant_count} applicants</>
                        )}
                      </div>
                    </div>
                    {isAdr ? (
                      m.ircc_deadline ? (
                        <span
                          className={`cp-age ${deadlineChipClass(daysUntil(m.ircc_deadline))}`}
                          title={`IRCC deadline ${formatDate(m.ircc_deadline)}`}
                        >
                          {relativeLabel(daysUntil(m.ircc_deadline))}
                        </span>
                      ) : (
                        <span className="cp-age muted" title="No IRCC Deadline set in Clio">
                          no deadline
                        </span>
                      )
                    ) : isSubmission ? (
                      <SubmissionPill m={m} />
                    ) : isNotSubmitted ? (
                      <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        {m.ircc_deadline && (
                          <span
                            className={`cp-age ${deadlineChipClass(daysUntil(m.ircc_deadline))}`}
                            title={`IRCC deadline ${formatDate(m.ircc_deadline)}`}
                          >
                            due {relativeLabel(daysUntil(m.ircc_deadline))}
                          </span>
                        )}
                        {days != null && (
                          <span className={`cp-age ${ageClass(days)}`} title={`${days} days open`}>
                            {days}d
                          </span>
                        )}
                      </span>
                    ) : (
                      days != null && (
                        <span className={`cp-age ${ageClass(days)}`} title={`${days} days open`}>
                          {days}d
                        </span>
                      )
                    )}
                  </div>
                )
              })}
              {/* Pad a short last page to a full 10 slots so the pager doesn't jump. */}
              {totalPages > 1 &&
                Array.from({ length: DETAIL_PAGE_SIZE - pageRows.length }, (_, i) => (
                  <div className="cp-row filler" key={`filler-${i}`} aria-hidden>
                    <div className="cp-row-main">
                      <div className="cp-row-name">&nbsp;</div>
                      <div className="cp-row-meta">&nbsp;</div>
                    </div>
                  </div>
                ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="cp-pager">
              <span>
                {(safePage - 1) * DETAIL_PAGE_SIZE + 1}&ndash;
                {Math.min(safePage * DETAIL_PAGE_SIZE, detail.length)} of {detail.length}
              </span>
              <div className="cp-pager-controls">
                <button
                  className="cp-btn"
                  onClick={() => setPage(safePage - 1)}
                  disabled={safePage <= 1}
                  aria-label="Previous page"
                >
                  &lsaquo; Prev
                </button>
                <span className="cp-pager-page">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  className="cp-btn"
                  onClick={() => setPage(safePage + 1)}
                  disabled={safePage >= totalPages}
                  aria-label="Next page"
                >
                  Next &rsaquo;
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
