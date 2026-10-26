import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { canOpenTool } from '@/lib/tools/registry'

// The calculator itself is a self-contained page (lib/tools/fee-calculator.html)
// shown inside the app's header. The embed route serves it only to signed-in users.
export default async function FeeCalculatorPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')
  if (!canOpenTool(user.role, 'fee-calculator')) redirect('/')

  return (
    <div className="tool-frame-page">
      <iframe
        src="/tools/fee-calculator/embed"
        title="Fee Calculator"
        className="tool-frame"
      />
    </div>
  )
}
