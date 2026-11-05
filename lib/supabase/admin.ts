import { createClient } from '@supabase/supabase-js'

// Server-side only, never imported into anything that ships to the browser.
// Service role key bypasses RLS: the Clio sync uses it to write matters even
// though the anon key can't, and the finance report uses it to read a fixed
// set of columns after checking the person's role.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}