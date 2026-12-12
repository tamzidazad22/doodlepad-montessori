import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { usernameToEmail, studentSecretToPassword } from '@/lib/auth/student-login'
import { deriveLearnerPinHint, lookupSchoolIdFromNumericCode } from '@/lib/kiosk-badges'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })
const notFound = () => fail("That code didn't work. Try your code again.", 404)

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const code = typeof body.code === 'string' ? body.code.trim() : ''

  if (!/^\d{6}$/.test(code)) {
    return fail(
      'Student login code must be a 6-digit numeric code (2-digit school code + 4-digit PIN).',
      400,
    )
  }

  const prefix = code.slice(0, 2)
  const pin4 = code.slice(2)

  const admin = createAdminClient()
  const schoolId = await lookupSchoolIdFromNumericCode(prefix, admin)

  // Every failure after validation returns the same response, so the endpoint
  // never reveals which step failed.
  if (!schoolId) return notFound()

  // Fast path: exact 6-digit PIN, strictly scoped to the school from the prefix.
  let { data: acc } = await admin
    .from('student_accounts')
    .select('student_id, username, user_id, school_id, pin')
    .eq('school_id', schoolId)
    .eq('pin', code)
    .limit(1)
    .maybeSingle()

  // The student typed the exact stored PIN, so re-syncing the auth password
  // to it is safe if the two have drifted apart.
  const matchedStoredPin = Boolean(acc)

  // If not found directly by 6-digit pin, check for legacy 4-digit pin in the same school
  if (!acc) {
    const { data: legacyAcc } = await admin
      .from('student_accounts')
      .select('student_id, username, user_id, school_id, pin')
      .eq('school_id', schoolId)
      .eq('pin', pin4)
      .limit(1)
      .maybeSingle()

    if (legacyAcc) {
      acc = legacyAcc
      await admin
        .from('student_accounts')
        .update({ pin: code })
        .eq('student_id', legacyAcc.student_id)

      if (legacyAcc.user_id && admin.auth?.admin?.updateUserById) {
        await admin.auth.admin.updateUserById(legacyAcc.user_id as string, {
          password: studentSecretToPassword(code),
        })
      }
    }
  }

  // Fallback: derive PIN hint for unpinned accounts in this school
  if (!acc) {
    const { data: unpinned } = await admin
      .from('student_accounts')
      .select('student_id, username, user_id, school_id, pin')
      .eq('school_id', schoolId)
      .is('pin', null)

    if (unpinned && unpinned.length > 0) {
      const studentIds = unpinned.map((a) => a.student_id as string)
      const { data: students } = await admin
        .from('students')
        .select('id, first_name, last_name')
        .in('id', studentIds)

      if (students) {
        const studentMap = new Map(students.map((s) => [s.id as string, s]))
        for (const candidate of unpinned) {
          const s = studentMap.get(candidate.student_id as string)
          if (!s) continue
          const hintWithSchool = deriveLearnerPinHint(
            {
              id: candidate.student_id as string,
              first_name: s.first_name as string | null,
              last_name: s.last_name as string | null,
              username: candidate.username as string,
            },
            candidate.school_id as string | null,
          )
          if (hintWithSchool === code) {
            acc = { ...candidate, pin: code }
            await admin
              .from('student_accounts')
              .update({ pin: code })
              .eq('student_id', candidate.student_id)

            if (candidate.user_id && admin.auth?.admin?.updateUserById) {
              await admin.auth.admin.updateUserById(candidate.user_id as string, {
                password: studentSecretToPassword(code),
              })
            }
            break
          }
        }
      }
    }
  }

  if (!acc || !acc.username) return notFound()

  const email = usernameToEmail(acc.username as string)
  const password = studentSecretToPassword(code)

  let session: { access_token: string; refresh_token: string } | null = null
  try {
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    const signIn = async () => {
      const { data: authData } = await supabase.auth.signInWithPassword({ email, password })
      return authData?.session
        ? {
            access_token: authData.session.access_token,
            refresh_token: authData.session.refresh_token,
          }
        : null
    }

    session = await signIn()

    if (!session && matchedStoredPin && acc.user_id && admin.auth?.admin?.updateUserById) {
      const { error: resyncError } = await admin.auth.admin.updateUserById(acc.user_id as string, {
        password,
      })
      if (!resyncError) session = await signIn()
    }
  } catch {
    session = null
  }

  if (!session) return notFound()

  return NextResponse.json({
    ok: true,
    username: acc.username,
    email,
    session,
  })
}
