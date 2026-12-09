import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const rawState = request.nextUrl.searchParams.get('state')
  const returnTo = rawState && rawState.startsWith('/') && !rawState.startsWith('//') ? rawState : '/sessions'
  const sep = returnTo.includes('?') ? '&' : '?'

  const code = request.nextUrl.searchParams.get('code')
  if (!code) {
    return NextResponse.redirect(new URL(`${returnTo}${sep}google=error`, request.nextUrl.origin))
  }

  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const origin = request.headers.get('origin') || request.nextUrl.origin
  const redirectUri = `${origin}/api/integrations/google/callback`

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId || '',
        client_secret: clientSecret || '',
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    })
    const tokens = await tokenRes.json()
    if (!tokens.access_token) {
      return NextResponse.redirect(new URL(`${returnTo}${sep}google=error`, request.nextUrl.origin))
    }

    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    })
    const userInfo = await userInfoRes.json()

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.redirect(new URL('/login', request.nextUrl.origin))
    }

    await supabase.from('user_google_integrations').upsert(
      {
        user_id: user.id,
        email: userInfo.email || null,
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token || null,
        scope: tokens.scope || null,
        expiry_date: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    )

    return NextResponse.redirect(new URL(`${returnTo}${sep}google=connected`, request.nextUrl.origin))
  } catch {
    return NextResponse.redirect(new URL(`${returnTo}${sep}google=error`, request.nextUrl.origin))
  }
}
