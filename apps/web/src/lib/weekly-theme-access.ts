import type { ModuleVisibility } from '@/lib/modules'
import { validateThemeInput, weeklyThemesEnabled, type ThemeInput } from '@/lib/weekly-theme'
import { isDateString } from '@/lib/week-calendar'

// Pure request rules for the weekly theme API (WT-1). No Next or Supabase imports, so the route
// stays thin and every decision here is unit tested. Mirrors gradebook-access.ts.
//
// Who may do what: operators read and manage school-wide themes and every class theme in their school;
// teacher_guides read school-wide themes and the themes of classes they guide, and manage only those
// class themes (never school-wide). Students and parents get no API access (they read via server loaders).

export type ThemeClass = { id: string }
export type ThemeContext<K extends ThemeClass = ThemeClass> = {
  role: string
  moduleVisibility: Partial<ModuleVisibility> | null | undefined
  /** Operator: every class in the school. Teacher: only the classes they guide. */
  classes: readonly K[]
}
export type Denied = { ok: false; status: number; error: string }

const THEME_ROLES = ['operator', 'teacher_guide']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isThemeId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value)
export const MAX_RANGE_DAYS = 400

const bad = (error: string, status = 422): Denied => ({ ok: false, status, error })
const asObject = (body: unknown) =>
  (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>

/** Role and module gate shared by every weekly theme route. */
export function authorizeThemeAccess(ctx: Pick<ThemeContext, 'role' | 'moduleVisibility'>): { ok: true } | Denied {
  if (!THEME_ROLES.includes(ctx.role))
    return { ok: false, status: 403, error: 'Only school leaders and teachers can manage weekly themes.' }
  if (!weeklyThemesEnabled(ctx.moduleVisibility))
    return { ok: false, status: 403, error: 'Weekly themes are not turned on for your school.' }
  return { ok: true }
}

/** Operator: any theme in the school. Teacher: only class themes for classes they guide. */
export function canManageTheme(ctx: ThemeContext, theme: { class_id: string | null }): { ok: true } | Denied {
  const gate = authorizeThemeAccess(ctx)
  if (!gate.ok) return gate
  if (theme.class_id === null || theme.class_id === undefined)
    return ctx.role === 'operator'
      ? { ok: true }
      : { ok: false, status: 403, error: 'Only school leaders can change the school-wide theme.' }
  if (!isThemeId(theme.class_id)) return bad('Choose a class.', 400)
  if (ctx.classes.some((c) => c.id === theme.class_id)) return { ok: true }
  return ctx.role === 'teacher_guide'
    ? { ok: false, status: 403, error: 'You can only change themes for classes you guide.' }
    : { ok: false, status: 404, error: 'That class could not be found.' }
}

export type ThemeListQuery = { from: string; to: string; classId?: string }
export type ParsedThemeList = { ok: true; value: ThemeListQuery } | Denied

/** GET /api/weekly-themes?from=&to=&classId= . Both dates are required yyyy-mm-dd, at most 400 days apart. */
export function parseThemeListQuery(params: { get(name: string): string | null }): ParsedThemeList {
  const from = params.get('from')
  const to = params.get('to')
  if (!isDateString(from) || !isDateString(to)) return bad('Choose a date range.', 400)
  if (from > to) return bad('The range must start before it ends.', 400)
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000
  if (days > MAX_RANGE_DAYS) return bad(`Choose a range of up to ${MAX_RANGE_DAYS} days.`, 400)
  const classId = params.get('classId')
  if (classId !== null && classId !== '' && !isThemeId(classId)) return bad('Choose a class.', 400)
  return { ok: true, value: { from, to, ...(classId ? { classId } : {}) } }
}

export type ThemeReadScope = { classIds: string[] | null; classId?: string }

/**
 * Which class themes a reader may see besides the school-wide ones. Operator with no classId: all
 * (null). A named class must be one the reader can manage; a teacher without a classId sees their own classes.
 */
export function authorizeThemeRead(ctx: ThemeContext, classId?: string): ({ ok: true } & ThemeReadScope) | Denied {
  const gate = authorizeThemeAccess(ctx)
  if (!gate.ok) return gate
  if (classId) {
    const allowed = canManageTheme(ctx, { class_id: classId })
    return allowed.ok ? { ok: true, classIds: [classId], classId } : allowed
  }
  return { ok: true, classIds: ctx.role === 'operator' ? null : ctx.classes.map((c) => c.id) }
}

export type ParsedThemeRequest =
  | { ok: true; value: { classId: string | null; version: number; input: ThemeInput } }
  | Denied

/**
 * Validates a create/update body: { classId?, weekStart, question, descriptionHtml?, thumbnailPath?, attachments?, subjectFocus?, version? }.
 * Only the question is required.
 * A school_id (or any other key) in the body is ignored on purpose: the school comes from the session.
 * version is omitted (or 0) to create and the current version to update.
 */
export function parseThemeRequest(body: unknown): ParsedThemeRequest {
  const b = asObject(body)
  let classId: string | null = null
  if (b.classId !== undefined && b.classId !== null && b.classId !== '') {
    if (!isThemeId(b.classId)) return bad('Choose a class.')
    classId = b.classId
  }
  let version = 0
  if (b.version !== undefined && b.version !== null) {
    if (typeof b.version !== 'number' || !Number.isInteger(b.version) || b.version < 0)
      return bad('Refresh the page before editing this theme.', 409)
    version = b.version
  }
  const checked = validateThemeInput({
    week_start: b.weekStart,
    question: b.question,
    summary: b.summary,
    description_html: b.descriptionHtml,
    thumbnail_path: b.thumbnailPath,
    attachments: b.attachments,
    subject_focus: b.subjectFocus,
  })
  if (!checked.ok) return bad(checked.errors[0])
  return { ok: true, value: { classId, version, input: checked.value } }
}
