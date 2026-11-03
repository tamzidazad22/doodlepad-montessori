import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { cleanEmail, createInvite } from '@/lib/invitations'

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
      const { data: family } = await admin
        .from('families')
        .select('id,email,user_id,status')
        .eq('id', body.familyId)
        .eq('school_id', access.schoolId)
        .maybeSingle()
      if (!family || family.status !== 'active')
        return NextResponse.json({ error: 'Family not found.' }, { status: 404 })
      if (family.user_id)
        return NextResponse.json({ error: 'This parent has already joined.' }, { status: 409 })
      const token = await createInvite(admin, {
        schoolId: access.schoolId,
        role: 'parent',
        email: cleanEmail(family.email),
        familyId: family.id,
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
