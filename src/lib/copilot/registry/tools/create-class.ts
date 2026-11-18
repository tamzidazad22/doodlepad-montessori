// Write tool: create a class (guides, students, curriculum plans). Operator only.
//
// Reuses the classes API pipeline: validateClass (@/lib/classes) builds the row, and the
// school_classes trigger builds the plan snapshots exactly as it does for the class form. The write
// goes through getClassesContext, the same user-scoped client the classes API uses, because that
// trigger only accepts the school owner (the service-role client has no auth.uid()).
import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ActionCard } from '@/lib/copilot/tools'
import type { PreviewResult } from '../types'
import type { ToolContext } from '@/lib/copilot/context'
import { validateClass } from '@/lib/classes'
import { getClassesContext } from '@/lib/classes-server'
import {
  activeClassNameTaken,
  checkClassGuides,
  checkClassPlans,
  checkClassStudents,
  classSaveError,
  joinNames,
  normalizeClassName,
  summarizeNames,
} from '@/lib/copilot/configure'
import { cleanName } from '@/lib/copilot/lookup'
import { toolFailure, type ToolRunResult } from './result'

export const MAX_CLASS_NAME = 80

export const createClassInput = z.object({
  name: z.string().min(1).max(MAX_CLASS_NAME).describe('Class name, 1 to 80 characters, e.g. "Sunflowers".'),
  grouping: z.enum(['same_age', 'mixed_age']).optional().describe('same_age or mixed_age. Defaults to same_age.'),
  gradeNotes: z.string().max(300).optional().describe('Optional grades or age range shown with the class, e.g. "Grades 1-3".'),
  guideIds: z.array(z.uuid()).max(10).optional().describe('staff_members ids of the guides (from list_staff). A class needs at least one guide.'),
  studentIds: z.array(z.uuid()).max(40).optional().describe('Student ids (from find_student_or_family) to place in the class.'),
  planIds: z.array(z.uuid()).max(5).optional().describe('Curriculum plan ids (from list_curriculum_plans) to assign so activities become schedulable. One plan per subject.'),
})
export type CreateClassInput = z.infer<typeof createClassInput>

const GROUPING_LABEL = { same_age: 'Same-age', mixed_age: 'Mixed-age' } as const
const NO_PLAN_NOTE = 'No activities will be schedulable until a curriculum plan is assigned.'

const uniq = (v: string[] | undefined) => [...new Set(v ?? [])]

