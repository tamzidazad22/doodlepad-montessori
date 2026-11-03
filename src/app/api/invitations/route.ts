import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { cleanEmail, createInvite } from '@/lib/invitations'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Creates a fresh invitation link for a guide or a parent. Operators only. */
export async function POST(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })
  const body = await req.json().catch(() => ({}))
  const admin = createAdminClient()

  try {
    if (body.kind === 'guide') {
      const { data: member } = await admin
        .from('staff_members')
        .select('id,email,status')
        .eq('id', body.staffId)
        .eq('school_id', access.schoolId)
        .maybeSingle()
      if (!member || member.status === 'inactive')
        return NextResponse.json({ error: 'Guide not found.' }, { status: 404 })
      const token = await createInvite(admin, {
        schoolId: access.schoolId,
        role: 'teacher_guide',
        email: cleanEmail(member.email),
        staffMemberId: member.id,
        createdBy: access.user.id,
      })
      return NextResponse.json({ path: `/join?token=${token}` })
    }

    if (body.kind === 'parent') {
      const email = cleanEmail(body.email)
      if (!EMAIL.test(email))
        return NextResponse.json({ error: 'Enter a valid parent email.' }, { status: 400 })
      const { count } = await admin
        .from('students')
        .select('id', { count: 'exact', head: true })
        .eq('school_id', access.schoolId)
        .eq('status', 'active')
        .ilike('parent_email', email.replace(/[\\%_]/g, '\\$&'))
      if (!count)
        return NextResponse.json(
          { error: 'No active student lists this parent email.' },
          { status: 404 },
        )
      const token = await createInvite(admin, {
        schoolId: access.schoolId,
        role: 'parent',
        email,
        createdBy: access.user.id,
      })
      return NextResponse.json({ path: `/join?token=${token}` })
    }
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'The invitation could not be created.' },
      { status: 500 },
    )
  }
  return NextResponse.json({ error: 'Unknown invitation type.' }, { status: 400 })
}
