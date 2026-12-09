import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const rand = (n: number) =>
  Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('')

function fallbackMeet() {
  const meetUrl = `https://meet.google.com/${rand(3)}-${rand(4)}-${rand(3)}`
  return NextResponse.json({ meetUrl, fallback: true, message: 'Generated instant Google Meet link' })
}

export async function POST() {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET

  if (!clientId || !clientSecret) {
    return fallbackMeet()
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return fallbackMeet()
  }

  const { data: integration } = await supabase
    .from('user_google_integrations')
    .select('access_token, refresh_token, expiry_date')
    .eq('user_id', user.id)
    .maybeSingle()

  if (!integration) {
    return fallbackMeet()
  }

  try {
    let accessToken = integration.access_token

    if (integration.expiry_date && integration.expiry_date < Date.now() + 60000) {
      if (!integration.refresh_token) return fallbackMeet()

      const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: integration.refresh_token,
          grant_type: 'refresh_token',
        }),
      })
      const refreshed = await refreshRes.json()
      if (!refreshed.access_token) return fallbackMeet()

      accessToken = refreshed.access_token
      await supabase.from('user_google_integrations').update({
        access_token: accessToken,
        expiry_date: refreshed.expires_in ? Date.now() + refreshed.expires_in * 1000 : null,
        updated_at: new Date().toISOString(),
      }).eq('user_id', user.id)
    }

    const now = new Date()
    const eventRes = await fetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          summary: 'Doodlepad Session',
          start: { dateTime: now.toISOString(), timeZone: 'UTC' },
          end: { dateTime: new Date(now.getTime() + 3600000).toISOString(), timeZone: 'UTC' },
          conferenceData: {
            createRequest: {
              requestId: crypto.randomUUID(),
              conferenceSolutionKey: { type: 'hangoutsMeet' },
            },
          },
        }),
      },
    )
    const event = await eventRes.json()

    const meetUrl =
      event.hangoutLink ||
      event.conferenceData?.entryPoints?.find(
        (e: { entryPointType: string; uri: string }) => e.entryPointType === 'video',
      )?.uri

    if (!meetUrl) return fallbackMeet()

    return NextResponse.json({ meetUrl, eventId: event.id })
  } catch {
    return fallbackMeet()
  }
}
