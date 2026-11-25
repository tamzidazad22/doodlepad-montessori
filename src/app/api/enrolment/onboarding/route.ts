import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { executePostAdmissionOnboarding } from '@/lib/post-admission'
import { getSchoolEnrolmentSettings } from '@/lib/enrolment-settings-server'

/**
 * 1-Click Post-Admission Provisioning Endpoint (Epic 6.3)
 *
 * Operators call this to provision starter forms and post a welcome packet announcement
 * for newly approved enrollment applicants.
 */
export async function POST(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const body = await req.json().catch(() => ({}))
  const applicantName = String(body.applicantName || '').trim()
  if (!applicantName) {
    return NextResponse.json({ error: 'Applicant name is required.' }, { status: 400 })
  }

  const admin = createAdminClient()
  try {
    const settings = await getSchoolEnrolmentSettings(admin, access.schoolId)
    const templateIds = Array.isArray(body.templateIds) && body.templateIds.length > 0
      ? body.templateIds
      : settings.auto_packet_templates

    const summary = await executePostAdmissionOnboarding(admin, {
      schoolId: access.schoolId,
      applicantName,
      familyName: body.familyName ? String(body.familyName).trim() : undefined,
      parentEmail: body.parentEmail ? String(body.parentEmail).trim().toLowerCase() : undefined,
      gradeLabel: body.gradeLabel ? String(body.gradeLabel).trim() : undefined,
      baseMonthlyTuitionCents: body.baseMonthlyTuitionCents ? Number(body.baseMonthlyTuitionCents) : undefined,
      currency: body.currency ? String(body.currency).toUpperCase() : 'USD',
      actorId: access.user.id,
      templateIds,
    })

    return NextResponse.json({ ok: true, summary })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to provision onboarding.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
