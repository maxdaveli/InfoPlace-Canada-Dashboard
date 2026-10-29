// Creates (or updates) the staff sign-in accounts. Safe to run again: an
// account that already exists keeps its password unless --reset-password is
// given, and just has its role and Clio name set.
//
// The password comes from the environment so it never lands in the repo:
//   $env:STAFF_PASSWORD = '...'
//   node --env-file=.env.local scripts/create-staff-accounts.mjs
//
// `clio_name` must match the person's name in Clio exactly: it decides which
// matters they see, and whether they get a consultant or an assistant view
// (see lib/dashboard/assistants.ts).
import { createClient } from '@supabase/supabase-js'

const ACCOUNTS = [
  { email: 'anietiee@infoplacecanada.ca', clio_name: 'Anietie Etuk' },
  { email: 'sifona@infoplacecanada.ca', clio_name: 'Sifonobong A.' },
  { email: 'lisbetha@infoplacecanada.ca', clio_name: 'Lisbeth Amezquita' },
  { email: 'winifreda@infoplacecanada.ca', clio_name: 'Winifred Akang' },
  { email: 'haileyn@infoplacecanada.ca', clio_name: 'Hailey Nguyen' },
  { email: 'ashaa@infoplacecanada.ca', clio_name: 'Asha Ali' },
  { email: 'ime-obonge@infoplacecanada.ca', clio_name: 'Ime-obong E.' },
  { email: 'gloryb@infoplacecanada.ca', clio_name: 'Glory Bassey' },
]

const password = process.env.STAFF_PASSWORD
const resetPassword = process.argv.includes('--reset-password')
if (!password || password.length < 8) {
  console.error('Set STAFF_PASSWORD (at least 8 characters) first.')
  process.exit(1)
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const { data: existing, error: listError } = await supabase.auth.admin.listUsers({ perPage: 200 })
if (listError) {
  console.error('Could not list accounts:', listError.message)
  process.exit(1)
}
const byEmail = new Map(existing.users.map((u) => [u.email?.toLowerCase(), u]))

for (const { email, clio_name } of ACCOUNTS) {
  const found = byEmail.get(email)
  const app_metadata = { role: 'staff', clio_name }
  const { error } = found
    ? await supabase.auth.admin.updateUserById(found.id, {
        app_metadata,
        ...(resetPassword ? { password } : {}),
      })
    : await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata,
      })
  console.log(`${error ? 'FAILED ' : found ? 'updated' : 'created'}  ${email}  ${clio_name}${error ? '  ' + error.message : ''}`)
}
