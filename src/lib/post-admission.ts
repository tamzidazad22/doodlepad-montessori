/**
 * Post-Admission Onboarding Engine (Epic 6.3)
 *
 * Automated 1-click provisioning for newly approved enrolment applicants:
 * 1. Checks existing school forms and idempotently inserts any missing starter
 *    templates (Medical/Emergency, Field Trip Waiver, Media Release, Voucher Authorization).
 * 2. Posts a warm welcome announcement directing the family to /parents forms & portal.
 * 3. Provides pure planners and Supabase-orchestrated executors.
 */

import { STARTER_FORM_TEMPLATES, type StarterFormTemplate } from '@/lib/form-templates'

export interface PostAdmissionParams {
  schoolId: string
  applicantName: string
  familyName?: string
  parentEmail?: string
  gradeLabel?: string
  baseMonthlyTuitionCents?: number
  currency?: string
  actorId?: string
  templateIds?: string[]
}

export interface PostAdmissionSummary {
  formsProvisioned: number
  totalStarterForms: number
  welcomePosted: boolean
  stepsCompleted: string[]
}

export interface PostAdmissionPlan {
  missingForms: StarterFormTemplate[]
  existingFormTitles: string[]
  welcomeAnnouncement: {
    title: string
    body: string
    audience: 'parents' | 'all'
  }
}

/**
 * Pure planner that computes which starter forms need to be created and prepares
 * the welcome announcement without making any network or database calls.
 */
export function planPostAdmissionOnboarding(
  params: PostAdmissionParams,
  existingForms: Array<{ title: string }> = [],
): PostAdmissionPlan {
  const applicantName = (params.applicantName || '').trim() || 'New Student'
  const familyName = (params.familyName || '').trim() || applicantName
  const gradeLabel = (params.gradeLabel || '').trim() || 'Classroom Studio'

  const existingTitles = new Set(
    existingForms.map((f) => (f.title || '').trim().toLowerCase()),
  )

  const templatesToUse = params.templateIds && params.templateIds.length > 0
    ? STARTER_FORM_TEMPLATES.filter((tpl) => params.templateIds!.includes(tpl.id))
    : STARTER_FORM_TEMPLATES

  const missingForms = templatesToUse.filter(
    (tpl) => !existingTitles.has(tpl.title.trim().toLowerCase()),
  )

  const welcomeAnnouncement = {
    title: `Welcome to the School Family, ${applicantName}! (Onboarding Checklist)`,
    body: `We are thrilled to welcome ${applicantName} and the ${familyName} family to our microschool community in ${gradeLabel}!\n\nPlease visit your Parent Portal at /parents to complete your starter paperwork (Medical/Emergency, Field Trip Waiver, Media Release, and State Voucher Authorization) and explore your learner's mastery portal.`,
    audience: 'parents' as const,
  }

  return {
    missingForms,
    existingFormTitles: Array.from(existingTitles),
    welcomeAnnouncement,
  }
}

/**
 * Validates post-admission parameters. Returns an error message or null if valid.
 */
export function validatePostAdmissionParams(params: Partial<PostAdmissionParams>): string | null {
  if (!params.schoolId || typeof params.schoolId !== 'string' || !params.schoolId.trim()) {
    return 'School ID is required for post-admission onboarding.'
  }
  if (!params.applicantName || typeof params.applicantName !== 'string' || !params.applicantName.trim()) {
    return 'Applicant name is required for post-admission onboarding.'
  }
  return null
}

/**
 * Orchestrates post-admission provisioning against Supabase:
 * - Checks existing forms for `schoolId`
 * - Idempotently inserts any missing starter forms from `STARTER_FORM_TEMPLATES`
 * - Posts a warm welcome packet announcement to `announcements`
 * - Returns structured summary
 */
export async function executePostAdmissionOnboarding(
  supabaseAdmin: any,
  params: PostAdmissionParams,
): Promise<PostAdmissionSummary> {
  const validationError = validatePostAdmissionParams(params)
  if (validationError) {
    throw new Error(validationError)
  }

  const applicantName = params.applicantName.trim()

  // 1. Check existing forms
  const { data: existingForms, error: formsError } = await supabaseAdmin
    .from('forms')
    .select('id, title')
    .eq('school_id', params.schoolId)

  if (formsError) {
    throw new Error(`Failed to load school forms: ${formsError.message}`)
  }

  const plan = planPostAdmissionOnboarding(params, existingForms || [])

  // 2. Idempotently insert missing starter forms
  let formsProvisioned = 0
  if (plan.missingForms.length > 0) {
    const rows = plan.missingForms.map((tpl) => ({
      school_id: params.schoolId,
      title: tpl.title,
      description: tpl.description,
      fields: tpl.fields,
      audience: 'parents',
      status: 'published',
      created_by: params.actorId || null,
    }))

    const { data: inserted, error: insertError } = await supabaseAdmin
      .from('forms')
      .insert(rows)
      .select('id')

    if (insertError) {
      throw new Error(`Failed to provision starter forms: ${insertError.message}`)
    }
    formsProvisioned = inserted?.length ?? plan.missingForms.length
  }

  // 3. Post welcome announcement idempotently
  const { data: existingAnnouncements } = await supabaseAdmin
    .from('announcements')
    .select('id, title')
    .eq('school_id', params.schoolId)

  const welcomeAlreadyExists = (existingAnnouncements || []).some((ann: { title?: string }) =>
    ann.title?.includes(applicantName),
  )

  let welcomePosted = welcomeAlreadyExists
  if (!welcomeAlreadyExists) {
    const { error: annError } = await supabaseAdmin.from('announcements').insert({
      school_id: params.schoolId,
      title: plan.welcomeAnnouncement.title,
      body: plan.welcomeAnnouncement.body,
      audience: plan.welcomeAnnouncement.audience,
      is_pinned: true,
    })

    if (annError) {
      throw new Error(`Failed to post welcome announcement: ${annError.message}`)
    }
    welcomePosted = true
  }

  const stepsCompleted: string[] = []
  if (formsProvisioned > 0) {
    stepsCompleted.push(`Provisioned ${formsProvisioned} starter forms`)
  } else {
    stepsCompleted.push(`All ${STARTER_FORM_TEMPLATES.length} starter forms already present`)
  }

  if (welcomePosted) {
    stepsCompleted.push(
      welcomeAlreadyExists
        ? `Welcome announcement for ${applicantName} already on record`
        : `Posted welcome announcement for ${applicantName}`,
    )
  }

  return {
    formsProvisioned,
    totalStarterForms: STARTER_FORM_TEMPLATES.length,
    welcomePosted,
    stepsCompleted,
  }
}
