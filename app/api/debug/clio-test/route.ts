import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET() {
  const supabase = createAdminClient()

  const { data } = await supabase
    .from('matters')
    .select('client_name, limitations_date')
    .not('limitations_date', 'is', null)
    .order('limitations_date')

  const withDays = (data ?? []).map((m) => ({
    ...m,
    daysUntil: Math.ceil(
      (new Date(m.limitations_date!).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
    ),
  }))

  return NextResponse.json(withDays)
}
