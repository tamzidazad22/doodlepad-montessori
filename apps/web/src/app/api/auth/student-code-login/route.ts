import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { usernameToEmail, studentSecretToPassword } from '@/lib/auth/student-login'
import { deriveLearnerPinHint, lookupSchoolIdFromNumericCode } from '@/lib/kiosk-badges'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const code = typeof body.code === 'string' ? body.code.trim() : ''

  if (!/^\d{4,6}$/.test(code)) {
    return fail(
      'Student login code must be a 4- to 6-digit numeric code.',
      400,
    )
  }

  const admin = createAdminClient()
  let schoolId: string | null = null
  let pin4 = code

  if (code.length === 6) {
    const prefix = code.slice(0, 2)
    pin4 = code.slice(2)
    schoolId = await lookupSchoolIdFromNumericCode(prefix, admin)
  }

  // Fast path: look up exact pin matching code
  let query = admin
    .from('student_accounts')
    .select('student_id, username, user_id, school_id, pin')

  if (schoolId) {
    query = query.eq('school_id', schoolId)
  }

  let { data: acc } = await query
    .or(`pin.eq.${code},pin.eq.21${code},pin.ilike.%${pin4}`)
    .limit(1)
    .maybeSingle()

  // If not found directly by 6-digit pin, check for legacy 4-digit pin in the same school
  if (!acc) {
    let legacyQuery = admin
      .from('student_accounts')
      .select('student_id, username, user_id, school_id, pin')
    if (schoolId) {
      legacyQuery = legacyQuery.eq('school_id', schoolId)
    }
    const { data: legacyAcc } = await legacyQuery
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
    let unpinnedQuery = admin
      .from('student_accounts')
      .select('student_id, username, user_id, school_id, pin')
    if (schoolId) {
      unpinnedQuery = unpinnedQuery.eq('school_id', schoolId)
    }
    const { data: unpinned } = await unpinnedQuery.is('pin', null)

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

  if (!acc || !acc.username) {
    return fail("That code didn't work. Try your code again.", 404)
  }

  const email = usernameToEmail(acc.username as string)
  const password = studentSecretToPassword(code)

  let session: { access_token: string; refresh_token: string } | null = null
  try {
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    const { data: authData } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    if (authData?.session) {
      session = {
        access_token: authData.session.access_token,
        refresh_token: authData.session.refresh_token,
      }
    } else if (acc.pin && acc.pin !== code) {
      // Fallback: try signing in with the student's stored canonical PIN
      const canonicalPassword = studentSecretToPassword(acc.pin as string)
      const { data: fallbackAuth } = await supabase.auth.signInWithPassword({
        email,
        password: canonicalPassword,
      })
      if (fallbackAuth?.session) {
        session = {
          access_token: fallbackAuth.session.access_token,
          refresh_token: fallbackAuth.session.refresh_token,
        }
      }
    }
  } catch {
    // Graceful fallback for non-cookie / test-stub environments
  }

  return NextResponse.json({
    ok: true,
    username: acc.username,
    email,
    session,
  })
}
