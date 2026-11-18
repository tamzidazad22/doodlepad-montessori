import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ToolContext } from '@/lib/copilot/context'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { cleanName, cleanTitle, loadVisibleClasses, matchesQuery, personName } from '@/lib/copilot/lookup'

const MAX_MATCHES = 10

export interface FoundStudent {
  id: string
  name: string
  gradeLevel: string
  familyId?: string
  familyName?: string
  classes: Array<{ id: string; name: string }>
  status: string
}
export interface FoundFamily {
  id: string
  name: string
  email: string
  children: Array<{ id: string; name: string }>
}
export interface FindResult {
  message: string
  query: string
  count: number
  truncated: boolean
  students: FoundStudent[]
  families?: FoundFamily[]
}

export const findStudentOrFamilyTool = defineTool({
  name: 'find_student_or_family',
  description:
    'Look up students (and, for operators, families) by name to get their ids before proposing an action. Matching ignores case and accents and allows partial names. ' +
    'Returns up to 10 matches with the classes each student is in. Teachers only see students in classes they teach.',
  input: z.object({
    query: z.string().min(2).max(80).describe('Part of a student first, last or full name, or (operators) a family name or email.'),
    kind: z.enum(['student', 'family', 'any']).optional().describe('What to search for. Defaults to any.'),
  }),
  roles: ['operator', 'teacher_guide'],
  risk: 'read',
  kind: 'read',
  async run(input, ctx: ToolContext): Promise<FindResult> {
    const { admin, schoolId } = ctx
    const query = cleanName(input.query)
    const kind = input.kind ?? 'any'
    const isTeacher = ctx.role === 'teacher_guide'
    const empty = (message: string): FindResult => ({
      message,
      query,
      count: 0,
      truncated: false,
      students: [],
      ...(isTeacher ? {} : { families: [] }),
    })
    const failed = 'The lookup failed. Please try again.'

    const classes = await loadVisibleClasses(ctx, getTeacherWorkspace, { columns: 'id,name,student_ids' })
    if (classes === null) return empty(failed)

    const classesByStudent = new Map<string, Array<{ id: string; name: string }>>()
    for (const c of classes) {
      for (const sid of c.student_ids) {
        const list = classesByStudent.get(sid) ?? []
        list.push({ id: c.id, name: cleanName(c.name) })
        classesByStudent.set(sid, list)
      }
    }

    // Students: school-scoped. Teachers are further limited to their own classes' learners.
    let students: Array<Record<string, unknown>> = []
    if (kind !== 'family') {
      const base = admin
        .from('students')
        .select('id,first_name,last_name,grade_level,family_id,status')
        .eq('school_id', schoolId)
      if (isTeacher) {
        const ids = [...classesByStudent.keys()]
        if (ids.length) {
          const { data, error } = await base.in('id', ids)
          if (error) return empty(failed)
          students = data || []
        }
      } else {
        const { data, error } = await base
        if (error) return empty(failed)
        students = data || []
      }
    }

    // Families: operators only.
    let families: Array<Record<string, unknown>> = []
    if (!isTeacher) {
      const { data, error } = await admin.from('families').select('id,name,email').eq('school_id', schoolId)
      if (error) return empty(failed)
      families = data || []
    }
    const familyById = new Map(families.map((f) => [String(f.id), f]))

    const matchedStudents = students
      .filter((s) => matchesQuery(input.query, personName(s.first_name, s.last_name)))
      .sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1))
    const matchedFamilies =
      isTeacher || kind === 'student' ? [] : families.filter((f) => matchesQuery(input.query, f.name, f.email))

    const shownStudents = matchedStudents.slice(0, MAX_MATCHES)
    const shownFamilies = matchedFamilies.slice(0, Math.max(0, MAX_MATCHES - shownStudents.length))

    const childrenByFamily = new Map<string, Array<{ id: string; name: string }>>()
    if (shownFamilies.length) {
      const { data } = await admin
        .from('students')
        .select('id,first_name,last_name,family_id')
        .eq('school_id', schoolId)
        .in('family_id', shownFamilies.map((f) => f.id))
      for (const s of data || []) {
        const key = String(s.family_id)
        const list = childrenByFamily.get(key) ?? []
        list.push({ id: String(s.id), name: cleanName(personName(s.first_name, s.last_name)) })
        childrenByFamily.set(key, list)
      }
    }

    const outStudents: FoundStudent[] = shownStudents.map((s) => {
      const fam = s.family_id ? familyById.get(String(s.family_id)) : undefined
      return {
        id: String(s.id),
        name: cleanName(personName(s.first_name, s.last_name)),
        gradeLevel: cleanTitle(s.grade_level),
        ...(fam ? { familyId: String(fam.id), familyName: cleanName(fam.name) } : {}),
        classes: classesByStudent.get(String(s.id)) ?? [],
        status: cleanName(s.status),
      }
    })
    const outFamilies: FoundFamily[] = shownFamilies.map((f) => ({
      id: String(f.id),
      name: cleanName(f.name),
      email: cleanTitle(f.email),
      children: childrenByFamily.get(String(f.id)) ?? [],
    }))

    const total = matchedStudents.length + matchedFamilies.length
    const shown = outStudents.length + outFamilies.length
    const truncated = total > shown
    const noun = isTeacher || kind === 'student' ? 'students' : kind === 'family' ? 'families' : 'students or families'
    const message =
      total === 0
        ? `No ${noun} found matching "${query}".`
        : `Found ${total} match${total === 1 ? '' : 'es'} for "${query}"${truncated ? `; showing the first ${shown}` : ''}.${total > 1 ? ' If more than one could be the one the user means, ask which.' : ''}`
    return {
      message,
      query,
      count: total,
      truncated,
      students: outStudents,
      ...(isTeacher ? {} : { families: outFamilies }),
    }
  },
  modelOutput: (r) => r,
})
