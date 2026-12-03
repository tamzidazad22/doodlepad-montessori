import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAnnouncer } from '@/lib/auth/operator'
import { usernameToEmail, studentSecretToPassword } from '@/lib/auth/student-login'
import { deriveLearnerPinHint, kioskLoginIdentifier, type KioskStudent } from '@/lib/kiosk-badges'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/**
 * Creates classroom-tablet logins for every active learner in the caller's school who has none yet,
 * using the same deterministic username and 4-digit starter code the printed kiosk cards show. Lets
 * an operator or teacher ready a whole class for picture-and-PIN sign-in in one tap.
 */
export async function POST() {
  const access = await requireAnnouncer()
  if ('error' in access) return fail(access.error, access.status)

  const admin = createAdminClient()
  const [{ data: students, error: studentsError }, { data: accounts, error: accountsError }] =
    await Promise.all([
      admin
        .from('students')
        .select('id,first_name,last_name,grade_level,status,admission_status')
        .eq('school_id', access.schoolId)
        .eq('status', 'active'),
      admin.from('student_accounts').select('student_id').eq('school_id', access.schoolId),
    ])
  if (studentsError || accountsError) return fail('The learners could not be loaded.', 503)

  const hasAccount = new Set((accounts ?? []).map((a) => a.student_id as string))
  // Mirror the single-student route: a login opens only once the admission fee clears.
  const needLogin = (students ?? []).filter(
    (s) => s.admission_status !== 'pending_payment' && !hasAccount.has(s.id as string),
  )

  let count = 0
  for (const row of needLogin) {
    const student: KioskStudent = {
      id: row.id as string,
      first_name: row.first_name as string | null,
      last_name: row.last_name as string | null,
      grade_level: row.grade_level as string | null,
    }
    const username = kioskLoginIdentifier(student)

    // Skip learners whose derived username already belongs to another account, so we never collide.
    const { data: taken } = await admin
      .from('student_accounts')
      .select('student_id')
      .eq('username', username)
      .maybeSingle()
    if (taken) continue

    const pin = deriveLearnerPinHint(student, access.schoolId)

    const created = await admin.auth.admin.createUser({
      email: usernameToEmail(username),
      password: studentSecretToPassword(pin),
      email_confirm: true,
      app_metadata: { role: 'student' },
    })
    if (created.error || !created.data.user) continue

    const { error } = await admin.from('student_accounts').insert({
      student_id: student.id,
      user_id: created.data.user.id,
      school_id: access.schoolId,
      username,
      pin,
      created_by: access.user.id,
    })
    if (error) {
      await admin.auth.admin.deleteUser(created.data.user.id)
      continue
    }
    count += 1
  }

  return NextResponse.json({ count })
}
