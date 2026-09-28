import { ATTENTION_STAGES } from '@/lib/dashboard/stages'

type Matter = {
  id: number
  client_name: string | null
  matter_stage: string | null
  practice_area: string | null
  responsible_attorney: string | null
  open_date: string | null
}

function daysOpen(openDate: string | null): number | null {
  if (!openDate) return null
  return Math.floor((Date.now() - new Date(openDate).getTime()) / (1000 * 60 * 60 * 24))
}

function agingChipClass(days: number): 'critical' | 'serious' | 'warning' {
  if (days >= 270) return 'critical'
  if (days >= 180) return 'serious'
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

export function AttentionPanel({ matters }: { matters: Matter[] }) {
  const aging = matters
    .filter((m) => {
      if (m.matter_stage && ATTENTION_STAGES.includes(m.matter_stage)) return false
      const d = daysOpen(m.open_date)
      return d !== null && d >= 90
    })
    .map((m) => ({ ...m, days: daysOpen(m.open_date)! }))
    .sort((a, b) => b.days - a.days)
    .slice(0, 8)

  const onHold = matters.filter((m) => m.matter_stage === 'ON HOLD')
  const recon = matters.filter((m) => m.matter_stage === 'RECONSIDERATION')

  return (
    <div>
      <Group
        title="Aging in an active stage (90+ days)"
        count={aging.length}
        empty="Nothing aging past 90 days."
      >
        {aging.map((m) => (
          <div className="att-row" key={m.id}>
            <div>
              <div className="who">{m.client_name ?? '—'}</div>
              <div className="meta">
                {m.matter_stage} &middot; {m.responsible_attorney ?? '—'}
              </div>
            </div>
            <div className="right">
              <span className={`chip ${agingChipClass(m.days)}`}>{m.days}d</span>
            </div>
          </div>
        ))}
      </Group>

      <Group title="On hold" count={onHold.length} empty="Nothing on hold.">
        {onHold.map((m) => (
          <div className="att-row" key={m.id}>
            <div>
              <div className="who">{m.client_name ?? '—'}</div>
              <div className="meta">
                {m.practice_area ?? '—'} &middot; {m.responsible_attorney ?? '—'}
              </div>
            </div>
            <div className="right">
              <span className="chip hold">On hold</span>
            </div>
          </div>
        ))}
      </Group>

      <Group title="Reconsideration" count={recon.length} empty="None in reconsideration.">
        {recon.map((m) => (
          <div className="att-row" key={m.id}>
            <div>
              <div className="who">{m.client_name ?? '—'}</div>
              <div className="meta">
                {m.practice_area ?? '—'} &middot; {m.responsible_attorney ?? '—'}
              </div>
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
