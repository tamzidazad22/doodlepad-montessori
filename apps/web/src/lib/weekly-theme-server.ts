import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { isVersionConflictCode } from '@/lib/db-errors'
import { getSchoolTimeZone } from '@/lib/school-week'
import { todayIn } from '@/lib/week-calendar'
import { canManageTheme, isThemeId, type ThemeContext } from '@/lib/weekly-theme-access'
import { pathBelongsToSchool, THEME_FILE_BUCKET } from '@/lib/weekly-theme-files'
import { themeForDate, weekStartFor, type ThemeInput, type WeeklyTheme } from '@/lib/weekly-theme'

// Tenant-scoped weekly theme data access (WT-1). Callers must already have authorized the actor
// (see weekly-theme-access.ts). The admin client bypasses RLS, so every query filters by school_id.
// Until supabase/migrations/20261206_weekly_themes.sql is applied the table does not exist: readers
// return [] / null and log once instead of throwing; writes answer 503 with a plain message.

type Admin = ReturnType<typeof createAdminClient>
const admin = (): Admin => createAdminClient()
const ROW_LIMIT = 500

export type ThemeFailure = { ok: false; error: string; status: number }
export type SaveThemeResult = { ok: true; theme: WeeklyTheme } | ThemeFailure

type DbError = { message?: string; code?: string } | null | undefined

/** The table or function is not in the database yet (migration not applied). */
export function isMissingThemeSchema(error: DbError): boolean {
  if (!error) return false
  const code = error.code ?? ''
  if (['42P01', '42883', 'PGRST205', 'PGRST202'].includes(code)) return true
  return /does not exist|schema cache|could not find the (table|function)/i.test(error.message ?? '')
}

let warned = false
function warnMissingOnce(error: DbError) {
  if (warned) return
  warned = true
  console.error('weekly_themes is not available yet (apply 20261206_weekly_themes.sql and 20261216_weekly_theme_simple.sql):', error?.message ?? error?.code)
}

/** Adds short-lived signed links for the thumbnail and attachments. Failures leave the theme without links. */
export async function withSignedFiles(schoolId: string, themes: WeeklyTheme[]): Promise<WeeklyTheme[]> {
  const paths = new Set<string>()
  for (const t of themes) {
    if (t.thumbnail_path && pathBelongsToSchool(t.thumbnail_path, schoolId)) paths.add(t.thumbnail_path)
    for (const f of t.attachments ?? []) if (pathBelongsToSchool(f.path, schoolId)) paths.add(f.path)
  }
  if (!paths.size) return themes
  const urls = new Map<string, string>()
  try {
    const { data } = await admin().storage.from(THEME_FILE_BUCKET).createSignedUrls([...paths], 3600)
    for (const row of data ?? []) if (row.path && row.signedUrl) urls.set(row.path, row.signedUrl)
  } catch {
    // Links are a convenience; the theme still shows without them.
  }
  return themes.map((t) => ({
    ...t,
    thumbnail_url: t.thumbnail_path ? (urls.get(t.thumbnail_path) ?? null) : null,
    attachments: (t.attachments ?? []).map((f) => ({ ...f, url: urls.get(f.path) })),
  }))
}

/** Maps database errors to messages a teacher can act on. */
export function friendlyThemeError(error: DbError): { error: string; status: number } {
  const code = error?.code
  const message = error?.message || ''
  if (isMissingThemeSchema(error)) return { error: 'Weekly themes are not available yet.', status: 503 }
  if (code === '42501') return { error: 'You do not have access to change this theme.', status: 403 }
  if (isVersionConflictCode(code)) return { error: 'This theme changed. Refresh before saving.', status: 409 }
  if (code === '23505') return { error: 'This week already has a theme. Refresh before saving.', status: 409 }
  if (code === '23514' && message && !/violates check constraint/i.test(message)) return { error: message, status: 422 }
  if (code === '23514') return { error: 'Check the theme details and try again.', status: 422 }
  return { error: 'The theme could not be saved. Try again.', status: 500 }
}

/**
 * Themes whose week overlaps from..to, school-wide plus class themes. `classId` limits class themes to
 * one class; `classIds` to those classes (a teacher's own); neither means every class in the school.
 */
export async function listThemes(
  schoolId: string,
  options: { from: string; to: string; classId?: string | null; classIds?: readonly string[] | null },
): Promise<WeeklyTheme[]> {
  const first = weekStartFor(options.from)
  if (!first || !weekStartFor(options.to) || options.from > options.to) return []
  let query = admin()
    .from('weekly_themes')
    .select('*')
    .eq('school_id', schoolId)
    .gte('week_start', first)
    .lte('week_start', options.to)
  const ids = (options.classId ? [options.classId] : (options.classIds ?? null))?.filter(isThemeId) ?? null
  if (ids) query = ids.length ? query.or(`class_id.is.null,class_id.in.(${ids.join(',')})`) : query.is('class_id', null)
  const { data, error } = await query.order('week_start').limit(ROW_LIMIT)
  if (error) {
    if (isMissingThemeSchema(error)) {
      warnMissingOnce(error)
      return []
    }
    throw new Error('Weekly themes could not be loaded.')
  }
  return withSignedFiles(schoolId, (data ?? []) as WeeklyTheme[])
}

