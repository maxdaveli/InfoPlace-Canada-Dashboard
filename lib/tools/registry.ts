import { dashboardPathFor, type Role } from '@/lib/auth/permissions'

// Every tool listed on the home page. To add a new tool: build its pages under
// app/tools/<id>, then add one entry here. `roles` is who sees the tile and may
// open it (the tool's own pages must check this too, with canOpenTool).
export type Tool = {
  id: string
  title: string
  description: string
  roles: Role[]
  // A hidden tool has no tile on the home page, but can still be opened by its
  // address. Used while a tool is being built.
  hidden?: boolean
  // An extra, per-person access an admin switches on in the person's account,
  // on top of their role. The tile only shows for people who have it.
  grant?: Grant
  href: (role: Role) => string
}

export type Grant = 'teamPipelines'

export const TOOLS: Tool[] = [
  {
    id: 'dashboard',
    title: 'Case Load Dashboard',
    description:
      'Live matters from Clio: pipelines, needs-attention lists, IRCC deadlines and monthly performance.',
    roles: ['admin', 'staff'],
    href: (role) => dashboardPathFor(role),
  },
  {
    id: 'fee-calculator',
    title: 'Fee Calculator',
    description:
      'Build a client quote from the current pricing sheet, apply discounts, and download it as a PDF.',
    roles: ['admin', 'staff'],
    href: () => '/tools/fee-calculator',
  },
  {
    id: 'my-earnings',
    title: 'My Commissions & Bonuses',
    description: 'Your own conversion commissions and submission bonuses, by quarter, with the cases behind them.',
    // Switched off for now: no role may open it, so staff see no tile and the page
    // sends them home. To turn it on for staff, set this back to ['staff'].
    roles: [],
    href: () => '/tools/my-earnings',
  },
  {
    id: 'staff-earnings',
    title: 'Staff Commissions & Bonuses',
    description: "Pick a staff member to see their conversion commissions and submission bonuses, by quarter.",
    roles: ['admin'],
    href: () => '/tools/staff-earnings',
  },
  {
    id: 'team-pipelines',
    title: 'Team Pipelines',
    description: "Every consultant's pipeline: where their cases sit by stage. No commissions or bonuses.",
    roles: ['staff'],
    grant: 'teamPipelines',
    href: () => '/dashboard/pipelines',
  },
  {
    id: 'monthly-submissions',
    title: 'Monthly Submissions',
    description:
      'Matters and applications submitted each month, by consultant, for payroll and finance. Download as CSV.',
    roles: ['admin', 'finance'],
    href: () => '/tools/monthly-submissions',
  },
  {
    id: 'staff-targets',
    title: 'Staff Targets',
    description:
      'Monthly targets and actuals for everyone — what was aimed at, what landed, and where the gaps are.',
    roles: ['admin', 'staff'],
    href: () => '/tools/staff-targets',
  },
]

export function toolsFor(role: Role, grants: Grant[] = []): Tool[] {
  return TOOLS.filter(
    (t) => !t.hidden && t.roles.includes(role) && (!t.grant || grants.includes(t.grant))
  )
}

export function canOpenTool(role: Role, toolId: string): boolean {
  return TOOLS.some((t) => t.id === toolId && t.roles.includes(role))
}
