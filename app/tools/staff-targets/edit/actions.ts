'use server'

import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isKnownMonth } from '@/lib/targets/definitions'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

// Saves one month of targets and manual actuals from the edit form. Field
// names are `t|<person>|<measure>` for a target and `a|<person>|<measure>`
// for a manual actual. An empty field clears the stored row. Admin only:
// the page checks too, and this action checks again before writing.

export async function saveTargets(formData: FormData) {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=no-access')
  if (user.role !== 'admin') redirect('/')

  const month = String(formData.get('month') ?? '')
  if (!isKnownMonth(month)) redirect('/tools/staff-targets')
  const monthDate = `${month}-01`

  const admin = createAdminClient()

  for (const [field, raw] of formData.entries()) {
    const parts = field.split('|')
    if (parts.length !== 3) continue
    const [kind, person, measure] = parts
    if (kind !== 't' && kind !== 'a') continue

    const table = kind === 't' ? 'staff_targets' : 'staff_manual_actuals'
    const column = kind === 't' ? 'target' : 'value'
    const text = String(raw).trim()

    if (text === '') {
      const { error } = await admin
        .from(table)
        .delete()
        .eq('person', person)
        .eq('measure', measure)
        .eq('month', monthDate)
      if (error) throw error
      continue
    }

    const value = Number(text)
    if (!Number.isFinite(value)) continue

    const { error } = await admin.from(table).upsert(
      {
        person,
        measure,
        month: monthDate,
        [column]: value,
        updated_by: user.email,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'person,measure,month' },
    )
    if (error) throw error
  }

  revalidatePath('/tools/staff-targets')
  redirect(`/tools/staff-targets/edit?month=${month}&saved=1`)
}
