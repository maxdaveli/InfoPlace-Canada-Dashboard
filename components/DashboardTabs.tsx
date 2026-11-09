import Link from 'next/link'
import { SEGMENT_META, type Segment } from '@/lib/dashboard/segments'

const ORDER: Segment[] = ['immigration', 'school']

// The tabs link to each team's dashboard unless a page says where they go
// (the finance report keeps its own address and switches by team).
export function DashboardTabs({
  active,
  hrefFor = (segment) => SEGMENT_META[segment].href,
}: {
  active: Segment
  hrefFor?: (segment: Segment) => string
}) {
  return (
    <nav className="tabs" aria-label="Dashboards">
      {ORDER.map((segment) => (
        <Link
          key={segment}
          href={hrefFor(segment)}
          className={segment === active ? 'tab active' : 'tab'}
          aria-current={segment === active ? 'page' : undefined}
        >
          {SEGMENT_META[segment].tab}
        </Link>
      ))}
    </nav>
  )
}
