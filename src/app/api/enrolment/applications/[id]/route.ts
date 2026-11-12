import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { approveApplication, rejectApplication } from '@/lib/enrolment-review-server'
import { siteOrigin } from '@/lib/site-origin'

type Params = { params: Promise<{ id: string }> }

/** Approves or declines one application. Operators only, and only within their own school. */
export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })
  const body = await req.json().catch(() => ({}))
  const admin = createAdminClient()

  if (body.action === 'approve') {
    const result = await approveApplication(admin, {
      schoolId: access.schoolId,
      applicationId: id,
      reviewerId: access.user.id,
      origin: siteOrigin(req.nextUrl.origin),
      gradeIds: body.gradeIds,
    })
    return NextResponse.json(result.ok ? result : { error: result.error }, { status: result.ok ? 200 : result.status })
  }
  if (body.action === 'reject') {
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 1000) : null
    const result = await rejectApplication(admin, {
      schoolId: access.schoolId,
      applicationId: id,
      reviewerId: access.user.id,
      note,
      notify: body.notify === true,
    })
    return NextResponse.json(result.ok ? result : { error: result.error }, { status: result.ok ? 200 : result.status })
  }
  return NextResponse.json({ error: 'Choose approve or reject.' }, { status: 400 })
}
