import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSchoolTimeZone } from '@/lib/school-week'
import { addDays, localDateTime } from '@/lib/week-calendar'
import { listThemes } from '@/lib/weekly-theme-server'
import { isNewsletterId } from '@/lib/newsletter-access'
import { rangeError, type DraftSession, type DraftSkill, type Newsletter, type NewsletterInput, type NewsletterSummary } from '@/lib/newsletter'
import type { WeeklyTheme } from '@/lib/weekly-theme'

// Tenant-scoped newsletter data access (NL-1). Callers must already have authorized the actor
// (see newsletter-access.ts: operators only). The admin client bypasses RLS, so every query filters by
// school_id. Until supabase/migrations/20261207_newsletters.sql is applied the table does not exist:
// reads answer 503 with a plain message, and gatherNewsletterInputs never throws for a missing table.
//
// PRIVACY: gatherNewsletterInputs returns class-level facts only. Student ids, names, attendance and
// private notes are never selected into the values it returns.

type Admin = ReturnType<typeof createAdminClient>
const admin = (): Admin => createAdminClient()
const LIST_LIMIT = 200
const SESSION_LIMIT = 2000
const RECORD_LIMIT = 10000
const SCORE_LIMIT = 5000
const CHUNK = 100

export type NewsletterFailure = { ok: false; error: string; status: number }
type DbError = { message?: string; code?: string } | null | undefined

/** The table or function is not in the database yet (migration not applied). */
export function isMissingSchema(error: DbError): boolean {
  if (!error) return false
  const code = error.code ?? ''
  if (['42P01', '42883', 'PGRST205', 'PGRST202'].includes(code)) return true
  return /does not exist|schema cache|could not find the (table|function)/i.test(error.message ?? '')
}

const NOT_ON = "Newsletters aren't switched on for this school yet. Ask your Doodlepad administrator."

let warned = false
function warnMissingOnce(error: DbError) {
  if (warned) return
  warned = true
  console.error('newsletters is not available yet (apply 20261207_newsletters.sql):', error?.message ?? error?.code)
}

/** Maps database errors to messages an operator can act on. */
export function friendlyNewsletterError(error: DbError): { error: string; status: number } {
  const code = error?.code
  const message = error?.message || ''
  if (isMissingSchema(error)) return { error: NOT_ON, status: 503 }
  if (code === '42501') return { error: 'You do not have access to change this newsletter.', status: 403 }
  if (code === '40001') return { error: 'This newsletter changed. Refresh before saving.', status: 409 }
  if (code === '23505') return { error: 'This newsletter changed. Refresh before saving.', status: 409 }
  if (code === '23514' && message && !/violates check constraint/i.test(message)) return { error: message, status: 422 }
  if (code === '23514') return { error: 'Check the newsletter details and try again.', status: 422 }
  return { error: 'The newsletter could not be saved. Try again.', status: 500 }
}

const SUMMARY_COLUMNS =
  'id,school_id,class_id,title,date_from,date_to,status,sent_at,recipient_count,created_by,created_at,updated_at,version'

export async function listNewsletters(
  schoolId: string,
): Promise<{ ok: true; newsletters: NewsletterSummary[] } | NewsletterFailure> {
  const { data, error } = await admin()
    .from('newsletters')
    .select(SUMMARY_COLUMNS)
    .eq('school_id', schoolId)
    .order('updated_at', { ascending: false })
    .limit(LIST_LIMIT)
  if (error) {
    if (isMissingSchema(error)) {
      warnMissingOnce(error)
      return { ok: false, error: NOT_ON, status: 503 }
    }
    return { ok: false, error: 'Newsletters could not be loaded.', status: 500 }
  }
  return { ok: true, newsletters: (data ?? []) as NewsletterSummary[] }
}

