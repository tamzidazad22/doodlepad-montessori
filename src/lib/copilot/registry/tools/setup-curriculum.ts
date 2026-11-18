// Write tool: one-click starter curriculum (subject + plan + opening activity).
// Ported from the execute route's `setup_curriculum` case. Operator only.
import { z } from 'zod'
import { defineTool } from '../define-tool'
import { buildSetupCurriculumCard } from '@/lib/copilot/tools'
import type { ToolContext } from '@/lib/copilot/context'
import type { ToolRunResult } from './result'


export const MAX_UNITS = 12
const MAX_NAME = 120
const MAX_UNIT_TITLE = 160

const DEFAULT_UNITS = [
  'Unit 1: How Energy Shapes Power',
  'Unit 2: Ecosystems & Living Communities',
  'Unit 3: Scientific Investigation & Hands-on Mathematics',
]

const inputSchema = z.object({
  subjectName: z.string().max(MAX_NAME).optional().describe('Subject name, e.g. "Inquiry & Discovery". Defaults to "Inquiry & Discovery".'),
  planTitle: z.string().max(MAX_NAME).optional().describe('Title of the curriculum plan to create.'),
  unitTitles: z
    .array(z.string().max(MAX_UNIT_TITLE))
    .max(MAX_UNITS)
    .optional()
    .describe(`Titles of the plan units (up to ${MAX_UNITS}). Omit to use three starter units.`),
})

export type SetupCurriculumInput = z.infer<typeof inputSchema>

function fail(error: string, status = 400): ToolRunResult {
  return { ok: false, error, status }
}

export const setupCurriculumTool = defineTool<SetupCurriculumInput, ReturnType<typeof buildSetupCurriculumCard>, ToolRunResult, ToolContext>({
  name: 'setup_curriculum',
  description:
    'Propose creating a starter curriculum plan (a subject, a plan with thematic units, and an opening activity) so guides can schedule sessions. Shows a confirmation card; nothing is created until the operator confirms.',
  input: inputSchema,
  roles: ['operator'],
  risk: 'low',
  kind: 'write',
  preview: (input, ctx) => buildSetupCurriculumCard(input, ctx.school),
  run: async (input, ctx) => {
    if (ctx.role !== 'operator') return fail('Only school operators can set up curriculum.', 403)
    const { admin, schoolId } = ctx

    // Re-validate: the payload round-trips through the client.
    const str = (value: unknown, fallback: string, max: number): string | null => {
      if (value === undefined || value === null || value === '') return fallback
      if (typeof value !== 'string') return null
      const trimmed = value.trim()
      if (!trimmed) return fallback
      return trimmed.length > max ? null : trimmed
    }
    const subjectName = str(input.subjectName, 'Inquiry & Discovery', MAX_NAME)
    const planTitle = str(input.planTitle, 'Microschool Core Curriculum', MAX_NAME)
    if (!subjectName || !planTitle) return fail('Subject and plan names must be short text.')

    let unitTitles: string[] = DEFAULT_UNITS
    if (input.unitTitles !== undefined) {
      if (!Array.isArray(input.unitTitles)) return fail('Unit titles must be a list.')
      if (input.unitTitles.length > MAX_UNITS) return fail(`Use at most ${MAX_UNITS} units.`)
      const cleaned: string[] = []
      for (const raw of input.unitTitles as unknown[]) {
        if (typeof raw !== 'string') return fail('Unit titles must be text.')
        const title = raw.trim()
        if (title.length > MAX_UNIT_TITLE) return fail('A unit title is too long.')
        if (title) cleaned.push(title)
      }
      if (cleaned.length > 0) unitTitles = cleaned
    }

    // 1. Create or retrieve subject
    let subjectId = ''
    const { data: existingSubject } = await admin
      .from('curriculum_subjects')
      .select('id')
      .eq('school_id', schoolId)
      .eq('name', subjectName)
      .maybeSingle()

    if (existingSubject) {
      subjectId = existingSubject.id
    } else {
      const { data: newSubject, error: subError } = await admin
        .from('curriculum_subjects')
        .insert({ school_id: schoolId, name: subjectName })
        .select('id')
        .maybeSingle()
      if (subError || !newSubject) throw new Error(`Failed to create subject: ${subError?.message ?? 'no row returned'}`)
      subjectId = newSubject.id
    }

    // 2. Create curriculum plan (find-before-insert so re-runs do not duplicate)
    const units = unitTitles.map((title) => ({
      title,
      goals: ['Develop foundational inquiry methods', 'Collaborate and reflect on findings'],
      resources: [{ title: 'Overview & Rubric', url: 'https://docs.doodlepad.ai' }],
    }))

    const { data: existingPlan } = await admin
      .from('curriculum_plans')
      .select('id')
      .eq('school_id', schoolId)
      .eq('subject_id', subjectId)
      .eq('title', planTitle)
      .maybeSingle()

    let planId: string
    let created = false
    let activityWarning = ''
    if (existingPlan) {
      planId = existingPlan.id
    } else {
      const { data: newPlan, error: planError } = await admin
        .from('curriculum_plans')
        .insert({
          school_id: schoolId,
          subject_id: subjectId,
          title: planTitle,
          source_type: 'school_created',
          source_name: 'Microschool Core Curriculum',
          source_url: '',
          overview: 'Interdisciplinary project-based curriculum designed for multi-age microschool groups.',
          goals: ['Empower curiosity', 'Mastery learning on 0-4 rubric', 'Community-based inquiry'],
          units,
          version: 1,
        })
        .select('id, title, units')
        .maybeSingle()
      if (planError || !newPlan) throw new Error(`Failed to create plan: ${planError?.message ?? 'no row returned'}`)
      planId = newPlan.id
      created = true

      // 3. Initial learning activity so teachers can schedule sessions immediately
      const { error: actError } = await admin.from('learning_activities').insert({
        school_id: schoolId,
        plan_id: planId,
        unit_index: 0,
        unit_title: unitTitles[0],
        title: 'Opening Inquiry: The Shape of Systems',
        instructions: 'Students explore how energy and resources flow through local environments, documenting findings.',
        goals: ['Develop foundational inquiry methods'],
        resources: [{ title: 'Inquiry Guide', url: 'https://docs.doodlepad.ai' }],
        materials: 'Notebooks, sketch paper, magnifying glasses',
        created_by: ctx.userId,
        archived: false,
        version: 1,
      })
      if (actError) {
        console.warn('Initial activity warning:', actError.message)
        activityWarning = actError.message
      }
    }

    return {
      ok: true,
      message: created
        ? activityWarning
          ? `Starter curriculum "${planTitle}" was created with ${units.length} units, but the starter activity could not be added (${activityWarning}). Add an activity from the curriculum page.`
          : `Starter curriculum "${planTitle}" created with ${units.length} units and an initial inquiry activity.`
        : `Curriculum "${planTitle}" already exists, so nothing new was created.`,
      href: '/sessions',
      label: 'Go to Sessions →',
      planId,
    }
  },
})
