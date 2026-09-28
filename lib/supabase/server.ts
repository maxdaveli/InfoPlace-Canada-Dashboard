import { createClient } from '@supabase/supabase-js'

// Used for reading data (Server Components, the dashboard page).
// Anon key only — respects the read-only RLS policy, can't write.
export function createReadClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}