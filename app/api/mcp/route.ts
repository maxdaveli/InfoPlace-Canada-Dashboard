import { timingSafeEqual } from 'node:crypto'
import { createMcpHandler, withMcpAuth } from 'mcp-handler'
import type { AuthInfo } from '@modelcontextprotocol/server'
import { z } from 'zod'
import * as data from '@/lib/mcp/queries'

// An MCP server hosted as one route of the dashboard, so Claude can ask
// questions about the live case load. It is read-only: every tool only
// SELECTs. Access is a secret bearer token (MCP_ACCESS_TOKEN) instead of the
// browser login, which is why proxy.ts lets /api/mcp through.

const segment = z
  .enum(['immigration', 'school', 'all'])
  .default('immigration')
  .describe(
    'Which team to look at: "immigration" (default), "school" for the School Admission team, or "all".'
  )

function reply(payload: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }] }
}

// Tool failures come back as a readable message instead of a crash.
async function run(fn: () => Promise<unknown>) {
  try {
    return reply(await fn())
  } catch (err) {
    return {
      content: [{ type: 'text' as const, text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
      isError: true,
    }
  }
}

const handler = createMcpHandler(
  (server) => {
    server.registerTool(
      'get_dashboard_summary',
      {
        title: 'Dashboard summary',
        description:
          'Headline numbers for the case load: active matters, matters per stage, how many are on hold / in reconsideration / not yet submitted after 30+ days, and how many submitted matters are past their expected IRCC decision time.',
        inputSchema: z.object({ segment }),
      },
      ({ segment }) => run(() => data.summary(segment))
    )

    server.registerTool(
      'find_matters',
      {
        title: 'Find matters',
        description:
          'Look up matters by client name or matter number (partial text is fine, e.g. "Ricaurte" or "03419"). Includes closed matters. A client can have several matters, so check the matter numbers.',
        inputSchema: z.object({
          query: z.string().min(2).describe('Part of a client name or a matter number.'),
          segment,
        }),
      },
      ({ query, segment }) => run(() => data.findMatters(query, segment))
    )

    server.registerTool(
      'list_not_yet_submitted',
      {
        title: 'Not yet submitted',
        description:
          'Matters still in preparation (Onboarding through Document Finalization) that have been open at least a given number of days, oldest first. Includes the statute-of-limitations date when one is recorded.',
        inputSchema: z.object({
          min_days_open: z
            .number()
            .int()
            .min(0)
            .default(30)
            .describe('Only matters open at least this many days. Default 30.'),
          segment,
        }),
      },
      ({ min_days_open, segment }) => run(() => data.notYetSubmitted(min_days_open, segment))
    )

    server.registerTool(
      'list_overdue_submissions',
      {
        title: 'Past expected decision time',
        description:
          'Submitted matters waiting on IRCC for longer than the expected processing time for their case type, most overdue first. Also reports how many waiting matters cannot be checked (no Submission Date, or no expected time for that case type).',
        inputSchema: z.object({ segment }),
      },
      ({ segment }) => run(() => data.overdueSubmissions(segment))
    )

    server.registerTool(
      'consultant_workload',
      {
        title: 'Consultant workload',
        description:
          'Per lead consultant: active matters, how many sit in each prep stage, submitted-or-later, other/no stage, on hold, reconsideration, and not-yet-submitted over 30 days.',
        inputSchema: z.object({ segment }),
      },
      ({ segment }) => run(() => data.consultantWorkload(segment))
    )

    server.registerTool(
      'monthly_submissions',
      {
        title: 'Monthly submissions',
        description:
          'Matters and applications submitted in a given month (by Submission Date), per attorney, plus the list of matters. Matters closed since still count. History only covers matters in the system that have a Submission Date, so older months can be low.',
        inputSchema: z.object({
          month: z
            .string()
            .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
            .describe('Month as YYYY-MM, e.g. "2026-09".'),
          segment,
        }),
      },
      ({ month, segment }) => run(() => data.monthlySubmissions(month, segment))
    )
  },
  { serverInfo: { name: 'infoplace-dashboard', version: '0.1.0' } }
)

// Fails closed: with no token configured (or a weak one) nobody gets in.
function verifyToken(_req: Request, bearerToken?: string): AuthInfo | undefined {
  const expected = process.env.MCP_ACCESS_TOKEN
  if (!expected || expected.length < 24 || !bearerToken) return undefined

  const given = Buffer.from(bearerToken)
  const wanted = Buffer.from(expected)
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return undefined

  return { token: bearerToken, clientId: 'infoplace-claude', scopes: ['read'] }
}

const authed = withMcpAuth(handler, verifyToken, { required: true })

export { authed as GET, authed as POST }
