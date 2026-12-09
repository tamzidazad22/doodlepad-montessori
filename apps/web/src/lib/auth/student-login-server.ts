import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { deriveLearnerPinHint } from '@/lib/kiosk-badges'
import { studentSecretToPassword, suggestUsername, usernameToEmail } from '@/lib/auth/student-login'

export async function autoProvisionStudentAccount(
  admin: SupabaseClient,
  input: {
    studentId: string
    schoolId: string
    firstName: string
    lastName: string
    createdBy: string
  },
): Promise<{ ok: true; username: string; pin: string } | { ok: false; reason: string }> {
  let username = suggestUsername(input.firstName)

  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: taken } = await admin
      .from('student_accounts')
      .select('student_id')
      .eq('username', username)
      .maybeSingle()
    if (!taken) break
    username = suggestUsername(input.firstName)
    if (attempt === 4) return { ok: false, reason: 'username_taken' }
  }

  const pin = deriveLearnerPinHint(
    {
      id: input.studentId,
      first_name: input.firstName,
      last_name: input.lastName,
      username,
    },
    input.schoolId,
  )

  const created = await admin.auth.admin.createUser({
    email: usernameToEmail(username),
    password: studentSecretToPassword(pin),
    email_confirm: true,
    app_metadata: { role: 'student', school_id: input.schoolId },
  })

  if (created.error || !created.data.user) {
    const msg = created.error?.message || ''
    if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('registered') || msg.toLowerCase().includes('taken')) {
      username = suggestUsername(input.firstName)
      const retried = await admin.auth.admin.createUser({
        email: usernameToEmail(username),
        password: studentSecretToPassword(pin),
        email_confirm: true,
        app_metadata: { role: 'student', school_id: input.schoolId },
      })
      if (retried.error || !retried.data.user) {
        return { ok: false, reason: retried.error?.message || 'auth_error' }
      }
      const { error: insertErr } = await admin.from('student_accounts').insert({
        student_id: input.studentId,
        user_id: retried.data.user.id,
        school_id: input.schoolId,
        username,
        pin,
        created_by: input.createdBy,
      })
      if (insertErr) {
        await admin.auth.admin.deleteUser(retried.data.user.id)
        return { ok: false, reason: 'db_error' }
      }
      return { ok: true, username, pin }
    }
    return { ok: false, reason: msg || 'auth_error' }
  }

  const { error: insertErr } = await admin.from('student_accounts').insert({
    student_id: input.studentId,
    user_id: created.data.user.id,
    school_id: input.schoolId,
    username,
    pin,
    created_by: input.createdBy,
  })
  if (insertErr) {
    await admin.auth.admin.deleteUser(created.data.user.id)
    return { ok: false, reason: 'db_error' }
  }
  return { ok: true, username, pin }
}
