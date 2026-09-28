import { createClient } from '@supabase/supabase-js'

// Used ONLY by the Clio sync job (server-side, never imported into a page
// or anything that ships to the browser). Service role key bypasses RLS
// so the sync job can write matters even though the anon key can't.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}