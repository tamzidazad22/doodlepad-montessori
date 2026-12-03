import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { usernameToEmail, studentSecretToPassword } from '@/lib/auth/student-login'
import { deriveLearnerPinHint, getSchoolIdFromNumericCode } from '@/lib/kiosk-badges'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const code = typeof body.code === 'string' ? body.code.trim() : ''

  if (!/^\d{4,6}$/.test(code)) {
    return fail('Enter your 4-digit secret code.', 400)
  }

  const admin = createAdminClient()

  // Fast path: look up by cached pin column.
  const { data: byPin } = await admin
    .from('student_accounts')
    .select('student_id, username, school_id')
    .eq('pin', code)
    .limit(1)
    .maybeSingle()

  if (byPin) {
    return NextResponse.json({
      ok: true,
      username: byPin.username,
      email: usernameToEmail(byPin.username),
      password: studentSecretToPassword(code),
    })
  }

  // If 6 digits and not found directly by pin = code, check for legacy 4-digit account
  // matching prefix's school_id and pin4.
  if (code.length === 6) {
    const prefix = code.slice(0, 2)
    const pin4 = code.slice(2)
    const schoolId = getSchoolIdFromNumericCode(prefix)
    if (schoolId) {
      const { data: legacyAcc } = await admin
        .from('student_accounts')
        .select('student_id, username, user_id, school_id')
        .eq('school_id', schoolId)
        .eq('pin', pin4)
        .limit(1)
        .maybeSingle()

      if (legacyAcc) {
        await admin
          .from('student_accounts')
          .update({ pin: code })
          .eq('student_id', legacyAcc.student_id)

        if (legacyAcc.user_id && admin.auth?.admin?.updateUserById) {
          await admin.auth.admin.updateUserById(legacyAcc.user_id as string, {
            password: studentSecretToPassword(code),
          })
        }

        return NextResponse.json({
          ok: true,
          username: legacyAcc.username,
          email: usernameToEmail(legacyAcc.username as string),
          password: studentSecretToPassword(code),
        })
      }
    }
  }

  // Fallback: derive PIN hint for accounts that predate the pin column backfill.
  const { data: unpinned } = await admin
    .from('student_accounts')
    .select('student_id, username, school_id, user_id')
    .is('pin', null)

  if (unpinned && unpinned.length > 0) {
    const studentIds = unpinned.map((a) => a.student_id as string)
    const { data: students } = await admin
      .from('students')
      .select('id, first_name, last_name')
      .in('id', studentIds)

    if (students) {
      const studentMap = new Map(students.map((s) => [s.id as string, s]))
      for (const acc of unpinned) {
        const s = studentMap.get(acc.student_id as string)
        if (!s) continue
        const hintWithSchool = deriveLearnerPinHint(
          {
            id: acc.student_id as string,
            first_name: s.first_name as string | null,
            last_name: s.last_name as string | null,
            username: acc.username as string,
          },
          acc.school_id as string | null,
        )
        const hintDefault = deriveLearnerPinHint({
          id: acc.student_id as string,
          first_name: s.first_name as string | null,
          last_name: s.last_name as string | null,
          username: acc.username as string,
        })
        if (hintWithSchool === code || hintDefault === code || hintWithSchool.slice(2) === code) {
          const pinToStore = code.length === 6 ? code : hintWithSchool
          // Backfill pin for future fast lookups.
          await admin
            .from('student_accounts')
            .update({ pin: pinToStore })
            .eq('student_id', acc.student_id)

          if (acc.user_id && admin.auth?.admin?.updateUserById) {
            await admin.auth.admin.updateUserById(acc.user_id as string, {
              password: studentSecretToPassword(pinToStore),
            })
          }

          return NextResponse.json({
            ok: true,
            username: acc.username,
            email: usernameToEmail(acc.username as string),
            password: studentSecretToPassword(code),
          })
        }
      }
    }
  }

  return fail("That code didn't work. Try your code again.", 404)
}
