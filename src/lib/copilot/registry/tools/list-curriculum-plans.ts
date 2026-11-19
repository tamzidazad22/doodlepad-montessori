// Read tool: curriculum plans, so a class can be given plans that make its activities schedulable.
//
// Role decision: an operator sees every plan in the school. A teacher only sees plans already
// assigned to the classes they teach (read from their workspace snapshots), so school-wide
// curriculum setup stays an operator view. No unit detail is returned for either role.
import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ToolContext } from '@/lib/copilot/context'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { cleanName, cleanTitle, matchesQuery } from '@/lib/copilot/lookup'

const MAX_PLANS = 30

export interface ListedPlan {
  id: string
  title: string
  subject: string
  unitCount: number
}
export interface ListPlansResult {
  message: string
  count: number
  truncated: boolean
  plans: ListedPlan[]
}

export const listCurriculumPlansTool = defineTool<{ query?: string }, never, ListPlansResult, ToolContext>({
  name: 'list_curriculum_plans',
  description:
    'List curriculum plans with their ids, subject and unit count. Use it to get a plan id before creating a class with curriculum, ' +
    'or to see which plan titles exist. Operators see all school plans; teachers see the plans assigned to their own classes.',
  input: z.object({
    query: z.string().max(80).optional().describe('Optional text to match against the plan title or subject.'),
  }),
  roles: ['operator', 'teacher_guide'],
  risk: 'read',
  kind: 'read',
  async run(input, ctx): Promise<ListPlansResult> {
    const fail = (message: string): ListPlansResult => ({ message, count: 0, truncated: false, plans: [] })
    let all: ListedPlan[] = []
    if (ctx.role === 'teacher_guide') {
      const ws = await getTeacherWorkspace(ctx.user).catch(() => null)
      if (!ws) return fail('The plan list could not be loaded. Please try again.')
      if (ws.schoolId === ctx.schoolId) {
        const seen = new Set<string>()
        for (const c of ws.classes as Array<{ archived?: boolean; assignments?: unknown[] }>) {
          if (c.archived) continue
          for (const a of (c.assignments || []) as Array<{ plan_id?: unknown; snapshot?: { title?: unknown; units?: unknown } }>) {
            if (typeof a?.plan_id !== 'string' || seen.has(a.plan_id)) continue
            seen.add(a.plan_id)
            all.push({
              id: a.plan_id,
              title: cleanTitle(a.snapshot?.title),
              subject: '',
              unitCount: Array.isArray(a.snapshot?.units) ? a.snapshot.units.length : 0,
            })
          }
        }
      }
    } else {
      const [plans, subjects] = await Promise.all([
        ctx.admin.from('curriculum_plans').select('id,title,subject_id,units').eq('school_id', ctx.schoolId).order('title').limit(200),
        ctx.admin.from('curriculum_subjects').select('id,name').eq('school_id', ctx.schoolId),
      ])
      if (plans.error) return fail('The plan list could not be loaded. Please try again.')
      const subjectNames = new Map<string, string>()
      for (const s of (subjects.data || []) as Array<{ id: string; name: string }>) subjectNames.set(String(s.id), cleanName(s.name))
      all = ((plans.data || []) as Array<Record<string, unknown>>).map((p) => ({
        id: String(p.id),
        title: cleanTitle(p.title),
        subject: subjectNames.get(String(p.subject_id)) ?? '',
        unitCount: Array.isArray(p.units) ? p.units.length : 0,
      }))
    }
    const query = (input.query ?? '').trim()
    const rows = query ? all.filter((p) => matchesQuery(query, p.title, p.subject)) : all
    const plans = rows.slice(0, MAX_PLANS)
    const truncated = rows.length > plans.length
    return {
      message: rows.length
        ? `Found ${rows.length} curriculum plan${rows.length === 1 ? '' : 's'}${truncated ? `; showing the first ${plans.length}` : ''}.`
        : query
          ? `No curriculum plan matches "${cleanName(query)}".`
          : ctx.role === 'teacher_guide'
            ? 'None of your classes has a curriculum plan assigned yet.'
            : 'This school has no curriculum plans yet.',
      count: rows.length,
      truncated,
      plans,
    }
  },
  modelOutput: (r) => r,
})
