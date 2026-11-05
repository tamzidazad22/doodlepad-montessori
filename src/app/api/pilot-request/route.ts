import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

// Keep in sync with the modules offered on /pilot.
const MODULES = ['billing', 'communication', 'progress', 'scheduling', 'planning', 'student_portal']
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

function cleanInt(value: unknown): number | null {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.trunc(n)
}

// Public endpoint — anyone can submit a pilot request. The proxy skips /api, and RLS keeps
// the table private; we insert with the service-role client.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const schoolName = String(body.schoolName ?? '').trim()
  const contactName = String(body.contactName ?? '').trim()
  const email = String(body.email ?? '').trim()

  if (!schoolName || !contactName || !email) {
    return NextResponse.json({ error: 'School, name and email are required.' }, { status: 400 })
  }
  if (!EMAIL.test(email)) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
  }

  const phone = body.phone ? String(body.phone).trim().slice(0, 40) : null
  const timeline = body.timeline ? String(body.timeline).trim().slice(0, 60) : null
  const notes = body.notes ? String(body.notes).trim().slice(0, 2000) : null
  const modules = Array.isArray(body.modules)
    ? body.modules.filter((m): m is string => typeof m === 'string' && MODULES.includes(m))
    : []

  const admin = createAdminClient()
  const { error } = await admin.from('pilot_requests').insert({
    school_name: schoolName.slice(0, 200),
    contact_name: contactName.slice(0, 120),
    email: email.slice(0, 200),
    phone,
    student_count: cleanInt(body.studentCount),
    teacher_count: cleanInt(body.teacherCount),
    modules,
    timeline,
    notes,
  })

  if (error) {
    return NextResponse.json(
      { error: 'Could not submit your request. Please try again.' },
      { status: 500 },
    )
  }
  return NextResponse.json({ ok: true })
}
