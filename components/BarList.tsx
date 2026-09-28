type BarItem = {
  label: string
  count: number
  color?: string
}

export function BarList({ items }: { items: BarItem[] }) {
  const max = Math.max(...items.map((i) => i.count), 1)

  if (items.length === 0) {
    return <div className="att-empty">No data.</div>
  }

  return (
    <div>
      {items.map((item) => (
        <div className="bar-item" key={item.label}>
          <div className="bar-head">
            <span className="name">{item.label}</span>
            <span className="count">{item.count}</span>
          </div>
          <div className="bar-track">
            <div
              className="bar-fill"
              style={{
                width: `${((item.count / max) * 100).toFixed(1)}%`,
                background: item.color,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
