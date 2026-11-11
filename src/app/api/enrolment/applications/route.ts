import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { listApplications } from '@/lib/enrolment-review-server'

/** Every application to the operator's school, newest first. */
export async function GET() {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })
  try {
    return NextResponse.json({ applications: await listApplications(createAdminClient(), access.schoolId) })
  } catch {
    return NextResponse.json({ error: 'Applications could not be loaded.' }, { status: 503 })
  }
}
