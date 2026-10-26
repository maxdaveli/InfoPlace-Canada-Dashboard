import { dashboardPathFor, type Role } from '@/lib/auth/permissions'

// Every tool listed on the home page. To add a new tool: build its pages under
// app/tools/<id>, then add one entry here. `roles` is who sees the tile and may
// open it (the tool's own pages must check this too, with canOpenTool).
export type Tool = {
  id: string
  title: string
  description: string
  roles: Role[]
  href: (role: Role) => string
}

export const TOOLS: Tool[] = [
  {
    id: 'dashboard',
    title: 'Case Load Dashboard',
    description:
      'Live matters from Clio: pipelines, needs-attention lists, limitation dates and monthly performance.',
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
]

export function toolsFor(role: Role): Tool[] {
  return TOOLS.filter((t) => t.roles.includes(role))
}

export function canOpenTool(role: Role, toolId: string): boolean {
  return TOOLS.some((t) => t.id === toolId && t.roles.includes(role))
}
