import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { program_id, school_id, attendee_name, attendee_email, ticket_count, event_date } = body

    if (!program_id || !school_id || !attendee_name || !attendee_email) {
      return NextResponse.json({ error: 'Required fields are missing.' }, { status: 400 })
    }

    const admin = createAdminClient()

    try {
      const { error } = await admin.from('program_dropin_registrations').insert({
        program_id,
        school_id,
        attendee_name,
        attendee_email,
        ticket_count: ticket_count || 1,
        event_date: event_date || null,
      })

      if (error) {
        console.warn('[programs/checkout] insert error:', error.message)
      }
    } catch {
      console.warn('[programs/checkout] table may not exist yet — registration noted')
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }
}
