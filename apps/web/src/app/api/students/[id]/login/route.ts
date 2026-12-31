import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireStudentManager } from '@/lib/auth/operator'
import {
  KIOSK_PIN_ACCOUNT_ROLE,
  isValidStudentSecret,
  isValidUsername,
  normalizeUsername,
  studentSecretToPassword,
  suggestUsername,
  usernameToEmail,
} from '@/lib/kiosk-pin-accounts'
import { deriveLearnerPinHint } from '@/lib/kiosk-badges'

type Params = { params: Promise<{ id: string }> }

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Whether the child has a login, and the username if so. Auto-provisions admitted students on demand. */
export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params
  const access = await requireStudentManager(id)
  if ('error' in access) return fail(access.error, access.status)
  const admin = createAdminClient()
  let { data } = await admin
    .from('student_accounts')
    .select('username,pin')
    .eq('student_id', id)
    .maybeSingle()

  if (!data) {
    // Auto-provision for existing admitted students who predate auto-provisioning.
    const { data: child } = await admin
      .from('students')
      .select('first_name,last_name,admission_status')
      .eq('id', id)
      .maybeSingle()
    if (child && child.admission_status !== 'pending_payment') {
      const { autoProvisionStudentAccount } = await import('@/lib/kiosk-pin-accounts-server')
      const result = await autoProvisionStudentAccount(admin, {
        studentId: id,
        schoolId: access.schoolId,
        firstName: String(child.first_name ?? ''),
        lastName: String(child.last_name ?? ''),
        createdBy: access.user.id,
      }).catch(() => null)
      if (result?.ok) {
        data = { username: result.username, pin: null }
      }
    }
  }

  return NextResponse.json({
    hasLogin: Boolean(data),
    username: data?.username ?? null,
    pin: (data as { pin?: string | null } | null)?.pin ?? null,
    suggestion: suggestUsername(access.firstName),
    pinHint:
      (data as { pin?: string | null } | null)?.pin ||
      deriveLearnerPinHint(
        { id, first_name: access.firstName, username: data?.username ?? undefined },
        access.schoolId,
      ),
  })
}

/** Creates the student's login, or sets a new password if one already exists. */
export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params
  const access = await requireStudentManager(id)
  if ('error' in access) return fail(access.error, access.status)
  const body = await req.json().catch(() => ({}))
  const password = typeof body.password === 'string' ? body.password : ''
  const authPassword = studentSecretToPassword(password)
  if (!isValidStudentSecret(password))
    return fail('Choose a 4-digit secret code or a password of at least 8 characters.', 400)

  const admin = createAdminClient()
  const { data: child } = await admin.from('students').select('*').eq('id', id).maybeSingle()
  if (child?.admission_status === 'pending_payment')
    return fail('Login opens once the admission fee is paid or the school admits the child.', 409)
  const { data: existing, error: lookupError } = await admin
    .from('student_accounts')
    .select('user_id,username')
    .eq('student_id', id)
    .maybeSingle()
  if (lookupError) return fail('The login could not be checked.', 503)

  if (existing) {
    const { error } = await admin.auth.admin.updateUserById(existing.user_id, { password: authPassword })
    if (error) return fail('The password could not be changed.', 500)
    if (/^\d{4,6}$/.test(password)) {
      await admin.from('student_accounts').update({ pin: password }).eq('student_id', id)
    }
    return NextResponse.json({ username: existing.username, updated: true })
  }

  const username = normalizeUsername(body.username)
  if (!isValidUsername(username))
    return fail(
      'Usernames are 3 to 30 characters: lowercase letters, numbers, dots, dashes or underscores.',
      400,
    )
  const { data: taken } = await admin
    .from('student_accounts')
    .select('student_id')
    .eq('username', username)
    .maybeSingle()
  if (taken) return fail('That username is taken. Try another.', 409)

  const created = await admin.auth.admin.createUser({
    email: usernameToEmail(username),
    password: authPassword,
    email_confirm: true,
    app_metadata: { role: KIOSK_PIN_ACCOUNT_ROLE },
  })
  if (created.error || !created.data.user) {
    const msg = created.error?.message || ''
    if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('registered') || msg.toLowerCase().includes('taken')) {
      return fail('That username is taken. Try another.', 409)
    }
    return fail(msg || 'The login could not be created. Try again.', 400)
  }

  const { error } = await admin.from('student_accounts').insert({
    student_id: id,
    user_id: created.data.user.id,
    school_id: access.schoolId,
    username,
    pin: /^\d{4,6}$/.test(password) ? password : null,
    created_by: access.user.id,
  })
  if (error) {
    await admin.auth.admin.deleteUser(created.data.user.id)
    return fail('The login could not be created. Try again.', 500)
  }
  return NextResponse.json({ username, created: true })
}

/** Removes the student's login. The student record and its history stay. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params
  const access = await requireStudentManager(id)
  if ('error' in access) return fail(access.error, access.status)
  const admin = createAdminClient()
  const { data: existing } = await admin
    .from('student_accounts')
    .select('user_id')
    .eq('student_id', id)
    .maybeSingle()
  if (!existing) return NextResponse.json({ removed: false })
  await admin.from('student_accounts').delete().eq('student_id', id)
  const { error } = await admin.auth.admin.deleteUser(existing.user_id)
  if (error) return fail('The login could not be removed.', 500)
  return NextResponse.json({ removed: true })
}