export async function getNewsletter(
  schoolId: string,
  id: string,
): Promise<{ ok: true; newsletter: Newsletter } | NewsletterFailure> {
  if (!isNewsletterId(id)) return { ok: false, error: 'That newsletter could not be found.', status: 404 }
  const { data, error } = await admin().from('newsletters').select('*').eq('school_id', schoolId).eq('id', id).maybeSingle()
  if (error) {
    if (isMissingSchema(error)) {
      warnMissingOnce(error)
      return { ok: false, error: NOT_ON, status: 503 }
    }
    return { ok: false, error: 'The newsletter could not be loaded.', status: 500 }
  }
  if (!data) return { ok: false, error: 'That newsletter could not be found.', status: 404 }
  return { ok: true, newsletter: data as Newsletter }
}

/** Creates (id omitted, version 0) or updates (id and current version) a draft. The database checks access, ownership and status. */
export async function saveNewsletter(params: {
  schoolId: string
  actorId: string
  id: string | null
  input: NewsletterInput
  version: number
}): Promise<{ ok: true; newsletter: Newsletter } | NewsletterFailure> {
  const data: Record<string, unknown> = {
    title: params.input.title,
    date_from: params.input.date_from,
    date_to: params.input.date_to,
    sections: params.input.sections,
  }
  if (params.input.class_id) data.class_id = params.input.class_id
  if (params.id) data.id = params.id
  const { data: row, error } = await admin().rpc('save_newsletter', {
    p_actor: params.actorId,
    p_school: params.schoolId,
    p_data: data,
    p_version: params.version,
  })
  if (error) return { ok: false, ...friendlyNewsletterError(error) }
  return { ok: true, newsletter: row as Newsletter }
}

/** Deletes one DRAFT in this school. Sent newsletters can never be deleted (422). */
export async function deleteDraft(schoolId: string, id: string): Promise<{ ok: true } | NewsletterFailure> {
  const found = await getNewsletter(schoolId, id)
  if (!found.ok) return found
  if (found.newsletter.status !== 'draft') return { ok: false, error: 'Sent newsletters cannot be deleted.', status: 422 }
  const { data, error } = await admin()
    .from('newsletters')
    .delete()
    .eq('school_id', schoolId)
    .eq('id', id)
    .eq('status', 'draft')
    .select('id')
  if (error) {
    if (isMissingSchema(error)) return { ok: false, error: NOT_ON, status: 503 }
    return { ok: false, error: 'The draft could not be deleted. Try again.', status: 500 }
  }
  if (!data?.length) return { ok: false, error: 'This newsletter changed. Refresh before deleting.', status: 409 }
  return { ok: true }
}

// ---------------------------------------------------------------------------------------------
// Auto-fill inputs

export type NewsletterInputs = {
  themes: WeeklyTheme[]
  sessions: DraftSession[]
  skills: DraftSkill[]
}

const chunks = <T,>(items: readonly T[], size: number): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/** Reads a table; a missing table gives an empty result, any other failure is logged and also gives empty. */
function rowsOrEmpty<T>(res: { data: unknown; error: DbError }, label: string): T[] {
  if (res.error) {
    if (!isMissingSchema(res.error)) console.error(`Newsletter auto-fill: ${label} could not be loaded:`, res.error.message)
    return []
  }
  return (res.data ?? []) as T[]
}

/**
 * Loads the class-level facts for buildNewsletterDraft over from..to (school-local dates): weekly
 * themes, activity titles of sessions that were not cancelled, and skill or goal names with counts.
 * Missing optional tables (weekly_themes, gradebook) give empty arrays; this never throws for them.
 */
