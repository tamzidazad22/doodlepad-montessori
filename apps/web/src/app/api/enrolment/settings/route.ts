import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import {
  getSchoolEnrolmentSettings,
  updateSchoolEnrolmentSettings,
} from '@/lib/enrolment-settings-server'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Fetches school enrollment settings (custom intake questions + auto-packet configuration). */
export async function GET() {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)

  try {
    const admin = createAdminClient()
    const settings = await getSchoolEnrolmentSettings(admin, access.schoolId)
    return NextResponse.json({ settings })
  } catch {
    return fail('School enrollment settings could not be loaded.', 500)
  }
}

/** Updates custom intake questions and auto-packet configuration. */
export async function PATCH(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)

  const body = await req.json().catch(() => ({}))
  const admin = createAdminClient()

  try {
    const settings = await updateSchoolEnrolmentSettings(admin, access.schoolId, body)
    return NextResponse.json({ settings })
  } catch {
    return fail('Failed to update enrollment settings.', 500)
  }
}
