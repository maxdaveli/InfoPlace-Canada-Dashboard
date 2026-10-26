import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getCurrentUser } from '@/lib/auth/session'
import { canOpenTool } from '@/lib/tools/registry'

// Serves the calculator page to signed-in people only. It lives outside
// /public on purpose: anything in /public is open to anyone with the address.
export async function GET() {
  const user = await getCurrentUser()
  if (!user || !canOpenTool(user.role, 'fee-calculator')) {
    return new Response('Not allowed', { status: 403 })
  }

  const html = await readFile(path.join(process.cwd(), 'lib', 'tools', 'fee-calculator.html'), 'utf8')
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
    },
  })
}
