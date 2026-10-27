import { daysUntil, deadlineChipClass, formatDate, relativeLabel } from '@/lib/dashboard/deadlines'
import { ADR_STAGE } from '@/lib/dashboard/stages'

type Matter = {
  id: number
  display_number: string | null
  client_name: string | null
  matter_stage: string | null
  practice_area: string | null
  responsible_attorney: string | null
  ircc_deadline: string | null
}

// Every matter where IRCC has asked for a document or response (an ADR or a
// PFL), soonest deadline first. These have already been submitted, so they
// don't appear in "Not Yet Submitted".
export function AdrPanel({ matters }: { matters: Matter[] }) {
  const adr = matters
    .filter((m) => m.matter_stage === ADR_STAGE)
    .sort((a, b) => {
      const soon = (m: Matter) => (m.ircc_deadline ? daysUntil(m.ircc_deadline) : Infinity)
      return soon(a) - soon(b) || (a.client_name ?? '').localeCompare(b.client_name ?? '')
    })

  return (
    <div>
      {adr.map((m) => {
        const days = m.ircc_deadline ? daysUntil(m.ircc_deadline) : null
        return (
          <div className="att-row" key={m.id}>
            <div>
              <div className="who">
                {m.client_name ?? '—'}
                {m.display_number && <span className="compact-meta">&middot; {m.display_number}</span>}
              </div>
              <div className="meta">
                {m.practice_area ?? '—'} &middot; {m.responsible_attorney ?? 'Unassigned'}
              </div>
            </div>
            <div className="right">
              {m.ircc_deadline && days !== null ? (
                <span className={`chip ${deadlineChipClass(days)}`}>
                  Due {formatDate(m.ircc_deadline)} &middot; {relativeLabel(days)}
                </span>
              ) : (
                <span className="chip" title="Fill in IRCC Deadline on the matter in Clio">
                  No deadline set
                </span>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
