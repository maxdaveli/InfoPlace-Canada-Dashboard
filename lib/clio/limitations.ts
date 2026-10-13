import { clioFetch } from './request'

const LIMITATIONS_TASK_NAME = 'Limitations Date'

// The statute-of-limitations deadline isn't a matter field in Clio — this
// firm tracks it as a Task named "Limitations Date" with a due date, one
// per matter (confirmed empirically; Clio's own is_statute_of_limitations
// field isn't exposed via this API, and no matters.json field name for it
// exists either — it genuinely can't come back with the main matter sync).
//
// Querying per-matter (one tasks.json request per matter, filtered by
// matter_id) doesn't scale: Clio's matter_id filter only accepts a single
// id (comma/bracket/matter_ids= multi-value syntax were all tried and
// silently ignored — the "name" and "matter_status" filters are silently
// ignored too, confirmed by comparing pagination cursors). So there's no
// server-side way to scope this to just active matters' tasks either —
// this pages through the WHOLE account task list once and filters
// client-side, which is why this runs as its own slower, separate step
// instead of blocking every "Sync from Clio" click.
//
// order=id(asc) is required to opt into cursor pagination — without it,
// Clio silently uses offset pagination instead, capped at 50 pages /
// 10,000 records, and throws an ArgumentError past that (hit this
// empirically partway through this account's ~24.5k tasks).
//
// Rate limiting is handled by clioFetch, which paces itself by Clio's
// X-RateLimit headers and waits out any rejection instead of failing.
export async function getLimitationsDateMap(
  accessToken: string,
  activeMatterIds: Set<number>
): Promise<Map<number, string>> {
  const map = new Map<number, string>()
  let taskUrl: string | null =
    'https://app.clio.com/api/v4/tasks.json?limit=200&order=id(asc)&fields=name,due_at,matter{id}'

  while (taskUrl) {
    const res = await clioFetch(taskUrl, accessToken)
    if (!res.ok) throw new Error(`Failed to fetch tasks: ${await res.text()}`)
    const json = await res.json()
    for (const t of json.data ?? []) {
      if (t.name === LIMITATIONS_TASK_NAME && t.due_at && activeMatterIds.has(t.matter?.id)) {
        map.set(t.matter.id, t.due_at)
      }
    }
    taskUrl = json.meta?.paging?.next ?? null
  }

  return map
}
