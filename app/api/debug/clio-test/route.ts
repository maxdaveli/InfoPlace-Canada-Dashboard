import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET() {
  const supabase = createAdminClient()
  const { data } = await supabase
    .from('matters')
    .select('display_number, client_name, matter_stage, open_date, submission_date')
    .in('display_number', ['03424-Emerenini-26', '03224-Emerenini-26'])
  return NextResponse.json(data)
}
