import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST() {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET

  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: 'Google Calendar is not connected. Connect your Google account to generate Google Meet rooms.', connected: false }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Google Calendar is not connected. Connect your Google account to generate Google Meet rooms.', connected: false }, { status: 400 })
  }

  const { data: integration } = await supabase
    .from('user_google_integrations')
    .select('access_token, refresh_token, expiry_date')
    .eq('user_id', user.id)
    .maybeSingle()

  if (!integration) {
    return NextResponse.json({ error: 'Google Calendar is not connected. Connect your Google account to generate Google Meet rooms.', connected: false }, { status: 400 })
  }

  try {
    let accessToken = integration.access_token

    if (integration.expiry_date && integration.expiry_date < Date.now() + 60000) {
      if (!integration.refresh_token) {
        return NextResponse.json({ error: 'Failed to create Google Meet event via Google Calendar API.', details: 'Missing refresh token' }, { status: 502 })
      }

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
      if (!refreshed.access_token) {
        return NextResponse.json({ error: 'Failed to create Google Meet event via Google Calendar API.', details: 'Failed to refresh token' }, { status: 502 })
      }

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

    if (!meetUrl) {
      return NextResponse.json({ error: 'Failed to create Google Meet event via Google Calendar API.', details: 'No meet URL returned' }, { status: 502 })
    }

    return NextResponse.json({ meetUrl, eventId: event.id })
  } catch (err: any) {
    return NextResponse.json({ error: 'Failed to create Google Meet event via Google Calendar API.', details: err.message }, { status: 502 })
  }
}
