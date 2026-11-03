import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { cleanEmail, createInvite, INVITE_DAYS } from '@/lib/invitations'
import { sendEmail } from '@/lib/email'
import { invitationEmail } from '@/lib/email-templates'

const COOLDOWN_SECONDS = 60

/** Where invitation links point. Set NEXT_PUBLIC_SITE_URL in production; the request origin is the fallback. */
function siteOrigin(req: NextRequest) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '')
  return configured || req.nextUrl.origin
}

/** Stops the same person being emailed repeatedly, whether by double clicks or by mistake. */
async function sentRecently(
  admin: SupabaseClient,
  input: { schoolId: string; role: string; email: string },
) {
  const { data } = await admin
    .from('invitations')
    .select('id')
    .eq('school_id', input.schoolId)
    .eq('role', input.role)
    .ilike('email', input.email.replace(/[\\%_]/g, '\\$&'))
    .gt('created_at', new Date(Date.now() - COOLDOWN_SECONDS * 1000).toISOString())
    .limit(1)
  return Boolean(data?.length)
}

/**
 * Creates a fresh invitation link for a guide or a parent. Operators only. With `send: true` the
 * link is also emailed, always and only to the address on the guide or family record. The link is
 * returned either way, so the operator can copy it if the email could not be sent.
 */
export async function POST(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })
  const body = await req.json().catch(() => ({}))
  const admin = createAdminClient()
  const send = body.send === true

  try {
    let role: 'teacher_guide' | 'parent'
    let email: string
    let staffMemberId: string | undefined
    let familyId: string | undefined

    if (body.kind === 'guide') {
      const { data: member } = await admin
        .from('staff_members')
        .select('id,email,status')
        .eq('id', body.staffId)
        .eq('school_id', access.schoolId)
        .maybeSingle()
      if (!member || member.status === 'inactive')
        return NextResponse.json({ error: 'Guide not found.' }, { status: 404 })
      role = 'teacher_guide'
      email = cleanEmail(member.email)
      staffMemberId = member.id
    } else if (body.kind === 'parent') {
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
      role = 'parent'
      email = cleanEmail(family.email)
      familyId = family.id
    } else {
      return NextResponse.json({ error: 'Unknown invitation type.' }, { status: 400 })
    }

    if (send && (await sentRecently(admin, { schoolId: access.schoolId, role, email })))
      return NextResponse.json(
        { error: 'An invitation was just created for this person. Wait a minute, or copy the link.' },
        { status: 429 },
      )

    const token = await createInvite(admin, {
      schoolId: access.schoolId,
      role,
      email,
      staffMemberId,
      familyId,
      createdBy: access.user.id,
    })
    const path = `/join?token=${token}`
    if (!send) return NextResponse.json({ path })

    const { data: school } = await admin
      .from('schools')
      .select('name')
      .eq('id', access.schoolId)
      .maybeSingle()
    const message = invitationEmail({
      schoolName: school?.name ?? '',
      role,
      url: `${siteOrigin(req)}${path}`,
      email,
      days: INVITE_DAYS,
    })
    const result = await sendEmail({ to: email, ...message })
    return NextResponse.json(
      result.sent
        ? { path, emailed: true, to: email }
        : { path, emailed: false, to: email, reason: result.reason, emailError: result.message },
    )
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'The invitation could not be created.' },
      { status: 500 },
    )
  }
}