export const createClassTool = defineTool<CreateClassInput, PreviewResult, ToolRunResult, ToolContext>({
  name: 'create_class',
  description:
    'Prepare a new class for the operator to confirm. Needs a name and at least one guide (id from list_staff); students (ids from find_student_or_family) and curriculum plans (ids from list_curriculum_plans) are optional. ' +
    'Without a curriculum plan, no activities can be scheduled for the class. Never invent ids.',
  input: createClassInput,
  roles: ['operator'],
  risk: 'low',
  kind: 'write',
  async preview(input, ctx) {
    if (ctx.role !== 'operator') return { reply: 'Only school operators can create classes.' }
    const name = normalizeClassName(input.name)
    if (!name) return { reply: 'What would you like to call the class?' }
    const guideIds = uniq(input.guideIds)
    const studentIds = uniq(input.studentIds)
    const planIds = uniq(input.planIds)
    if (guideIds.length === 0) {
      return { reply: `Who should be the guide for ${cleanName(name)}? I can look at your staff list if you tell me a name.` }
    }

    const taken = await activeClassNameTaken(ctx, name)
    if (taken === null) return { reply: 'I could not check your existing classes just now. Please try again in a moment.' }
    if (taken) {
      return { reply: `You already have an active class called ${cleanName(name)}. Pick a different name, or tell me if you meant to add students to it.` }
    }

    const guides = await checkClassGuides(ctx, guideIds)
    if (!guides.ok) return { reply: guides.reply }
    const students = await checkClassStudents(ctx, studentIds)
    if (!students.ok) return { reply: students.reply }
    const plans = await checkClassPlans(ctx, planIds)
    if (!plans.ok) return { reply: plans.reply }

    const grouping = input.grouping ?? 'same_age'
    const breakdown: NonNullable<ActionCard['breakdown']> = [
      { label: 'Class name', value: cleanName(name) },
      { label: 'Grouping', value: GROUPING_LABEL[grouping] },
    ]
    if (input.gradeNotes?.trim()) breakdown.push({ label: 'Grades', value: cleanName(input.gradeNotes) })
    breakdown.push({ label: 'Guides', value: joinNames(guides.value.map((g) => g.name)) })
    breakdown.push({
      label: 'Students',
      value: students.value.length ? `${students.value.length}: ${summarizeNames(students.value.map((s) => s.name))}` : 'None yet',
    })
    breakdown.push({
      label: 'Curriculum',
      value: plans.value.length ? plans.value.map((p) => p.title).join(', ') : `None. ${NO_PLAN_NOTE}`,
    })

    return {
      id: 'create_class',
      type: 'create_class',
      title: 'Create Class',
      summary: `Create ${cleanName(name)} with ${joinNames(guides.value.map((g) => g.name))}${students.value.length ? ` and ${students.value.length} student${students.value.length === 1 ? '' : 's'}` : ''}.${plans.value.length ? '' : ` ${NO_PLAN_NOTE}`}`,
      breakdown,
      confirmLabel: 'Create Class',
      payload: {
        name,
        grouping,
        gradeNotes: input.gradeNotes?.trim() || '',
        guideIds,
        studentIds,
        planIds,
      },
      successHref: '/classes',
      successLabel: 'View Classes →',
    }
  },
  async run(payload, ctx) {
    if (ctx.role !== 'operator') return toolFailure(403, 'Only school operators can create classes.')
    const parsed = createClassInput.safeParse(payload)
    if (!parsed.success) return toolFailure(400, 'Check the class details before creating it.')
    const input = parsed.data
    const name = normalizeClassName(input.name)
    const guideIds = uniq(input.guideIds)
    const studentIds = uniq(input.studentIds)
    const planIds = uniq(input.planIds)
    if (!name) return toolFailure(400, 'Enter a class name.')
    if (guideIds.length === 0) return toolFailure(400, 'Assign at least one guide to the class.')
    const taken = await activeClassNameTaken(ctx, name)
    if (taken === null) return toolFailure(503, 'Your classes could not be checked. Please try again.')
    if (taken) return toolFailure(409, 'A class with that name already exists. Choose another name.')

    // Everything is checked again against this school; the stored payload is not trusted.
    const guides = await checkClassGuides(ctx, guideIds)
    if (!guides.ok) return toolFailure(guides.status, guides.reply)
    const students = await checkClassStudents(ctx, studentIds)
    if (!students.ok) return toolFailure(students.status, students.reply)
    const plans = await checkClassPlans(ctx, planIds)
    if (!plans.ok) return toolFailure(plans.status, plans.reply)

    const context = await getClassesContext()
    if ('error' in context) return toolFailure(context.status ?? 503, context.error ?? 'We could not load your school. Try again.')
    if (context.schoolId !== ctx.schoolId) return toolFailure(403, 'Only the school owner can create classes.')

    let draft
    try {
      draft = validateClass({
        name,
        grouping: input.grouping ?? 'same_age',
        grade_notes: input.gradeNotes?.trim() || '',
        archived: false,
        student_ids: studentIds,
        guide_ids: guideIds,
        // The school_classes trigger fills in each plan snapshot, exactly as for the class form.
        assignments: planIds.map((plan_id) => ({ plan_id, approach: 'together', overrides: [] })),
      })
    } catch (e) {
      return toolFailure(400, e instanceof Error ? e.message : 'Check the class details.')
    }

    const { data, error } = await context.db
      .from('school_classes')
      .insert({ ...draft, school_id: ctx.schoolId })
      .select('id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, version, updated_at')
      .maybeSingle()
    if (error) {
      const mapped = classSaveError(error)
      return toolFailure(mapped.status, mapped.error)
    }
    if (!data) return toolFailure(503, 'Your class could not be saved. Please try again.')

    return {
      ok: true,
      message: `Created ${draft.name} with ${joinNames(guides.value.map((g) => g.name))}${studentIds.length ? `, ${studentIds.length} student${studentIds.length === 1 ? '' : 's'}` : ''}${plans.value.length ? ` and ${joinNames(plans.value.map((p) => p.title))}` : '. No curriculum plan is assigned yet, so no activities can be scheduled for it'}.`,
      href: '/classes',
      label: 'View Classes →',
      schoolClass: { id: data.id, name: data.name, version: data.version },
    }
  },
})
