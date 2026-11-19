// Write tool: conversational school setup (name, tuition, lead guide, starter
// curriculum, studio cohorts). Ported from the execute route's
// `setup_school_suite` case. Operator only.
//
// Cohorts are written through getClassesContext (the user-scoped client the classes API
// uses) and validateClass, exactly like create_class: the school_classes trigger only
// accepts the school owner (auth.uid()), which the service-role client does not have.
// Every other table here is written with `ctx.admin`, always scoped with school_id.
import { z } from 'zod'
import { defineTool } from '../define-tool'
import { buildSetupSchoolSuiteCard } from '@/lib/copilot/tools'
import { findAuthUserByEmail } from '@/lib/staff'
import { validateClass } from '@/lib/classes'
import { getClassesContext } from '@/lib/classes-server'
import { classSaveError } from '@/lib/copilot/configure'
import type { SetupSchoolSuiteParams } from '@/lib/copilot/tools'
import type { ToolContext } from '@/lib/copilot/context'
import type { ToolRunResult } from './result'


export const MAX_COHORTS = 12
const MAX_NAME = 120
const MAX_SHORT = 80
const MAX_TUITION = 1_000_000
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const cohortSchema = z.object({
  name: z.string().max(MAX_SHORT),
  ageRange: z.string().max(MAX_SHORT).optional(),
  description: z.string().max(300).optional(),
})

const inputSchema = z.object({
  schoolName: z.string().max(MAX_NAME).optional().describe('New school name. Omit to keep the current name.'),
  philosophy: z.string().max(MAX_SHORT).optional().describe('Educational philosophy, e.g. Montessori, STEM, Forest, Classical. Defaults to "Inquiry & Discovery".'),
  cohorts: z
    .array(z.union([z.string().max(MAX_SHORT), cohortSchema]))
    .max(MAX_COHORTS)
    .optional()
    .describe(`Studio cohorts to create (up to ${MAX_COHORTS}): names, or objects with name, ageRange and description.`),
  leadTeacherName: z.string().max(MAX_SHORT).optional().describe('Name of the lead guide to invite.'),
  leadTeacherEmail: z.string().email().max(254).optional().describe('Email of the lead guide to invite.'),
  monthlyTuition: z.number().positive().max(MAX_TUITION).optional().describe('Monthly tuition rate in the school currency.'),
  curriculumTrack: z.string().max(MAX_NAME).optional().describe('Title of the starter curriculum plan.'),
})

export type SetupSchoolSuiteInput = z.infer<typeof inputSchema>

function fail(error: string, status = 400): ToolRunResult {
  return { ok: false, error, status }
}

type Cohort = { name: string; ageRange?: string }

