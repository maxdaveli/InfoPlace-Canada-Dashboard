import { withRetry } from './retry'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Clio allows about 50 requests per 60 seconds per access token, shared by
// everything using that token (a sync click, a limitations refresh, a second
// browser tab). Every response carries X-RateLimit-Remaining and
// X-RateLimit-Reset (unix seconds), and a rejected one is a 429 with
// Retry-After. This helper paces itself by those instead of guessing:
//  - when the window is nearly used up, it waits for the window to reset
//    before the next request;
//  - if it gets rejected anyway, it waits as long as Clio says and retries
//    the same request, instead of failing the whole job.
const HEADROOM = 6 // requests to leave unused, so a manual Sync still fits
const MAX_RATE_LIMIT_WAITS = 6
const MAX_WAIT_MS = 70_000
// A request that hangs (dropped connection) would otherwise stall the whole
// job forever. Timing out lets withRetry try again, then fail with a message.
const REQUEST_TIMEOUT_MS = 30_000

export async function clioFetch(url: string, accessToken: string): Promise<Response> {
  for (let waits = 0; ; waits++) {
    const res = await withRetry(() =>
      fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    )

    if (res.status === 429) {
      await res.body?.cancel()
      if (waits >= MAX_RATE_LIMIT_WAITS) {
        throw new Error('Clio kept rejecting requests as over the rate limit')
      }
      const retryAfter = Number(res.headers.get('Retry-After'))
      const seconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 30
      await sleep(Math.min((seconds + 1) * 1000, MAX_WAIT_MS))
      continue
    }

    const remaining = res.headers.get('X-RateLimit-Remaining')
    const reset = Number(res.headers.get('X-RateLimit-Reset'))
    if (remaining !== null && Number(remaining) <= HEADROOM && reset > 0) {
      const waitMs = reset * 1000 - Date.now() + 500
      if (waitMs > 0) await sleep(Math.min(waitMs, MAX_WAIT_MS))
    }
    return res
  }
}
