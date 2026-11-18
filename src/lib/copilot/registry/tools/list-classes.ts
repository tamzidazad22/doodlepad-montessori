import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ToolContext } from '@/lib/copilot/context'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { cleanName, cleanTitle, loadGuideNames, loadVisibleClasses, personName } from '@/lib/copilot/lookup'

const ROSTER_CAP = 30

export interface ListedClass {
  id: string
  name: string
  grouping: string
  gradeNotes: string
  guides: Array<{ id: string; name: string }>
  studentCount: number
  students?: Array<{ id: string; name: string }>
  rosterTruncated?: boolean
}
export interface ListClassesResult {
  message: string
  count: number
  classes: ListedClass[]
}

export const listClassesTool = defineTool({
  name: 'list_classes',
  description:
    'List the active classes you can work with, with their ids, guides and student counts. Set includeRoster to also see each class roster (up to 30 students). ' +
    'Use this to get a class id before scheduling or changing anything. Teachers only see the classes they teach.',
  input: z.object({
    includeRoster: z.boolean().optional().describe('Also list each class roster (names and ids, up to 30 per class).'),
  }),
  roles: ['operator', 'teacher_guide'],
  risk: 'read',
  kind: 'read',
  async run(input, ctx: ToolContext): Promise<ListClassesResult> {
    const { admin, schoolId } = ctx
    const classes = await loadVisibleClasses(ctx, getTeacherWorkspace, {
      columns: 'id,name,grouping,grade_notes,student_ids,guide_ids',
    })
    if (classes === null) return { message: 'The class list could not be loaded. Please try again.', count: 0, classes: [] }

    const guideNames = await loadGuideNames(ctx, [...new Set(classes.flatMap((c) => c.guide_ids))])
    const studentNames = new Map<string, string>()
    if (input.includeRoster) {
      const ids = [...new Set(classes.flatMap((c) => c.student_ids.slice(0, ROSTER_CAP)))]
      if (ids.length) {
        const { data } = await admin.from('students').select('id,first_name,last_name').eq('school_id', schoolId).in('id', ids)
        for (const s of data || []) studentNames.set(String(s.id), cleanName(personName(s.first_name, s.last_name)))
      }
    }

    const out: ListedClass[] = classes.map((c) => {
      const entry: ListedClass = {
        id: c.id,
        name: cleanName(c.name),
        grouping: cleanName(c.grouping),
        gradeNotes: cleanTitle(c.grade_notes),
        guides: c.guide_ids.filter((id) => guideNames.has(id)).map((id) => ({ id, name: guideNames.get(id) as string })),
        studentCount: c.student_ids.length,
      }
      if (input.includeRoster) {
        entry.students = c.student_ids
          .slice(0, ROSTER_CAP)
          .filter((id) => studentNames.has(id))
          .map((id) => ({ id, name: studentNames.get(id) as string }))
        if (c.student_ids.length > ROSTER_CAP) entry.rosterTruncated = true
      }
      return entry
    })
    return {
      message: out.length
        ? `Found ${out.length} active class${out.length === 1 ? '' : 'es'}.`
        : ctx.role === 'teacher_guide'
          ? 'You are not assigned to any active classes yet.'
          : 'This school has no active classes yet.',
      count: out.length,
      classes: out,
    }
  },
  modelOutput: (r) => r,
})
