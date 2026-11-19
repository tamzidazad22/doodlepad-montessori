import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getOrCreateInvite, INVITE_DAYS, markEmailed } from '@/lib/invitations'
import { sendEmail } from '@/lib/email'
import { invitationEmail } from '@/lib/email-templates'
import { getSchoolProfile } from '@/lib/school-profile'
import { siteOrigin as siteOriginOf } from '@/lib/site-origin'

const siteOrigin = (req: NextRequest) => siteOriginOf(req.nextUrl.origin)

async function getOperatorSchoolId(userId: string) {
  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id')
    .eq('operator_id', userId)
    .maybeSingle()
  return school?.id || null
}

function cleanEmail(email: unknown) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'operator')
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const schoolId = await getOperatorSchoolId(user.id)
  if (!schoolId) return NextResponse.json({ staff: [] })

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('staff_members')
    .select('*')
    .eq('school_id', schoolId)
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ staff: [] })
  return NextResponse.json({ staff: data || [] })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'operator')
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const schoolId = await getOperatorSchoolId(user.id)
  if (!schoolId) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const body = await req.json()
  const email = cleanEmail(body.email)
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return NextResponse.json({ error: 'Email is required' }, { status: 400 })

  const admin = createAdminClient()

  const { data, error } = await admin
    .from('staff_members')
    .upsert(
      {
        school_id: schoolId,
        user_id: null,
        name,
        email,
        role: 'teacher_guide',
        status: 'invited',
      },
      { onConflict: 'school_id,email' },
    )
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })

  const invite = await getOrCreateInvite(
    admin,
    { schoolId, role: 'teacher_guide', email, staffMemberId: data.id, createdBy: user.id },
    { fresh: true },
  )
  const path = `/join?token=${invite.token}`

  let emailed = false
  const school = await getSchoolProfile(admin, schoolId)
  const message = invitationEmail({
    schoolName: school.name,
    logoUrl: school.logoUrl,
    role: 'teacher_guide',
    url: `${siteOrigin(req)}${path}`,
    email,
    days: INVITE_DAYS,
  })
  const result = await sendEmail({ to: email, replyTo: school.contactEmail, ...message })
  if (result.sent) {
    await markEmailed(admin, invite.id)
    emailed = true
  }

  return NextResponse.json({ staffMember: data, emailed, path })
}

export async function PATCH(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'operator')
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const schoolId = await getOperatorSchoolId(user.id)
  if (!schoolId) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const { id, status } = await req.json()
  if (!id || !['invited', 'active', 'inactive'].includes(status)) {
    return NextResponse.json({ error: 'Invalid staff update' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('staff_members')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('school_id', schoolId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ staffMember: data })
}

export async function DELETE(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'operator')
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const schoolId = await getOperatorSchoolId(user.id)
  if (!schoolId) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const admin = createAdminClient()
  const { error } = await admin
    .from('staff_members')
    .delete()
    .eq('id', id)
    .eq('school_id', schoolId)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ success: true })
}
