import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

// Used for reading data as the signed-in person (Server Components and
// route handlers). It carries their login session, so database rules see
// who is asking — an anonymous request gets nothing back.
export async function createSessionClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Server Components can't write cookies. That's fine: proxy.ts
            // refreshes the session on every request instead.
          }
        },
      },
    }
  )
}
