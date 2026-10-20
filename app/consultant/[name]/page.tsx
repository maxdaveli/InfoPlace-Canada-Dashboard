import { DashboardView } from '@/components/DashboardView'

// Admin and staff can open any consultant's page to see what they see.
// DashboardView sends a consultant who opens someone else's name back to
// their own page, so this address can't be used to look at other people's cases.
export default async function ConsultantPreviewPage({
  params,
}: {
  params: Promise<{ name: string }>
}) {
  const { name } = await params
  let lead = name
  try {
    lead = decodeURIComponent(name)
  } catch {
    // Malformed encoding: use it as given; it simply won't match anyone.
  }
  return <DashboardView lead={lead} />
}
