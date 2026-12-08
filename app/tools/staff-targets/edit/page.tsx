import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { MONTHS, isKnownMonth } from '@/lib/targets/definitions'
import { buildBlocks } from '@/lib/targets/targets'
import { formatMonth } from '@/lib/dashboard/submissions'
import { saveTargets } from './actions'
import { AppHeader } from '@/components/AppHeader'
import { redirect } from 'next/navigation'

// Admin only: enter and correct one month's targets and manual actuals.
// Auto actuals (applications submitted, applications supported) are counted
// from Clio and shown read-only here.

export default async function StaffTargetsEditPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; saved?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')
  if (user.role !== 'admin') redirect('/')

  const { month: requested, saved } = await searchParams
  const now = new Date()
  const currentMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
  const month =
    requested && isKnownMonth(requested)
      ? requested
      : isKnownMonth(currentMonth)
        ? currentMonth
        : MONTHS[0]

  const admin = createAdminClient()
  const blocks = await buildBlocks(admin, month)

  return (
    <main className="dash">
      <AppHeader user={user} />
      <header className="top">
        <div>
          <p className="eyebrow">Staff targets</p>
          <h1>Edit targets and actuals</h1>
        </div>
        <a href={`/tools/staff-targets?month=${month}`}>Back to Staff Targets</a>
      </header>

      <nav className="person-tabs" aria-label="Month">
        {MONTHS.map((m) => (
          <a
            key={m}
            href={`/tools/staff-targets/edit?month=${m}`}
            aria-current={m === month ? 'page' : undefined}
          >
            {formatMonth(m)}
          </a>
        ))}
      </nav>

      {saved ? <p>Saved for {formatMonth(month)}.</p> : null}

      <form action={saveTargets}>
        <input type="hidden" name="month" value={month} />
        {blocks.map((block) => (
          <section key={`${block.group}-${block.person}`}>
            <h2>
              {block.group} — {block.label}
            </h2>
            <table>
              <thead>
                <tr>
                  <th>Measure</th>
                  <th>Target</th>
                  <th>Actual</th>
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row) => (
                  <tr key={row.measure}>
                    <td>{row.label}</td>
                    <td>
                      {row.shownOnly ? (
                        'Shown only'
                      ) : (
                        <input
                          type="number"
                          step="any"
                          name={`t|${block.person}|${row.measure}`}
                          defaultValue={row.target ?? ''}
                        />
                      )}
                    </td>
                    <td>
                      {row.source === 'manual' ? (
                        <input
                          type="number"
                          step="any"
                          name={`a|${block.person}|${row.measure}`}
                          defaultValue={row.actual ?? ''}
                        />
                      ) : (
                        <>{row.actual ?? '—'} (from Clio)</>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
        <button type="submit">Save {formatMonth(month)}</button>
      </form>

      <p className="muted">
        Clearing a field removes the stored number. Targets for December 2026
        are optional: it is the warm-up month.
      </p>
    </main>
  )
}
