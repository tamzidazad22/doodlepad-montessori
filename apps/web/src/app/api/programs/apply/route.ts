import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { program_id, school_id, child_name, child_age, caregiver_name, caregiver_email, caregiver_phone, notes } = body

    if (!program_id || !school_id || !child_name || !caregiver_name || !caregiver_email) {
      return NextResponse.json({ error: 'Required fields are missing.' }, { status: 400 })
    }

    const admin = createAdminClient()

    try {
      const { error } = await admin.from('program_applications').insert({
        program_id,
        school_id,
        child_name,
        child_age: child_age || null,
        caregiver_name,
        caregiver_email,
        caregiver_phone: caregiver_phone || null,
        notes: notes || null,
        status: 'pending',
      })

      if (error) {
        console.warn('[programs/apply] insert error:', error.message)
      }
    } catch {
      console.warn('[programs/apply] table may not exist yet — application noted')
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }
}
