export const DASHBOARD_SECTIONS = [
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'consultants', label: 'Consultants' },
  { id: 'not-yet-submitted', label: 'Not yet submitted' },
  { id: 'past-expected', label: 'Past expected time' },
  { id: 'flagged', label: 'Flagged' },
  { id: 'by-attorney', label: 'By attorney' },
  { id: 'by-staff', label: 'By staff' },
  { id: 'by-case-type', label: 'By case type' },
  { id: 'caseload', label: 'Caseload' },
  { id: 'monthly', label: 'Monthly' },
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
    </nav>
  )
}
