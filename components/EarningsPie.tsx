'use client'

export type PieSlice = { key: string; label: string; value: number; color: string }

const money = (n: number) => `$${n.toLocaleString('en-CA')}`
const SIZE = 180
const R = 82
const C = SIZE / 2

// Point on the circle at `fraction` of a full turn, starting at 12 o'clock.
function point(fraction: number) {
  const a = fraction * 2 * Math.PI - Math.PI / 2
  return [C + R * Math.cos(a), C + R * Math.sin(a)]
}

function wedge(from: number, to: number): string {
  const [x1, y1] = point(from)
  const [x2, y2] = point(to)
  const large = to - from > 0.5 ? 1 : 0
  return `M ${C} ${C} L ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2} Z`
}

// A pie of how a total splits between a few parts. Click a slice (or its entry in
// the key beside it) to choose that part; click it again to clear. The parent owns
// which one is chosen and shows its details.
export function EarningsPie({
  slices,
  selected,
  onSelect,
}: {
  slices: PieSlice[]
  selected: string | null
  onSelect: (key: string | null) => void
}) {
  const total = slices.reduce((t, s) => t + s.value, 0)
  const toggle = (key: string) => onSelect(selected === key ? null : key)

  let start = 0
  const drawn = slices
    .filter((s) => s.value > 0)
    .map((s) => {
      const from = start
      start += s.value / total
      return { ...s, from, to: start }
    })

  return (
    <div
      style={{
        display: 'flex',
        gap: 28,
        alignItems: 'center',
        flexWrap: 'wrap',
        margin: '18px 0 6px',
      }}
    >
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={slices.map((s) => `${s.label} ${money(s.value)}`).join(', ')}
      >
        {total === 0 ? (
          <circle cx={C} cy={C} r={R} fill="var(--neutral-bg)" stroke="var(--border)" />
        ) : (
          drawn.map((s) => {
            const isOn = selected === s.key
            const dim = selected !== null && !isOn
            const common = {
              fill: s.color,
              stroke: 'var(--surface)',
              strokeWidth: 2,
              opacity: dim ? 0.35 : 1,
              style: { cursor: 'pointer', transition: 'opacity 120ms' },
              role: 'button' as const,
              tabIndex: 0,
              'aria-pressed': isOn,
              'aria-label': `${s.label}: ${money(s.value)}. Show details`,
              onClick: () => toggle(s.key),
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  toggle(s.key)
                }
              },
            }
            // One slice that is the whole pie can't be drawn as an arc.
            return s.to - s.from >= 0.9999 ? (
              <circle key={s.key} cx={C} cy={C} r={R} {...common} />
            ) : (
              <path key={s.key} d={wedge(s.from, s.to)} {...common} />
            )
          })
        )}
      </svg>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {slices.map((s) => {
          const isOn = selected === s.key
          const pct = total === 0 ? 0 : Math.round((s.value / total) * 100)
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => toggle(s.key)}
              aria-pressed={isOn}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                textAlign: 'left',
                padding: '8px 12px',
                border: `1px solid ${isOn ? s.color : 'var(--border)'}`,
                borderRadius: 8,
                background: isOn ? 'var(--neutral-bg)' : 'var(--surface-raised)',
                cursor: 'pointer',
                font: 'inherit',
                color: 'var(--ink)',
              }}
            >
              <span
                aria-hidden
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 3,
                  background: s.color,
                  flex: 'none',
                }}
              />
              <span style={{ fontWeight: 600 }}>{s.label}</span>
              <span style={{ marginLeft: 'auto', paddingLeft: 16 }}>
                {money(s.value)}
                {total > 0 && <span style={{ color: 'var(--ink-muted)' }}> · {pct}%</span>}
              </span>
            </button>
          )
        })}
        <div className="count-note" style={{ margin: 0 }}>
          {total === 0
            ? 'Nothing earned in this period.'
            : selected
              ? 'Click it again to close the details.'
              : 'Click a slice to see the details.'}
        </div>
      </div>
    </div>
  )
}
