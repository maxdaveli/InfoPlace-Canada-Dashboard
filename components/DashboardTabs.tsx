import Link from 'next/link'
import { SEGMENT_META, type Segment } from '@/lib/dashboard/segments'

const ORDER: Segment[] = ['immigration', 'school']

export function DashboardTabs({ active }: { active: Segment }) {
  return (
    <nav className="tabs" aria-label="Dashboards">
      {ORDER.map((segment) => (
        <Link
          key={segment}
          href={SEGMENT_META[segment].href}
          className={segment === active ? 'tab active' : 'tab'}
          aria-current={segment === active ? 'page' : undefined}
        >
          {SEGMENT_META[segment].tab}
        </Link>
      ))}
    </nav>
  )
}
