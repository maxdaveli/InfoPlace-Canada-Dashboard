type Kpi = {
  label: string
  value: number
  foot: string
  critical?: boolean
}

export function KpiRow({ kpis }: { kpis: Kpi[] }) {
  return (
    <div className="kpis">
      {kpis.map((k) => (
        <div className="kpi" key={k.label}>
          <div className="label">{k.label}</div>
          <div className={`value${k.critical ? ' critical' : ''}`}>{k.value}</div>
          <div className="foot">{k.foot}</div>
        </div>
      ))}
    </div>
  )
}
