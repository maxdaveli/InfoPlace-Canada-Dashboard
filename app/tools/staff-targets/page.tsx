import { getCurrentUser } from '@/lib/auth/session'
import { canOpenTool } from '@/lib/tools/registry'
import { createAdminClient } from '@/lib/supabase/admin'
import { MONTHS, isKnownMonth } from '@/lib/targets/definitions'
import { buildBlocks, blocksForStaff, type BlockView } from '@/lib/targets/targets'
import { formatMonth } from '@/lib/dashboard/submissions'
import { CollapsiblePanel } from '@/components/CollapsiblePanel'
import { AppHeader } from '@/components/AppHeader'
import { redirect } from 'next/navigation'

function formatValue(value: number | null, unit?: string): string {
  if (value === null) return '—'
  const text = Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10)
  return unit === '%' ? `${text}%` : text
}

function BlockTable({ block }: { block: BlockView }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Measure</th>
          <th>Target</th>
          <th>Actual</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {block.rows.map((row) => (
          <tr key={row.measure}>
            <td>{row.label}</td>
            <td>{row.shownOnly ? 'Shown only' : formatValue(row.target, row.unit)}</td>
            <td>{formatValue(row.actual, row.unit)}</td>
            <td>{row.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default async function StaffTargetsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')
  if (!canOpenTool(user.role, 'staff-targets')) redirect('/')

  const { month: requested } = await searchParams
  const now = new Date()
  const currentMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
  const month =
    requested && isKnownMonth(requested)
      ? requested
      : isKnownMonth(currentMonth)
        ? currentMonth
        : MONTHS[0]

  const isAdmin = user.role === 'admin'
  const ownBlocks = isAdmin ? undefined : blocksForStaff(user.clioName)

  const admin = createAdminClient()
  const blocks = await buildBlocks(admin, month, ownBlocks)

  const groups: { name: string; blocks: BlockView[] }[] = []
  for (const block of blocks) {
    const existing = groups.find((g) => g.name === block.group)
    if (existing) existing.blocks.push(block)
    else groups.push({ name: block.group, blocks: [block] })
  }

  return (
    <main className="dash">
      <AppHeader user={user} />
      <header className="top">
        <div>
          <p className="eyebrow">Staff targets</p>
          <h1>Staff Targets</h1>
        </div>
        {isAdmin ? (
          <a href={`/tools/staff-targets/edit?month=${month}`}>Edit targets and actuals</a>
        ) : null}
      </header>

      <nav className="person-tabs" aria-label="Month">
        {MONTHS.map((m) => (
          <a
            key={m}
            href={`/tools/staff-targets?month=${m}`}
            aria-current={m === month ? 'page' : undefined}
          >
            {formatMonth(m)}
          </a>
        ))}
      </nav>

      {!isAdmin && blocks.length === 0 ? (
        <p className="muted">
          No targets block is linked to your account yet. Ask an admin to check
          the name on your sign-in record.
        </p>
      ) : null}

      {groups.map((group) => (
        <CollapsiblePanel
          key={group.name}
          id={`targets-${group.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
          title={group.name}
        >
          {group.blocks.map((block) => (
            <div key={`${block.group}-${block.person}`}>
              {isAdmin ? <h3>{block.label}</h3> : null}
              <BlockTable block={block} />
            </div>
          ))}
        </CollapsiblePanel>
      ))}

      <p className="muted">
        December 2026 is a warm-up month: actuals show, targets are optional.
        Applications submitted and applications supported are counted from
        Clio. Every other actual is entered by an admin from the team&apos;s
        own records.
      </p>
    </main>
  )
}
