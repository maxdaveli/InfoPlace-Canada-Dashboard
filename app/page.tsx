import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { toolsFor } from '@/lib/tools/registry'

// The home page after signing in: one tile per tool this person may open.
export default async function HomePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')

  const tools = toolsFor(user.role, user.teamPipelines ? ['teamPipelines'] : [])

  return (
    <main className="dash">
      <div className="top">
        <div>
          <h1>Tools</h1>
          <div className="sub">Choose a tool to open</div>
        </div>
      </div>

      <div className="tool-grid">
        {tools.map((tool) => (
          <Link key={tool.id} href={tool.href(user.role)} className="tool-tile">
            <h2>{tool.title}</h2>
            <p>{tool.description}</p>
            <span className="tool-open">Open &rarr;</span>
          </Link>
        ))}
      </div>
    </main>
  )
}
