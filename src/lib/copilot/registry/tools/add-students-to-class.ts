// Write tool: add students to an existing class. Operator only.
//
// Membership is `school_classes.student_ids` (no join table). The write is the same versioned
// update the classes API uses (`.eq('version', current)`), so a concurrent edit makes it fail with
// a 409 instead of being overwritten. Only student_ids is written: name, guides and plan
// snapshots are left exactly as they are.
import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ActionCard } from '@/lib/copilot/tools'
import type { PreviewResult } from '../types'
import type { ToolContext } from '@/lib/copilot/context'
import { getClassesContext } from '@/lib/classes-server'
import { checkClassStudents, classSaveError, summarizeNames, VERSION_CONFLICT } from '@/lib/copilot/configure'
import { cleanName } from '@/lib/copilot/lookup'
import { toolFailure, type ToolRunResult } from './result'

const MAX_ROSTER = 500

export const addStudentsToClassInput = z.object({
  classId: z.uuid().describe('Id of an active class (from list_classes). Never invent one.'),
  studentIds: z.array(z.uuid()).min(1).max(30).describe('Student ids (from find_student_or_family) to add to the class.'),
})
export type AddStudentsToClassInput = z.infer<typeof addStudentsToClassInput>

const asIds = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

export const addStudentsToClassTool = defineTool<AddStudentsToClassInput, PreviewResult, ToolRunResult, ToolContext>({
  name: 'add_students_to_class',
  description:
    'Prepare adding existing students to an existing class, for the operator to confirm. Needs a classId from list_classes and student ids from find_student_or_family. ' +
    'Students already in the class are skipped. Never invent ids.',
  input: addStudentsToClassInput,
  roles: ['operator'],
  risk: 'low',
  kind: 'write',
  async preview(input, ctx) {
    if (ctx.role !== 'operator') return { reply: 'Only school operators can change class rosters.' }
    const ids = [...new Set(input.studentIds)]
    const { data: cls, error } = await ctx.admin
      .from('school_classes')
      .select('id,name,student_ids,guide_ids,archived')
      .eq('school_id', ctx.schoolId)
      .eq('id', input.classId)
      .eq('archived', false)
      .maybeSingle()
    if (error) return { reply: 'I could not check that class just now. Please try again in a moment.' }
    if (!cls) return { reply: 'I could not find that class among your active classes. Ask me to list your classes and pick one.' }

    const students = await checkClassStudents(ctx, ids)
    if (!students.ok) return { reply: students.reply }

    const current = new Set(asIds(cls.student_ids))
    const toAdd = students.value.filter((s) => !current.has(s.id))
    const already = students.value.filter((s) => current.has(s.id))
    const className = cleanName(cls.name)
    if (toAdd.length === 0) {
      return { reply: `${summarizeNames(already.map((s) => s.name))} ${already.length === 1 ? 'is' : 'are'} already in ${className}, so there is nothing to add.` }
    }
    if (current.size + toAdd.length > MAX_ROSTER) return { reply: `${className} cannot hold that many students.` }

    const breakdown: NonNullable<ActionCard['breakdown']> = [
      { label: 'Class', value: className },
      { label: 'Adding', value: `${toAdd.length}: ${summarizeNames(toAdd.map((s) => s.name))}` },
    ]
    if (already.length) breakdown.push({ label: 'Already in class (skipped)', value: summarizeNames(already.map((s) => s.name)) })
    breakdown.push({ label: 'Roster after', value: `${current.size + toAdd.length} students` })
    return {
      id: 'add_students_to_class',
      type: 'add_students_to_class',
      title: 'Add Students to Class',
      summary: `Add ${summarizeNames(toAdd.map((s) => s.name))} to ${className}.`,
      breakdown,
      confirmLabel: 'Add to Class',
      payload: { classId: input.classId, studentIds: ids },
      successHref: '/classes',
      successLabel: 'View Classes →',
    }
  },
  async run(payload, ctx) {
    if (ctx.role !== 'operator') return toolFailure(403, 'Only school operators can change class rosters.')
    const parsed = addStudentsToClassInput.safeParse(payload)
    if (!parsed.success) return toolFailure(400, 'Choose a class and one to thirty students before adding.')
    const ids = [...new Set(parsed.data.studentIds)]

    const students = await checkClassStudents(ctx, ids)
    if (!students.ok) return toolFailure(students.status, students.reply)

    const context = await getClassesContext()
    if ('error' in context) return toolFailure(context.status ?? 503, context.error ?? 'We could not load your school. Try again.')
    if (context.schoolId !== ctx.schoolId) return toolFailure(403, 'Only the school owner can change class rosters.')

    // Read the current version, append, and write with a version check (the classes API pattern).
    const { data: cls, error: readError } = await context.db
      .from('school_classes')
      .select('id,name,version,student_ids')
      .eq('school_id', ctx.schoolId)
      .eq('id', parsed.data.classId)
      .eq('archived', false)
      .maybeSingle()
    if (readError) return toolFailure(503, 'Your class could not be loaded. Please try again.')
    if (!cls) return toolFailure(404, 'That class could not be found among your active classes.')

    const current = asIds(cls.student_ids)
    const have = new Set(current)
    const toAdd = students.value.filter((s) => !have.has(s.id))
    if (toAdd.length === 0) {
      return { ok: true, message: `Everyone is already in ${cleanName(cls.name)}. Nothing changed.`, href: '/classes', label: 'View Classes →' }
    }
    if (current.length + toAdd.length > MAX_ROSTER) return toolFailure(400, 'That class cannot hold that many students.')

    const { data, error } = await context.db
      .from('school_classes')
      .update({ student_ids: [...current, ...toAdd.map((s) => s.id)] })
      .eq('school_id', ctx.schoolId)
      .eq('id', parsed.data.classId)
      .eq('version', cls.version)
      .select('id,name,version,student_ids')
      .maybeSingle()
    if (error) {
      const mapped = classSaveError(error)
      return toolFailure(mapped.status, mapped.error)
    }
    if (!data) return toolFailure(409, VERSION_CONFLICT)

    const skipped = students.value.length - toAdd.length
    return {
      ok: true,
      message: `Added ${summarizeNames(toAdd.map((s) => s.name))} to ${cleanName(data.name)}${skipped ? ` (${skipped} already in the class)` : ''}.`,
      href: '/classes',
      label: 'View Classes →',
      schoolClass: { id: data.id, name: data.name, version: data.version },
      addedCount: toAdd.length,
    }
  },
})
