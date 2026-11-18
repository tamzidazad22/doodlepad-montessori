import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ToolContext } from '@/lib/copilot/context'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { cleanName, cleanTitle, loadVisibleClasses, matchesQuery } from '@/lib/copilot/lookup'

const MAX_ACTIVITIES = 40
const NO_ACTIVITIES_HINT = 'This class has no schedulable activities yet; a curriculum plan must be assigned to it first.'

export interface ListedActivity {
  id: string
  title: string
  unitTitle: string
  planTitle: string
  classId: string
  className: string
}
export interface ListActivitiesResult {
  message: string
  count: number
  truncated: boolean
  activities: ListedActivity[]
  hint?: string
  classesWithoutActivities?: Array<{ id: string; name: string }>
}

type Assignment = { plan_id?: unknown; snapshot?: { title?: unknown; units?: unknown } }

export const listActivitiesTool = defineTool({
  name: 'list_activities',
  description:
    'List the activities that can actually be scheduled for a class, meaning activities from curriculum plans assigned to that class. ' +
    'Use this to get an activity id before scheduling a session. Optionally filter by class and by text. Teachers only see their own classes.',
  input: z.object({
    classId: z.uuid().optional().describe('Only activities schedulable for this class (a class id from list_classes).'),
    query: z.string().max(80).optional().describe('Optional text to match against the activity, unit or plan title.'),
  }),
  roles: ['operator', 'teacher_guide'],
  risk: 'read',
  kind: 'read',
  async run(input, ctx: ToolContext): Promise<ListActivitiesResult> {
    const { admin, schoolId } = ctx
    const fail = (message: string, hint?: string): ListActivitiesResult => ({
      message,
      count: 0,
      truncated: false,
      activities: [],
      ...(hint ? { hint } : {}),
    })
    const classes = await loadVisibleClasses(ctx, getTeacherWorkspace, { classId: input.classId })
    if (classes === null) return fail('The activity list could not be loaded. Please try again.')
    if (classes.length === 0) {
      return fail(
        input.classId
          ? 'No class with that id was found among the classes you can schedule for.'
          : 'There are no active classes to list activities for.',
        'Use list_classes to find a valid class id.',
      )
    }

    const planIds = [
      ...new Set(
        classes.flatMap((c) =>
          (c.assignments as Assignment[]).map((a) => a?.plan_id).filter((p): p is string => typeof p === 'string'),
        ),
      ),
    ]
    let rows: Array<Record<string, unknown>> = []
    if (planIds.length) {
      const { data, error } = await admin
        .from('learning_activities')
        .select('id,plan_id,unit_index,unit_title,title')
        .eq('school_id', schoolId)
        .eq('archived', false)
        .in('plan_id', planIds)
        .order('title')
      if (error) return fail('The activity list could not be loaded. Please try again.')
      rows = data || []
    }

    // Mirrors save_learning_session: the class must have an assignment for the activity's plan and
    // that assignment's snapshot unit at unit_index must have the activity's unit_title.
    const all: ListedActivity[] = []
    const emptyClasses: Array<{ id: string; name: string }> = []
    for (const c of classes) {
      let found = 0
      const seenPlans = new Set<string>()
      for (const a of c.assignments as Assignment[]) {
        const planId = typeof a?.plan_id === 'string' ? a.plan_id : ''
        if (!planId || seenPlans.has(planId)) continue // the RPC uses the first assignment per plan
        seenPlans.add(planId)
        const units = Array.isArray(a.snapshot?.units) ? (a.snapshot?.units as Array<{ title?: unknown }>) : []
        for (const r of rows) {
          if (r.plan_id !== planId) continue
          const unit = units[Number(r.unit_index)]
          if (!unit || unit.title !== r.unit_title) continue
          found++
          all.push({
            id: String(r.id),
            title: cleanTitle(r.title),
            unitTitle: cleanTitle(r.unit_title),
            planTitle: cleanTitle(a.snapshot?.title),
            classId: c.id,
            className: cleanName(c.name),
          })
        }
      }
      if (found === 0) emptyClasses.push({ id: c.id, name: cleanName(c.name) })
    }

    const query = (input.query ?? '').trim()
    const filtered = query ? all.filter((a) => matchesQuery(query, a.title, a.unitTitle, a.planTitle)) : all
    const activities = filtered.slice(0, MAX_ACTIVITIES)
    const truncated = filtered.length > activities.length
    const scope = input.classId ? `for ${cleanName(classes[0]?.name)}` : 'across your classes'
    const shownQuery = cleanName(query)
    const result: ListActivitiesResult = {
      message: filtered.length
        ? `Found ${filtered.length} schedulable ${filtered.length === 1 ? 'activity' : 'activities'} ${scope}${shownQuery ? ` matching "${shownQuery}"` : ''}${truncated ? `; showing the first ${activities.length}` : ''}.`
        : shownQuery && all.length
          ? `No schedulable activities ${scope} match "${shownQuery}".`
          : `No schedulable activities found ${scope}.`,
      count: filtered.length,
      truncated,
      activities,
    }
    if (emptyClasses.length) {
      result.classesWithoutActivities = emptyClasses
      result.hint = NO_ACTIVITIES_HINT
    }
    return result
  },
  modelOutput: (r) => r,
})
