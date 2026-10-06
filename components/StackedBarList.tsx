type Segment = { stage: string; count: number; color: string }
type Item = { label: string; total: number; segments: Segment[] }

type LegendEntry = { stage: string; color: string }

export function StackedBarList({ items, legend }: { items: Item[]; legend: LegendEntry[] }) {
  return (
    <div>
      {items.map((item) => (
        <div className="bar-item" key={item.label}>
          <div className="bar-head">
            <span className="name">{item.label}</span>
            <span className="count">{item.total}</span>
          </div>
          <div className="bar-track stacked">
            {item.segments.map((s) => (
              <div
                key={s.stage}
                className="bar-fill has-tooltip"
                aria-label={`${s.stage}: ${s.count}`}
                style={{
                  width: `${((s.count / item.total) * 100).toFixed(1)}%`,
                  background: s.color,
                }}
              >
                <span className="segment-tooltip">
                  {s.stage} &middot; {s.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="stacked-legend">
        {legend.map((s) => (
          <span className="legend-item" key={s.stage}>
            <span className="legend-swatch" style={{ background: s.color }} />
            {s.stage}
          </span>
        ))}
      </div>
    </div>
  )
}
