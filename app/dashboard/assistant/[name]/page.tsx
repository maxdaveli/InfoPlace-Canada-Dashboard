import { notFound } from 'next/navigation'
import { DashboardView } from '@/components/DashboardView'
import { isAssistant } from '@/lib/dashboard/assistants'

// An assistant's page: the consultant view, over the matters where they are the
// Responsible Staff. Admin can open any of them; DashboardView sends a staff
// member who opens someone else's name back to their own page.
export default async function AssistantPreviewPage({
  params,
}: {
  params: Promise<{ name: string }>
}) {
  const { name } = await params
  let lead = name
  try {
    lead = decodeURIComponent(name)
  } catch {
    // Malformed encoding: use it as given; it won't be on the assistants list.
  }
  if (!isAssistant(lead)) notFound()
  return <DashboardView lead={lead} />
}
