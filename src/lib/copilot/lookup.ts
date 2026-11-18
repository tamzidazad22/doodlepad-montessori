/**
 * Shared helpers for the Copilot lookup tools (find_student_or_family,
 * list_classes, list_activities). Pure: no app imports besides sanitize, so it
 * loads in offline tests.
 *
 * SECURITY: every query is scoped by `ctx.schoolId`. Teachers only ever see
 * the classes returned by their own teacher workspace.
 */
import { sanitizePromptValue, MAX_NAME_LENGTH, MAX_TITLE_LENGTH } from '@/lib/copilot/sanitize'

export const cleanName = (v: unknown) => sanitizePromptValue(v, MAX_NAME_LENGTH)
export const cleanTitle = (v: unknown) => sanitizePromptValue(v, MAX_TITLE_LENGTH)

/** Lowercase, strip diacritics and collapse whitespace so "Zoe" matches "Zoë". */
export function normalizeText(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/** Every whitespace-separated token of the query must appear somewhere in the fields. */
export function matchesQuery(query: string, ...fields: unknown[]): boolean {
  const tokens = normalizeText(query).split(' ').filter(Boolean)
  if (tokens.length === 0) return false
  const haystack = fields.map(normalizeText).join(' ')
  return tokens.every((t) => haystack.includes(t))
}

export const personName = (first: unknown, last: unknown) =>
  `${typeof first === 'string' ? first : ''} ${typeof last === 'string' ? last : ''}`.trim()

export interface VisibleClass {
  id: string
  name: string
  grouping: string
  grade_notes: string
  student_ids: string[]
  guide_ids: string[]
  assignments: unknown[]
}

const asArray = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

function toVisible(row: Record<string, unknown>): VisibleClass {
  return {
    id: String(row.id),
    name: typeof row.name === 'string' ? row.name : '',
    grouping: typeof row.grouping === 'string' ? row.grouping : 'unspecified',
    grade_notes: typeof row.grade_notes === 'string' ? row.grade_notes : '',
    student_ids: asArray(row.student_ids),
    guide_ids: asArray(row.guide_ids),
    assignments: Array.isArray(row.assignments) ? row.assignments : [],
  }
}

interface LookupCtx {
  schoolId: string
  role: 'operator' | 'teacher_guide'
  user: unknown
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any
}

type WorkspaceLoader = (user: never) => Promise<{ schoolId: string | null; classes: unknown[] } | null>

/**
 * Non-archived classes the caller may see. Operator: the whole school.
 * Teacher: only classes where they are a guide (their teacher workspace).
 * Returns null when the lookup itself failed.
 */
export async function loadVisibleClasses(
  ctx: LookupCtx,
  getWorkspace: WorkspaceLoader,
  opts: { classId?: string; columns?: string } = {},
): Promise<VisibleClass[] | null> {
  if (ctx.role === 'teacher_guide') {
    const ws = await getWorkspace(ctx.user as never).catch(() => null)
    if (!ws) return null
    if (ws.schoolId !== ctx.schoolId) return []
    return (ws.classes as Array<Record<string, unknown>>)
      .filter((c) => !c.archived && (!opts.classId || c.id === opts.classId))
      .map(toVisible)
  }
  let q = ctx.admin
    .from('school_classes')
    .select(opts.columns ?? 'id,name,grouping,grade_notes,student_ids,guide_ids,assignments')
    .eq('school_id', ctx.schoolId)
    .eq('archived', false)
  if (opts.classId) q = q.eq('id', opts.classId)
  const { data, error } = await q.order('name')
  if (error) return null
  return ((data || []) as Array<Record<string, unknown>>).map(toVisible)
}

/** Staff names by id for the school (guides). Names only, never contact details. */
export async function loadGuideNames(ctx: LookupCtx, ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  if (ids.length === 0) return out
  const { data } = await ctx.admin.from('staff_members').select('id,name').eq('school_id', ctx.schoolId).in('id', ids)
  for (const row of (data || []) as Array<{ id: string; name: string | null }>) out.set(row.id, cleanName(row.name))
  return out
}

type AssignmentLike = { plan_id?: unknown; snapshot?: { title?: unknown; units?: unknown } }
export type ActivityRow = { plan_id?: unknown; unit_index?: unknown; unit_title?: unknown }

/**
 * The one rule for "this activity is schedulable for this class", mirroring save_learning_session:
 * the class needs an assignment for the activity's plan (the first one per plan wins) and that
 * assignment's snapshot unit at unit_index must carry the activity's unit_title.
 */
export function activityMatchesAssignment(assignment: unknown, activity: ActivityRow): boolean {
  const a = assignment as AssignmentLike | null
  if (!a || typeof a.plan_id !== 'string' || a.plan_id !== activity.plan_id) return false
  const units = Array.isArray(a.snapshot?.units) ? (a.snapshot?.units as Array<{ title?: unknown }>) : []
  const unit = units[Number(activity.unit_index)]
  return !!unit && unit.title === activity.unit_title
}

/** The assignment that makes `activity` schedulable for a class with these assignments, if any. */
export function assignmentForActivity(assignments: unknown[], activity: ActivityRow): AssignmentLike | null {
  const first = (assignments as AssignmentLike[]).find((a) => a && typeof a.plan_id === 'string' && a.plan_id === activity.plan_id)
  return first && activityMatchesAssignment(first, activity) ? first : null
}

/** Plan titles (from the stored snapshots) assigned to a class. */
export function assignedPlanTitles(assignments: unknown[]): string[] {
  return (assignments as AssignmentLike[]).map((a) => cleanTitle(a?.snapshot?.title)).filter(Boolean)
}
