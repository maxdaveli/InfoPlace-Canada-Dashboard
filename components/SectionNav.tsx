import { PanelControls } from '@/components/PanelControls'

// Same order as the page, top to bottom.
export const DASHBOARD_SECTIONS = [
  { id: 'consultants', label: 'Consultants' },
  { id: 'not-yet-submitted', label: 'Not yet submitted' },
  { id: 'flagged', label: 'Flagged' },
  { id: 'by-case-type', label: 'By case type' },
  { id: 'caseload', label: 'Caseload' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'past-expected', label: 'Past expected time' },
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'all-matters', label: 'All matters' },
]

export function SectionNav() {
  return (
    <nav className="jump-nav" aria-label="Jump to section">
      {DASHBOARD_SECTIONS.map((s) => (
        <a key={s.id} href={`#${s.id}`}>
          {s.label}
        </a>
      ))}
      <PanelControls />
    </nav>
  )
}
