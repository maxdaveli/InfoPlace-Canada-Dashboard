import { NextResponse } from 'next/server'

export async function GET() {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.CLIO_CLIENT_ID!,
    redirect_uri: process.env.CLIO_REDIRECT_URI!,
  })

  return NextResponse.redirect(
    `https://app.clio.com/oauth/authorize?${params.toString()}`
  )
}