import { NextResponse } from 'next/server'
import { requirePermission } from '@/lib/auth/session'

export async function GET() {
  const denied = await requirePermission('manageClio')
  if (denied) return denied

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.CLIO_CLIENT_ID!,
    redirect_uri: process.env.CLIO_REDIRECT_URI!,
  })

  return NextResponse.redirect(
    `https://app.clio.com/oauth/authorize?${params.toString()}`
  )
}