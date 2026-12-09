import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { cleanEmail, getOrCreateInvite, INVITE_DAYS, markEmailed } from '@/lib/invitations'
import { sendEmail } from '@/lib/email'
import { invitationEmail } from '@/lib/email-templates'
import { getSchoolProfile } from '@/lib/school-profile'
import { siteOrigin as siteOriginOf } from '@/lib/site-origin'

const COOLDOWN_SECONDS = 60

const siteOrigin = (req: NextRequest) => siteOriginOf(req.nextUrl.origin)

/**
 * Stops the same person being emailed repeatedly, whether by double clicks or by mistake. Needs the
 * invitations.emailed_at column; until that migration is applied the check is skipped.
 */
async function emailedRecently(admin: SupabaseClient, inviteId: string) {
  const { data, error } = await admin.from('invitations').select('emailed_at').eq('id', inviteId).maybeSingle()
  if (error || !data?.emailed_at) return false
  return Date.now() - new Date(data.emailed_at as string).getTime() < COOLDOWN_SECONDS * 1000
}



/**
 * The invitation link for a teacher, parent, or co-operator. Operators only. An unused link is returned again,
 * so copying or re-sending never breaks one already shared; `fresh: true` replaces it with a new
 * link and cancels the old one. With `send: true` the link is also emailed, always and only to the
 * address on the corresponding school roster record. The link is returned either way, so the operator can copy
 * it if the email could not be sent.
 */
export async function POST(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })
  const body = await req.json().catch(() => ({}))
  const admin = createAdminClient()
  const send = body.send === true

  try {
    let role: 'teacher_guide' | 'parent' | 'operator'
    let email: string
    let staffMemberId: string | undefined
    let familyId: string | undefined
    let schoolOperatorId: string | undefined

    if (body.kind === 'teacher') {
      const { data: member } = await admin
        .from('staff_members')
        .select('id,email,status')
        .eq('id', body.staffId)
        .eq('school_id', access.schoolId)
        .maybeSingle()
      if (!member || member.status === 'inactive')
        return NextResponse.json({ error: 'Teacher not found.' }, { status: 404 })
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
    } else if (body.kind === 'operator' || body.role === 'operator') {
      const requestedId = typeof body.schoolOperatorId === 'string'
        ? body.schoolOperatorId.trim()
        : typeof body.operatorId === 'string'
          ? body.operatorId.trim()
          : ''
      const requestedEmail = cleanEmail(body.email)
      const requestedName = typeof body.name === 'string' && body.name.trim()
        ? body.name.trim()
        : null

      const existingQuery = admin
        .from('school_operators')
        .select('id,user_id,email,name,status')
        .eq('school_id', access.schoolId)
      const { data: candidates, error: existingError } = requestedId
        ? await existingQuery.eq('id', requestedId)
        : requestedEmail
          ? await existingQuery
          : { data: [], error: null }
      const existing = requestedId
        ? candidates?.[0] ?? null
        : candidates?.find((candidate) => cleanEmail(candidate.email) === requestedEmail) ?? null
      if (existingError)
        return NextResponse.json({ error: 'The operator record could not be loaded.' }, { status: 500 })
      if (requestedId && !existing)
        return NextResponse.json({ error: 'Operator not found.' }, { status: 404 })
      if (existing?.user_id)
        return NextResponse.json({ error: 'This operator has already joined.' }, { status: 409 })

      email = cleanEmail(existing?.email ?? requestedEmail)
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return NextResponse.json({ error: 'Enter a valid operator email address.' }, { status: 400 })

      if (existing) {
        const { data: updated, error } = await admin
          .from('school_operators')
          .update({
            email,
            name: requestedName ?? existing.name,
            role: 'operator',
            status: 'invited',
          })
          .eq('id', existing.id)
          .eq('school_id', access.schoolId)
          .select('id')
          .single()
        if (error)
          return NextResponse.json({ error: 'The operator invitation could not be prepared.' }, { status: 400 })
        schoolOperatorId = updated.id
      } else {
        const { data: created, error } = await admin
          .from('school_operators')
          .insert({
            school_id: access.schoolId,
            user_id: null,
            email,
            name: requestedName,
            role: 'operator',
            status: 'invited',
          })
          .select('id')
          .single()
        if (error)
          return NextResponse.json({ error: 'The operator invitation could not be prepared.' }, { status: 400 })
        schoolOperatorId = created.id
      }

      role = 'operator'
    } else {
      return NextResponse.json({ error: 'Unknown invitation type.' }, { status: 400 })
    }

    const invite = await getOrCreateInvite(
      admin,
      {
        schoolId: access.schoolId,
        role,
        email,
        staffMemberId,
        familyId,
        schoolOperatorId,
        createdBy: access.user.id,
      },
      { fresh: body.fresh === true },
    )
    const path = `/join?token=${invite.token}`
    if (!send) return NextResponse.json({ path, reused: invite.reused, schoolOperatorId })

    if (await emailedRecently(admin, invite.id))
      return NextResponse.json(
        { error: 'This invitation was just emailed. Wait a minute before sending it again.' },
        { status: 429 },
      )

    const school = await getSchoolProfile(admin, access.schoolId)
    const message = invitationEmail({
      schoolName: school.name,
      logoUrl: school.logoUrl,
      role,
      url: `${siteOrigin(req)}${path}`,
      email,
      days: INVITE_DAYS,
    })
    const result = await sendEmail({ to: email, replyTo: school.contactEmail, ...message })
    if (result.sent) await markEmailed(admin, invite.id)
    return NextResponse.json(
      result.sent
        ? { path, reused: invite.reused, emailed: true, to: email, schoolOperatorId }
        : {
            path,
            reused: invite.reused,
            emailed: false,
            to: email,
            reason: result.reason,
            emailError: result.message,
            schoolOperatorId,
          },
    )
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'The invitation could not be created.' },
      { status: 500 },
    )
  }
}