export async function getTheme(schoolId: string, id: string): Promise<WeeklyTheme | null> {
  if (!isThemeId(id)) return null
  const { data, error } = await admin().from('weekly_themes').select('*').eq('school_id', schoolId).eq('id', id).maybeSingle()
  if (error) {
    if (isMissingThemeSchema(error)) {
      warnMissingOnce(error)
      return null
    }
    throw new Error('The theme could not be loaded.')
  }
  return (data as WeeklyTheme | null) ?? null
}

/** Creates (version 0) or updates (current version) the theme for a week. The database checks access and ownership. */
export async function saveTheme(params: {
  schoolId: string
  actorId: string
  classId: string | null
  input: ThemeInput
  version: number
}): Promise<SaveThemeResult> {
  const owned = [params.input.thumbnail_path, ...params.input.attachments.map((f) => f.path)].filter(
    (p): p is string => Boolean(p),
  )
  if (!owned.every((p) => pathBelongsToSchool(p, params.schoolId)))
    return { ok: false, error: 'One of the files is not valid. Upload it again.', status: 422 }
  const data: Record<string, unknown> = {
    week_start: params.input.week_start,
    question: params.input.question,
    summary: params.input.summary,
    description_html: params.input.description_html,
    thumbnail_path: params.input.thumbnail_path,
    attachments: params.input.attachments.map(({ name, path, size, type }) => ({ name, path, size, type })),
    subject_focus: params.input.subject_focus,
  }
  if (params.classId) data.class_id = params.classId
  const { data: row, error } = await admin().rpc('save_weekly_theme', {
    p_actor: params.actorId,
    p_school: params.schoolId,
    p_data: data,
    p_version: params.version,
  })
  if (error) return { ok: false, ...friendlyThemeError(error) }
  const [theme] = await withSignedFiles(params.schoolId, [row as WeeklyTheme])
  return { ok: true, theme }
}

/**
 * Deletes one theme in this school. The theme is loaded by id and school first and the actor's
 * rights re-checked against its class (a teacher cannot delete a school-wide or another class's theme).
 * With `version`, a stale version is refused with 409.
 */
export async function deleteTheme(
  schoolId: string,
  id: string,
  actor: { actorId: string },
  access: ThemeContext,
  version?: number,
): Promise<{ ok: true } | ThemeFailure> {
  void actor
  const theme = await getTheme(schoolId, id)
  if (!theme) return { ok: false, error: 'That theme could not be found.', status: 404 }
  const allowed = canManageTheme(access, theme)
  if (!allowed.ok) return allowed
  if (version !== undefined && theme.version !== version)
    return { ok: false, error: 'This theme changed. Refresh before deleting.', status: 409 }
  let query = admin().from('weekly_themes').delete().eq('school_id', schoolId).eq('id', id)
  if (version !== undefined) query = query.eq('version', version)
  const { data, error } = await query.select('id')
  if (error) return { ok: false, ...friendlyThemeError(error) }
  if (!data?.length) return { ok: false, error: 'This theme changed. Refresh before deleting.', status: 409 }
  return { ok: true }
}

/**
 * The theme to show for "today" in the school's time zone: a theme of one of `classIds` (first match
 * in the given order) wins over the school-wide theme. Returns null, never throws, when there is no
 * theme, the table does not exist yet, or anything fails (banners must not break a page).
 */
export async function loadCurrentTheme(
  schoolId: string,
  options: { classIds?: readonly string[]; now?: Date; timeZone?: string } = {},
): Promise<WeeklyTheme | null> {
  try {
    const timeZone = options.timeZone ?? (await getSchoolTimeZone(admin(), schoolId))
    const today = todayIn(timeZone, options.now ?? new Date())
    const week = weekStartFor(today)
    if (!week) return null
    const classIds = (options.classIds ?? []).filter(isThemeId)
    let query = admin().from('weekly_themes').select('*').eq('school_id', schoolId).eq('week_start', week)
    query = classIds.length ? query.or(`class_id.is.null,class_id.in.(${classIds.join(',')})`) : query.is('class_id', null)
    const { data, error } = await query.limit(ROW_LIMIT)
    if (error) {
      if (isMissingThemeSchema(error)) warnMissingOnce(error)
      else console.error('Weekly theme could not be loaded:', error.message)
      return null
    }
    const themes = await withSignedFiles(schoolId, (data ?? []) as WeeklyTheme[])
    for (const classId of classIds) {
      const hit = themeForDate(themes, today, { classId })
      if (hit?.class_id === classId) return hit
    }
    return themeForDate(themes, today)
  } catch (e) {
    console.error('Weekly theme could not be loaded:', e instanceof Error ? e.message : e)
    return null
  }
}
