// Retries a flaky network call with a short backoff. Both Clio's API and
// Supabase's client can fail with a generic "fetch failed" on a transient
// network blip — this absorbs that instead of losing an otherwise-successful
// run partway through.
export async function withRetry<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
  let lastErr: unknown
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastErr = err
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt))
      }
    }
  }
  throw lastErr
}