export async function gatherNewsletterInputs(
  schoolId: string,
  options: { from: string; to: string; classId?: string | null },
): Promise<NewsletterInputs> {
  const empty: NewsletterInputs = { themes: [], sessions: [], skills: [] }
  if (rangeError({ from: options.from, to: options.to })) return empty
  const { from, to } = options
  const classId = options.classId || null

  let themes: WeeklyTheme[] = []
  try {
    themes = await listThemes(schoolId, { from, to, classId })
  } catch {
    themes = []
  }

  const db = admin()
  let timeZone = 'UTC'
  try {
    timeZone = await getSchoolTimeZone(db, schoolId)
  } catch {
    timeZone = 'UTC'
  }

  // Sessions: filter the instant by a padded window, then keep those whose school-local date is in range.
  let sessionQuery = db
    .from('learning_sessions')
    .select('id,class_id,starts_at,activity_snapshot')
    .eq('school_id', schoolId)
    .neq('status', 'cancelled')
    .gte('starts_at', `${addDays(from, -1)}T00:00:00Z`)
    .lt('starts_at', `${addDays(to, 2)}T00:00:00Z`)
  if (classId) sessionQuery = sessionQuery.eq('class_id', classId)
  const sessionRows = rowsOrEmpty<{
    id: string
    class_id: string
    starts_at: string
    activity_snapshot: { title?: unknown } | null
  }>(await sessionQuery.order('starts_at').limit(SESSION_LIMIT), 'sessions')

  const inRange = sessionRows
    .map((s) => ({ ...s, date: localDateTime(s.starts_at, timeZone).date }))
    .filter((s) => s.date >= from && s.date <= to)

  const classNames = new Map<string, string>()
  if (inRange.length) {
    let classQuery = db.from('school_classes').select('id,name').eq('school_id', schoolId)
    if (classId) classQuery = classQuery.eq('id', classId)
    for (const c of rowsOrEmpty<{ id: string; name: string }>(await classQuery.limit(1000), 'classes'))
      classNames.set(c.id, c.name)
  }

  const sessions: DraftSession[] = []
  for (const s of inRange) {
    const title = s.activity_snapshot && typeof s.activity_snapshot.title === 'string' ? s.activity_snapshot.title : ''
    if (title.trim()) sessions.push({ date: s.date, className: classNames.get(s.class_id) ?? '', title })
  }

  // Skills: goal text from the learning records of those sessions, counted. student_id is never selected.
  const goalCounts = new Map<string, number>()
  const sessionIds = inRange.map((s) => s.id)
  for (const ids of chunks(sessionIds, CHUNK)) {
    const records = rowsOrEmpty<{ goal_refs: unknown }>(
      await db.from('learning_records').select('goal_refs').eq('school_id', schoolId).in('session_id', ids).limit(RECORD_LIMIT),
      'records',
    )
    for (const r of records) {
      if (!Array.isArray(r.goal_refs)) continue
      for (const g of r.goal_refs) {
        if (typeof g !== 'string' || !g.trim()) continue
        const key = g.trim()
        goalCounts.set(key, (goalCounts.get(key) ?? 0) + 1)
      }
    }
  }
  const skills: DraftSkill[] = [...goalCounts].map(([name, count]) => ({ name, count }))

  // Gradebook skills assessed in the range: skill name and number of scores only. Silent if the tables are missing.
  let scoreQuery = db
    .from('gradebook_scores')
    .select('skill_id')
    .eq('school_id', schoolId)
    .gte('assessed_on', from)
    .lte('assessed_on', to)
  if (classId) scoreQuery = scoreQuery.eq('class_id', classId)
  const scores = rowsOrEmpty<{ skill_id: string }>(await scoreQuery.limit(SCORE_LIMIT), 'gradebook scores')
  if (scores.length) {
    const perSkill = new Map<string, number>()
    for (const s of scores) perSkill.set(s.skill_id, (perSkill.get(s.skill_id) ?? 0) + 1)
    for (const ids of chunks([...perSkill.keys()], CHUNK)) {
      const names = rowsOrEmpty<{ id: string; name: string }>(
        await db.from('gradebook_skills').select('id,name').eq('school_id', schoolId).in('id', ids).limit(CHUNK),
        'gradebook skills',
      )
      for (const n of names) skills.push({ name: n.name, count: perSkill.get(n.id) ?? 0 })
    }
  }

  return { themes, sessions, skills }
}
