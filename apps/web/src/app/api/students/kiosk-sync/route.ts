import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAnnouncer } from '@/lib/auth/operator'
import { KIOSK_PIN_ACCOUNT_ROLE, usernameToEmail, studentSecretToPassword } from '@/lib/kiosk-pin-accounts'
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
        .or('admission_status.eq.admitted,status.eq.active'),
      admin.from('student_accounts').select('student_id').eq('school_id', access.schoolId),
    ])
  if (studentsError || accountsError) return fail('The learners could not be loaded.', 503)

  const hasAccount = new Set((accounts ?? []).map((a) => a.student_id as string))
  // Mirror the single-student route: a login opens only once the admission fee clears.
  const needLogin = (students ?? []).filter(
    (s) =>
      s.admission_status !== 'pending_payment' &&
      (s.admission_status === 'admitted' || s.status === 'active') &&
      !hasAccount.has(s.id as string),
  )

  const { autoProvisionStudentAccount } = await import('@/lib/kiosk-pin-accounts-server')

  let count = 0
  for (const row of needLogin) {
    const student: KioskStudent = {
      id: row.id as string,
      first_name: row.first_name as string | null,
      last_name: row.last_name as string | null,
      grade_level: row.grade_level as string | null,
    }
    const username = kioskLoginIdentifier(student)

    // Check if preferred kiosk username is available
    const { data: taken } = await admin
      .from('student_accounts')
      .select('student_id')
      .eq('username', username)
      .maybeSingle()

    if (!taken) {
      const pin = deriveLearnerPinHint(student, access.schoolId)

      const created = await admin.auth.admin.createUser({
        email: usernameToEmail(username),
        password: studentSecretToPassword(pin),
        email_confirm: true,
        app_metadata: { role: KIOSK_PIN_ACCOUNT_ROLE, school_id: access.schoolId },
      })
      if (!created.error && created.data.user) {
        const { error } = await admin.from('student_accounts').insert({
          student_id: student.id,
          user_id: created.data.user.id,
          school_id: access.schoolId,
          username,
          pin,
          created_by: access.user.id,
        })
        if (!error) {
          count += 1
          continue
        }
        await admin.auth.admin.deleteUser(created.data.user.id)
      }
    }

    // Failsafe auto-provisioning: handles username collisions, retries, and clean rollbacks
    const provisioned = await autoProvisionStudentAccount(admin, {
      studentId: student.id,
      schoolId: access.schoolId,
      firstName: String(student.first_name ?? ''),
      lastName: String(student.last_name ?? ''),
      createdBy: access.user.id,
    }).catch((err) => {
      console.error('[kiosk-sync] Auto-provision fallback error:', err)
      return null
    })
    if (provisioned && provisioned.ok) {
      count += 1
    }
  }

  return NextResponse.json({ count })
}
