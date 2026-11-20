import { NextResponse, type NextRequest } from 'next/server'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { sendEmail } from '@/lib/email'
import { invitationEmail } from '@/lib/email-templates'
import { getOrCreateInvite, INVITE_DAYS, markEmailed } from '@/lib/invitations'
import { getSchoolProfile } from '@/lib/school-profile'
import { siteOrigin } from '@/lib/site-origin'
import { createAdminClient } from '@/lib/supabase/admin'

const tables = {
  operator: 'school_operators',
  staff: 'staff_members',
  parent: 'families',
  student: 'students',
  invitation: 'invitations',
} as const

type Kind = keyof typeof tables
type NewRole = 'teacher_guide' | 'parent' | 'operator'
type Admin = ReturnType<typeof createAdminClient>

function isKind(kind: unknown): kind is Kind {
  return typeof kind === 'string' && Object.hasOwn(tables, kind)
}

function isNewRole(role: unknown): role is NewRole {
  return role === 'teacher_guide' || role === 'parent' || role === 'operator'
}

function failure(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

function findTarget(admin: Admin, schoolId: string, kind: Kind, id: string) {
  return admin.from(tables[kind]).select('*').eq('id', id).eq('school_id', schoolId).maybeSingle()
}

function normalizedEmail(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

async function changeRole(
  admin: Admin,
  schoolId: string,
  operatorId: string,
  kind: Kind,
  targetId: string,
  target: Record<string, unknown>,
  newRole: NewRole,
) {
  let targetAuthUserId = typeof target.user_id === 'string' ? target.user_id : ''
  if (kind === 'student') {
    const { data: account, error } = await admin.from('student_accounts').select('user_id')
      .eq('student_id', targetId).eq('school_id', schoolId).maybeSingle()
    if (error) return failure('The student account could not be loaded.', 500)
    targetAuthUserId = typeof account?.user_id === 'string' ? account.user_id : ''
  }
  if (targetId === operatorId || targetAuthUserId === operatorId) {
    return failure('You cannot manage your operator account here.', 403)
  }
  if (!targetAuthUserId) return failure('This roster entry has no linked account.', 400)

  const { data: school, error: schoolError } = await admin.from('schools')
    .select('id,module_visibility').eq('id', schoolId).maybeSingle()
  if (schoolError) return failure('The school could not be loaded.', 500)
  const visibility = school?.module_visibility
  if (
    !school ||
    typeof visibility !== 'object' ||
    visibility === null ||
    Array.isArray(visibility) ||
    visibility.school_model !== 'microschool'
  ) {
    return failure('Changing user roles is only available for microschools.', 403)
  }

  const { data: authData, error: authError } = await admin.auth.admin.getUserById(targetAuthUserId)
  if (authError || !authData.user) return failure('The linked account could not be loaded.', 404)
  const authUser = authData.user
  const email = normalizedEmail(target.email ?? target.student_email ?? authUser.email)
  if (!email) return failure('The linked account does not have an email address.', 400)
  const rosterName =
    typeof target.name === 'string' ? target.name.trim() :
      typeof target.parent_name === 'string' ? target.parent_name.trim() :
        [target.first_name, target.last_name]
          .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
          .map((part) => part.trim())
          .join(' ')
  const metadataName = typeof authUser.user_metadata?.full_name === 'string'
    ? authUser.user_metadata.full_name.trim()
    : ''
  const name = rosterName || metadataName || email.split('@')[0]

  if (newRole === 'teacher_guide') {
    const { data: staff, error } = await admin.from('staff_members').select('id,user_id,email')
      .eq('school_id', schoolId)
    if (error) return failure('The staff roster could not be loaded.', 500)
    const existing = staff?.find((member) =>
      member.user_id === targetAuthUserId || normalizedEmail(member.email) === email)
    const rosterWrite = existing
      ? admin.from('staff_members').update({ status: 'active' })
        .eq('id', existing.id).eq('school_id', schoolId)
      : admin.from('staff_members').insert({
        school_id: schoolId,
        user_id: targetAuthUserId,
        name,
        email,
        role: 'teacher_guide',
        status: 'active',
      })
    const { error: rosterError } = await rosterWrite
    if (rosterError) return failure('The staff roster could not be updated.', 500)
  } else if (newRole === 'parent') {
    const [familiesResult, staffResult] = await Promise.all([
      admin.from('families').select('id,user_id,email').eq('school_id', schoolId),
      admin.from('staff_members').select('id,user_id,email').eq('school_id', schoolId),
    ])
    if (familiesResult.error || staffResult.error) {
      return failure('The school roster could not be loaded.', 500)
    }
    const existing = familiesResult.data?.find((family) =>
      family.user_id === targetAuthUserId || normalizedEmail(family.email) === email)
    const familyWrite = existing
      ? admin.from('families').update({ status: 'active' })
        .eq('id', existing.id).eq('school_id', schoolId)
      : admin.from('families').insert({
        school_id: schoolId,
        user_id: targetAuthUserId,
        name,
        email,
        status: 'active',
      })
    const { error: familyError } = await familyWrite
    if (familyError) return failure('The family roster could not be updated.', 500)

    const staffMatches = staffResult.data?.filter((member) =>
      member.user_id === targetAuthUserId || normalizedEmail(member.email) === email) ?? []
    for (const member of staffMatches) {
      const { error } = await admin.from('staff_members').update({ status: 'inactive' })
        .eq('id', member.id).eq('school_id', schoolId)
      if (error) return failure('The staff roster could not be updated.', 500)
    }
  } else if (newRole === 'operator') {
    const { data: operators, error } = await admin
      .from('school_operators')
      .select('id,user_id,email')
      .eq('school_id', schoolId)
    if (error) return failure('The operator roster could not be loaded.', 500)
    const existing = operators?.find((operator) =>
      operator.user_id === targetAuthUserId || normalizedEmail(operator.email) === email)
    const operatorWrite = existing
      ? admin
        .from('school_operators')
        .update({ user_id: targetAuthUserId, name, email, role: 'operator', status: 'active' })
        .eq('id', existing.id)
        .eq('school_id', schoolId)
      : admin.from('school_operators').insert({
        school_id: schoolId,
        user_id: targetAuthUserId,
        name,
        email,
        role: 'operator',
        status: 'active',
      })
    const { error: operatorError } = await operatorWrite
    if (operatorError) return failure('The operator roster could not be updated.', 500)
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(targetAuthUserId, {
    app_metadata: { ...(authUser.app_metadata || {}), role: newRole },
    user_metadata: { ...(authUser.user_metadata || {}), role: newRole },
  })
  if (updateError) return failure('The account role could not be updated.', 500)

  return NextResponse.json({ success: true, newRole })
}

async function resendInvite(
  req: NextRequest,
  admin: Admin,
  schoolId: string,
  operatorId: string,
  kind: Kind,
  target: {
    id: string
    role?: string
    staff_member_id?: string | null
    family_id?: string | null
    school_operator_id?: string | null
  },
  send: boolean,
) {
  const role = kind === 'operator'
    ? 'operator'
    : kind === 'staff'
      ? 'teacher_guide'
      : kind === 'parent'
        ? 'parent'
        : target.role
  if (role !== 'teacher_guide' && role !== 'parent' && role !== 'operator') {
    return failure('Invitations are available for teachers, parents, and operators.', 400)
  }

  const staffMemberId = kind === 'staff' ? target.id : target.staff_member_id ?? undefined
  const familyId = kind === 'parent' ? target.id : target.family_id ?? undefined
  const schoolOperatorId = kind === 'operator' ? target.id : target.school_operator_id ?? undefined
  const rosterId = role === 'teacher_guide'
    ? staffMemberId
    : role === 'parent'
      ? familyId
      : schoolOperatorId
  if (!rosterId) return failure('This invitation has no linked roster entry.', 400)

  const rosterKind: Kind = role === 'operator' ? 'operator' : role === 'parent' ? 'parent' : 'staff'
  const { data: roster, error } = await findTarget(admin, schoolId, rosterKind, rosterId)
  if (error) return failure('The invitation recipient could not be loaded.', 500)
  if (!roster) return failure('Invitation recipient not found.', 404)
  if (roster.status === 'inactive') {
    return failure('Activate this account before sending an invitation or access link.', 409)
  }
  const email = typeof roster.email === 'string' ? roster.email.trim().toLowerCase() : ''
  if (!email) return failure('Add an email address before creating an invitation.', 400)

  if (roster.user_id) {
    const destination = role === 'operator'
      ? '/dashboard'
      : role === 'parent'
        ? '/parents'
        : '/teacher-account'
    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
      options: { redirectTo: `${siteOrigin(new URL(req.url).origin)}${destination}` },
    })
    if (linkErr || !linkData?.properties?.action_link) {
      return failure('The access link could not be generated.', 500)
    }
    const accessUrl = linkData.properties.action_link
    if (!send) return NextResponse.json({ success: true, inviteUrl: accessUrl })

    const school = await getSchoolProfile(admin, schoolId)
    const message = invitationEmail({
      schoolName: school.name,
      logoUrl: school.logoUrl,
      role,
      url: accessUrl,
      email,
      days: INVITE_DAYS,
    })
    const result = await sendEmail({ to: email, replyTo: school.contactEmail, ...message })
    return NextResponse.json({
      success: true,
      inviteUrl: accessUrl,
      emailed: result.sent,
      emailError: result.sent ? undefined : result.message,
    })
  }

  try {
    const invite = await getOrCreateInvite(admin, {
      schoolId,
      role,
      email,
      staffMemberId: role === 'teacher_guide' ? rosterId : undefined,
      familyId: role === 'parent' ? rosterId : undefined,
      schoolOperatorId: role === 'operator' ? rosterId : undefined,
      createdBy: operatorId,
    })
    const inviteUrl = `${siteOrigin(new URL(req.url).origin)}/join?token=${invite.token}`
    if (!send) return NextResponse.json({ success: true, inviteUrl })

    const { data: delivery } = await admin.from('invitations').select('emailed_at')
      .eq('id', invite.id).eq('school_id', schoolId).maybeSingle()
    if (delivery?.emailed_at && Date.now() - Date.parse(delivery.emailed_at) < 60_000) {
      return failure('This invitation was just emailed. Wait a minute before sending it again.', 429)
    }

    const school = await getSchoolProfile(admin, schoolId)
    const message = invitationEmail({
      schoolName: school.name,
      logoUrl: school.logoUrl,
      role,
      url: inviteUrl,
      email,
      days: INVITE_DAYS,
    })
    const result = await sendEmail({ to: email, replyTo: school.contactEmail, ...message })
    if (result.sent) await markEmailed(admin, invite.id)
    return NextResponse.json({
      success: true,
      inviteUrl,
      emailed: result.sent,
      emailError: result.sent ? undefined : result.message,
    })
  } catch {
    return failure('The invitation could not be prepared.', 500)
  }
}

export async function PATCH(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return failure(access.error, access.status)

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return failure('Invalid request body.', 400)
  const { action, targetId, kind, value, name, email, status, newRole, sendEmail: shouldSend } = body
  const { schoolId, user } = access
  if (targetId === user.id) return failure('You cannot manage your operator account here.', 403)
  if (!isKind(kind) || typeof targetId !== 'string' || !targetId.trim()) {
    return failure('Specify a roster entry and its type.', 400)
  }

  const admin = createAdminClient()
  const { data: target, error } = await findTarget(admin, schoolId, kind, targetId)
  if (error) return failure('The roster entry could not be loaded.', 500)
  if (!target) return failure('Roster entry not found.', 404)

  if (action === 'change_role') {
    if (!isNewRole(newRole)) return failure('Specify a valid new role.', 400)
    if (kind === 'operator') return failure('An operator role cannot be changed here.', 403)
    return changeRole(admin, schoolId, user.id, kind, targetId, target, newRole)
  }

  if (action === 'resend_invite') {
    if (kind === 'student') return failure('Invitations are available for teachers, parents, and operators.', 400)
    return resendInvite(req, admin, schoolId, user.id, kind, target, shouldSend === true)
  }

  if (action === 'toggle_status') {
    if ((kind !== 'operator' && kind !== 'staff' && kind !== 'parent') || (status !== 'active' && status !== 'inactive')) {
      return failure('Specify active or inactive for an operator, staff, or parent record.', 400)
    }
    if (target.user_id === user.id) return failure('You cannot manage your operator account here.', 403)
    const { error } = await admin.from(tables[kind]).update({ status })
      .eq('id', targetId).eq('school_id', schoolId)
    if (error) return failure('The status could not be updated.', 500)
    return NextResponse.json({ success: true })
  }

  if (action !== 'reset_password' && action !== 'confirm_email' && action !== 'update_details') {
    return failure('Unknown action.', 400)
  }
  if (action === 'reset_password' && (typeof value !== 'string' || value.length < 8 || value.length > 72)) {
    return failure('Password must be between 8 and 72 characters.', 400)
  }
  if (kind === 'invitation') return failure('This action requires a roster entry.', 400)

  const fullName = typeof name === 'string' ? name.trim() : ''
  let targetAuthUserId = target.user_id
  if (kind === 'student' && (action !== 'update_details' || fullName)) {
    const { data: account, error } = await admin.from('student_accounts').select('user_id')
      .eq('student_id', targetId).eq('school_id', schoolId).maybeSingle()
    if (error) return failure('The student account could not be loaded.', 500)
    targetAuthUserId = account?.user_id
  }
  if (targetAuthUserId === user.id) return failure('You cannot manage your operator account here.', 403)

  if (action === 'reset_password' || action === 'confirm_email') {
    if (!targetAuthUserId) return failure('This roster entry has no linked account.', 400)
    const attributes = action === 'reset_password' ? { password: value } : { email_confirm: true }
    const { error } = await admin.auth.admin.updateUserById(targetAuthUserId, attributes)
    if (error) return failure('The account could not be updated.', 500)
    return NextResponse.json(action === 'reset_password'
      ? { success: true, message: 'Password updated successfully' }
      : { success: true })
  }

  const changes: Record<string, string | null> = {}
  if (name !== undefined) {
    if (!fullName) return failure('Enter a name.', 400)
    if (kind === 'student') {
      const [firstName, ...lastName] = fullName.split(/\s+/)
      changes.first_name = firstName
      changes.last_name = lastName.join(' ')
    } else {
      changes.name = fullName
    }
  }
  if (email !== undefined) {
    if (typeof email !== 'string') return failure('Enter a valid email address.', 400)
    const address = email.trim().toLowerCase()
    if ((address || kind !== 'student') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      return failure('Enter a valid email address.', 400)
    }
    changes[kind === 'student' ? 'student_email' : 'email'] = address || null
  }
  if (Object.keys(changes).length === 0) return failure('Specify a name or email to update.', 400)

  const { error: updateError } = await admin.from(tables[kind]).update(changes)
    .eq('id', targetId).eq('school_id', schoolId)
  if (updateError) return failure('The details could not be updated.', 500)

  if (targetAuthUserId && fullName) {
    const { error } = await admin.auth.admin.updateUserById(targetAuthUserId, {
      user_metadata: { full_name: fullName },
    })
    if (error) return failure('The roster was saved, but the account name could not be updated.', 500)
  }
  return NextResponse.json({ success: true })
}

export async function DELETE(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return failure(access.error, access.status)

  const { searchParams } = req.nextUrl
  const id = searchParams.get('id')
  const kind = searchParams.get('kind')
  const { schoolId, user } = access
  if (id === user.id) return failure('You cannot remove your operator account here.', 403)
  if (!isKind(kind) || !id?.trim()) return failure('Specify a roster entry and its type.', 400)

  const admin = createAdminClient()
  const { data: target, error } = await findTarget(admin, schoolId, kind, id)
  if (error) return failure('The roster entry could not be loaded.', 500)
  if (!target) return failure('Roster entry not found.', 404)
  if (target.user_id === user.id) return failure('You cannot remove your operator account here.', 403)

  const { error: deleteError } = await admin.from(tables[kind]).delete().eq('id', id).eq('school_id', schoolId)
  if (deleteError) return failure('The roster entry could not be removed.', 500)
  return NextResponse.json({ success: true })
}
