import { redirect } from 'next/navigation'
import { DashboardView } from '@/components/DashboardView'
import { getCurrentUser } from '@/lib/auth/session'

// A staff member's own page: the dashboard narrowed to the cases where they
// are the responsible attorney in Clio. The name comes from their account,
// never from the address, so nobody can point it at someone else's cases.
export default async function MyCaseloadPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')

  // Admins don't have a caseload of their own.
  if (user.role !== 'staff' || !user.clioName) redirect('/dashboard')

  return <DashboardView lead={user.clioName} />
}
