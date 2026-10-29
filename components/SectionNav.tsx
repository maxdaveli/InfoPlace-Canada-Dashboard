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

// ADR / PFL only has a section when someone has one, so its link only shows then.
// Assistants only have one on the team dashboard.
export function SectionNav({
  hasAdr = false,
  hasAssistants = false,
}: {
  hasAdr?: boolean
  hasAssistants?: boolean
}) {
  const sections = [
    DASHBOARD_SECTIONS[0],
    ...(hasAssistants ? [{ id: 'assistants', label: 'Assistants' }] : []),
    ...(hasAdr ? [{ id: 'adr', label: 'ADR / PFL' }] : []),
    ...DASHBOARD_SECTIONS.slice(1),
  ]
  return (
    <nav className="jump-nav" aria-label="Jump to section">
      {sections.map((s) => (
        <a key={s.id} href={`#${s.id}`}>
          {s.label}
        </a>
      ))}
      <PanelControls />
    </nav>
  )
}
