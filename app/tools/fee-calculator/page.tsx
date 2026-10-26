import { redirect } from 'next/navigation'
import { FeeCalculator } from '@/components/fee-calculator/FeeCalculator'
import { getCurrentUser } from '@/lib/auth/session'
import { canOpenTool } from '@/lib/tools/registry'

export default async function FeeCalculatorPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')
  if (!canOpenTool(user.role, 'fee-calculator')) redirect('/')

  return (
    <main className="dash fc-page">
      <div className="top">
        <div>
          <h1>Fee Calculator</h1>
          <div className="sub">Consistent quotes, every time</div>
        </div>
        <div className="fc-disclaimer">
          <b>Internal tool.</b> All figures are quotes and shown as <b>starting at</b>; pricing may
          change with circumstances. One discount per client, no stacking. If unsure, confirm with
          management before quoting.
        </div>
      </div>
      <FeeCalculator />
    </main>
  )
}