export const setupSchoolSuiteTool = defineTool<SetupSchoolSuiteInput, ReturnType<typeof buildSetupSchoolSuiteCard>, ToolRunResult, ToolContext>({
  name: 'setup_school_suite',
  description:
    'Propose a full school setup: rename the school, set monthly tuition, invite a lead guide, create a starter curriculum, and create studio cohorts. Shows a confirmation card; nothing changes until the operator confirms.',
  input: inputSchema,
  roles: ['operator'],
  risk: 'high',
  kind: 'write',
  // The builder handles mixed string/object cohort lists at runtime; its type is stricter.
  preview: (input, ctx) => buildSetupSchoolSuiteCard(input as SetupSchoolSuiteParams, ctx.school),
  run: async (input, ctx) => {
    if (ctx.role !== 'operator') return fail('Only school operators can configure school setup.', 403)
    const { admin, schoolId } = ctx

    // ---- Re-validate everything (payload round-trips through the client) ----
    const optStr = (value: unknown, max: number): string | null | undefined => {
      if (value === undefined || value === null) return undefined
      if (typeof value !== 'string') return null
      const trimmed = value.trim()
      if (trimmed.length > max) return null
      return trimmed
    }
    const schoolNameRaw = optStr(input.schoolName, MAX_NAME)
    const philosophyRaw = optStr(input.philosophy, MAX_SHORT)
    const leadNameRaw = optStr(input.leadTeacherName, MAX_SHORT)
    const emailRaw = optStr(input.leadTeacherEmail, 254)
    const trackRaw = optStr(input.curriculumTrack, MAX_NAME)
    if ([schoolNameRaw, philosophyRaw, leadNameRaw, emailRaw, trackRaw].some((v) => v === null)) {
      return fail('One of the setup fields is not valid text.')
    }

    const schoolName = schoolNameRaw || ''
    const philosophy = philosophyRaw || 'Inquiry & Discovery'
    const leadTeacherName = leadNameRaw || ''
    const leadTeacherEmail = (emailRaw || '').toLowerCase()
    if (leadTeacherEmail && !EMAIL_RE.test(leadTeacherEmail)) return fail('The lead guide email address is not valid.')
    const curriculumTrack = trackRaw || `${philosophy} Core Framework`

    let monthlyTuition: number | undefined
    if (input.monthlyTuition !== undefined && input.monthlyTuition !== null) {
      const t = input.monthlyTuition as unknown
      if (typeof t !== 'number' || !Number.isFinite(t) || t <= 0 || t > MAX_TUITION) {
        return fail('Monthly tuition must be a positive number.')
      }
      monthlyTuition = t
    }

    const rawCohorts: unknown[] = input.cohorts === undefined ? [] : (input.cohorts as unknown[])
    if (!Array.isArray(rawCohorts)) return fail('Cohorts must be a list.')
    if (rawCohorts.length > MAX_COHORTS) return fail(`Use at most ${MAX_COHORTS} cohorts.`)
    let cohortList: Cohort[] = []
    for (const c of rawCohorts) {
      if (typeof c === 'string') {
        if (c.trim().length > MAX_SHORT) return fail('A cohort name is too long.')
        cohortList.push({ name: c.trim() || 'Studio Cohort' })
      } else if (c && typeof c === 'object') {
        const name = optStr((c as { name?: unknown }).name, MAX_SHORT)
        const ageRange = optStr((c as { ageRange?: unknown }).ageRange, MAX_SHORT)
        if (name === null || ageRange === null) return fail('A cohort has invalid text.')
        cohortList.push({ name: name || 'Studio Cohort', ageRange: ageRange || undefined })
      } else {
        return fail('Each cohort must be a name or an object.')
      }
    }
    if (cohortList.length === 0) {
      cohortList = [
        { name: 'Primary Studio', ageRange: 'Ages 3–6' },
        { name: 'Elementary Studio', ageRange: 'Ages 6–12' },
      ]
    }

    // Cohorts need the user-scoped classes client. Resolve it before any write so a
    // mismatch refuses the whole setup instead of leaving it half done.
    const classes = await getClassesContext()
    if ('error' in classes) return fail(classes.error ?? 'We could not load your school. Try again.', classes.status ?? 503)
    if (classes.schoolId !== schoolId) return fail('Only the school owner can set up classes.', 403)

    // 1. Update school name and tuition if provided
    const schoolUpdates: Record<string, unknown> = {}
    if (schoolName) schoolUpdates.name = schoolName
    if (monthlyTuition) schoolUpdates.monthly_fee = monthlyTuition
    if (Object.keys(schoolUpdates).length > 0) {
      await admin.from('schools').update(schoolUpdates).eq('id', schoolId)
    }

    // 2. Ensure lead teacher / staff member exists
    let leadGuideId = ''
    if (leadTeacherEmail) {
      const { data: matchedStaff } = await admin
        .from('staff_members')
        .select('id')
        .eq('school_id', schoolId)
        .eq('email', leadTeacherEmail)
        .maybeSingle()
      if (matchedStaff) {
        leadGuideId = matchedStaff.id
      } else {
        const authUser = await findAuthUserByEmail(leadTeacherEmail)
        const { data: newStaff } = await admin
          .from('staff_members')
          .insert({
            school_id: schoolId,
            user_id: authUser?.id || null,
            name: leadTeacherName || 'Lead Guide',
            email: leadTeacherEmail,
            role: 'teacher_guide',
            status: authUser ? 'active' : 'invited',
          })
          .select('id')
          .maybeSingle()
        if (newStaff) leadGuideId = newStaff.id
      }
    }

    if (!leadGuideId) {
      const { data: existingStaff } = await admin
        .from('staff_members')
        .select('id')
        .eq('school_id', schoolId)
        .eq('role', 'teacher_guide')
        .limit(1)
        .maybeSingle()
      if (existingStaff) {
        leadGuideId = existingStaff.id
      } else {
        const user = ctx.user
        const { data: founderStaff } = await admin
          .from('staff_members')
          .insert({
            school_id: schoolId,
            user_id: ctx.userId,
            name: (user?.user_metadata?.full_name as string) || (user?.email ? user.email.split('@')[0] : 'Lead Guide'),
            email: user?.email || 'guide@microschool.org',
            role: 'teacher_guide',
            status: 'active',
          })
          .select('id')
          .maybeSingle()
        if (founderStaff) leadGuideId = founderStaff.id
      }
    }

    // 3. Initialize starter curriculum plan
    let subjectId = ''
    const { data: existingSubject } = await admin
      .from('curriculum_subjects')
      .select('id')
      .eq('school_id', schoolId)
      .eq('name', philosophy)
      .maybeSingle()

    if (existingSubject) {
      subjectId = existingSubject.id
    } else {
      const { data: newSubject } = await admin
        .from('curriculum_subjects')
        .insert({ school_id: schoolId, name: philosophy })
        .select('id')
        .maybeSingle()
      if (newSubject) subjectId = newSubject.id
    }

    let planId = ''
    let activityWarning = ''
    const { data: existingPlan } = await admin
      .from('curriculum_plans')
      .select('id')
      .eq('school_id', schoolId)
      .eq('title', curriculumTrack)
      .maybeSingle()

    if (existingPlan) {
      planId = existingPlan.id
    } else {
      const units = [
        {
          title: 'Unit 1: Thematic Foundations & Inquiry',
          goals: ['Develop foundational inquiry methods', 'Collaborate and reflect on findings'],
          resources: [{ title: 'Overview & Rubric', url: 'https://docs.doodlepad.ai' }],
        },
        {
          title: 'Unit 2: Hands-On Studio Projects & Discovery',
          goals: ['Apply inquiry principles to real-world challenges', 'Peer critique and iterative design'],
          resources: [{ title: 'Studio Project Framework', url: 'https://docs.doodlepad.ai' }],
        },
        {
          title: 'Unit 3: Community Exhibition & Mastery Review',
          goals: ['Demonstrate mastery on 0-4 rubric', 'Document and present portfolio achievements'],
          resources: [{ title: 'Exhibition Guide', url: 'https://docs.doodlepad.ai' }],
        },
      ]

      const { data: newPlan } = await admin
        .from('curriculum_plans')
        .insert({
          school_id: schoolId,
          subject_id: subjectId,
          title: curriculumTrack,
          source_type: 'school_created',
          source_name: `${philosophy} Framework`,
          source_url: '',
          overview: `Interdisciplinary ${philosophy} curriculum designed for multi-age microschool studios.`,
          goals: ['Empower curiosity', 'Mastery learning on 0-4 rubric', 'Community-based inquiry'],
          units,
          version: 1,
        })
        .select('id')
        .maybeSingle()

      if (newPlan) planId = newPlan.id

      if (planId) {
        const { error: actError } = await admin.from('learning_activities').insert({
          school_id: schoolId,
          plan_id: planId,
          unit_index: 0,
          unit_title: units[0].title,
          title: 'Studio Launch: Inquiry Exploration',
          instructions: 'Learners investigate real-world phenomena through observational sketching and guided experimentation.',
          goals: ['Develop foundational inquiry methods'],
          resources: [{ title: 'Inquiry Guide', url: 'https://docs.doodlepad.ai' }],
          materials: 'Notebooks, sketch paper, inquiry tools',
          created_by: ctx.userId,
          archived: false,
          version: 1,
        })
        if (actError) {
          console.warn('Initial activity warning:', actError.message)
          activityWarning = actError.message
        }
      }
    }

    // 4. Create classes/cohorts in school_classes (skip names that already exist)
    const guideIds = leadGuideId ? [leadGuideId] : []
    const assignments = planId ? [{ plan_id: planId, approach: 'together' as const, overrides: [] }] : []

    for (const cohort of cohortList) {
      const { data: existingClass, error: lookupErr } = await classes.db
        .from('school_classes')
        .select('id')
        .eq('school_id', schoolId)
        .eq('name', cohort.name)
        .maybeSingle()
      if (lookupErr) return fail('Your classes could not be checked. Please try again.', 503)
      if (existingClass) continue

      let draft
      try {
        draft = validateClass({
          name: cohort.name,
          grouping: 'mixed_age',
          grade_notes: cohort.ageRange || 'Multi-age learning studio',
          archived: false,
          student_ids: [],
          guide_ids: guideIds,
          assignments,
        })
      } catch (e) {
        return fail(e instanceof Error ? e.message : 'Check the cohort details.')
      }
      const { error: insErr } = await classes.db.from('school_classes').insert({ ...draft, school_id: schoolId })
      if (insErr) {
        const mapped = classSaveError(insErr)
        return fail(`Could not create cohort "${cohort.name}". ${mapped.error}`, mapped.status)
      }
    }

    // Update setup_class_count on schools
    await admin
      .from('schools')
      .update({ setup_class_count: Math.max(cohortList.length, 2) })
      .eq('id', schoolId)

    return {
      ok: true,
      message: `School "${schoolName || 'Microschool'}" successfully configured with ${cohortList.length} studio cohorts, ${philosophy} curriculum, and lead guide!${activityWarning ? ` The starter activity could not be added (${activityWarning}).` : ''}`,
      href: '/getting-started',
      label: 'View Setup Progress →',
    }
  },
})
