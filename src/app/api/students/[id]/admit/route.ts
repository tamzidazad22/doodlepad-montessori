import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { admitWithoutPayment } from '@/lib/admission-server'
import { siteOrigin } from '@/lib/site-origin'

type Params = { params: Promise<{ id: string }> }

const NOTE_MAX = 500

/**
 * The operator admits a child without payment (a scholarship, a sibling, a fee settled some other
 * way). Any open admission invoice is voided. Operators only, and only within their own school.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const note = typeof body?.note === 'string' ? body.note.trim() : ''
  if (note.length > NOTE_MAX)
    return NextResponse.json({ error: `Keep the note under ${NOTE_MAX} characters.` }, { status: 400 })

  const result = await admitWithoutPayment(createAdminClient(), {
    schoolId: access.schoolId,
    studentId: id,
    note: note || 'Admitted without payment',
    origin: siteOrigin(req.nextUrl.origin),
  })
  return result.ok
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: result.error }, { status: result.status })
}
