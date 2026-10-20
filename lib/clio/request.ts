import { withRetry } from './retry'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Clio allows about 50 requests per 60 seconds per access token, shared by
// everything using that token (a sync click, a limitations refresh, a second
// browser tab). Every response carries X-RateLimit-Remaining and
// X-RateLimit-Reset (unix seconds), and a rejected one is a 429 with
// Retry-After. This helper paces itself by those instead of guessing:
//  - when the window is nearly used up, the NEXT request waits for the window
//    to reset;
//  - if it gets rejected anyway, it waits as long as Clio says and retries
//    the same request, instead of failing the whole job.
const HEADROOM = 6 // requests to leave unused, so a manual Sync still fits
const MAX_RATE_LIMIT_WAITS = 6
const MAX_WAIT_MS = 70_000
// A request that hangs (dropped connection) would otherwise stall the whole
// job forever. Timing out lets withRetry try again, then fail with a message.
const REQUEST_TIMEOUT_MS = 30_000

// When the current rate-limit window ends, if it is nearly used up. Shared by
// every caller in this server process, so a Sync started during a long scan
// waits its turn too.
let pauseUntil = 0

export async function clioFetch(url: string, accessToken: string): Promise<Response> {
  for (let waits = 0; ; waits++) {
    // Pause BEFORE the request, never between getting a response and handing
    // it back: the request's timeout also covers reading the response body,
    // so a pause longer than the timeout would cancel a response that had
    // already arrived.
    const pause = pauseUntil - Date.now()
    if (pause > 0) await sleep(Math.min(pause, MAX_WAIT_MS))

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
      pauseUntil = Math.max(pauseUntil, Date.now() + (seconds + 1) * 1000)
      continue
    }

    const remaining = res.headers.get('X-RateLimit-Remaining')
    const reset = Number(res.headers.get('X-RateLimit-Reset'))
    if (remaining !== null && Number(remaining) <= HEADROOM && reset > 0) {
      pauseUntil = Math.max(pauseUntil, reset * 1000 + 500)
    }
    return res
  }
}
