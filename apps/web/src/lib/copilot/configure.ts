/**
 * Shared helpers for the Copilot configure tools (create_class, add_students_to_class,
 * add_child_to_family, list_staff, list_curriculum_plans) and the schedule_session preview.
 *
 * SECURITY: every query is scoped by `ctx.schoolId`. Ids always come from the database, never from
 * the model's say-so: a helper returns only the rows that belong to this school.
 */
import { cleanName, cleanTitle, personName } from '@/lib/copilot/lookup'
import { isUuid } from '@/lib/curriculum'

/** Injectable clock for time-sensitive previews. Tests replace `clock.now`. */
export const clock: { now: () => Date } = { now: () => new Date() }

interface DbCtx {
  schoolId: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any
}

// ---- time zones ------------------------------------------------------------------------------

/** A valid IANA time zone, or 'UTC'. Never throws; safe to put in a prompt. */
export function safeTimeZone(tz: unknown): string {
  if (typeof tz === 'string' && /^[A-Za-z0-9_+\-/]{1,64}$/.test(tz)) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz })
      return tz
    } catch {
      /* fall through */
    }
  }
  return 'UTC'
}

interface Parts {
  y: number
  mo: number
  d: number
  h: number
  mi: number
  s: number
  weekday: string
}

function partsOf(ms: number, tz: string): Parts {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const get: Record<string, string> = {}
  for (const p of f.formatToParts(new Date(ms))) get[p.type] = p.value
  return {
    y: Number(get.year),
    mo: Number(get.month),
    d: Number(get.day),
    h: Number(get.hour) % 24,
    mi: Number(get.minute),
    s: Number(get.second),
    weekday: get.weekday,
  }
}

/** Offset of `tz` from UTC at instant `ms`, in milliseconds (east is positive). */
function offsetMs(ms: number, tz: string): number {
  const p = partsOf(ms, tz)
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000
}

const pad = (n: number) => String(n).padStart(2, '0')

function offsetLabel(ms: number, tz: string): string {
  const mins = Math.round(offsetMs(ms, tz) / 60000)
  const sign = mins < 0 ? '-' : '+'
  const abs = Math.abs(mins)
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

/** "Thursday 2026-11-19 14:05 (America/Toronto, UTC-05:00)". */
export function describeNow(now: Date, tz: unknown): string {
  const zone = safeTimeZone(tz)
  const ms = now.getTime()
  if (!Number.isFinite(ms)) return `unknown (${zone})`
  const p = partsOf(ms, zone)
  return `${p.weekday} ${p.y}-${pad(p.mo)}-${pad(p.d)} ${pad(p.h)}:${pad(p.mi)} (${zone}, UTC${offsetLabel(ms, zone)})`
}

/** "Tuesday, November 24, 2026 at 10:00 AM EST" in the school's zone. */
export function formatInZone(ms: number, tz: unknown): string {
  const zone = safeTimeZone(tz)
  return new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(ms))
}

export type ParsedStart = { ok: true; ms: number; iso: string; assumedZone: boolean } | { ok: false; error: string }

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i

/**
 * Parses an ISO-8601 date-time. With an offset (or Z) it is exact. Without one, the wall-clock time
 * is read in the school's zone (the model is told to send an offset, this is the safety net).
 * Date-only values are rejected: a session needs a time.
 */
export function parseStartsAt(value: unknown, tz: unknown): ParsedStart {
  const zone = safeTimeZone(tz)
  const bad: ParsedStart = { ok: false, error: 'I could not read that start time. Give me the date and time, for example Tuesday at 10:00 AM.' }
  if (typeof value !== 'string') return bad
  const m = ISO_RE.exec(value.trim())
  if (!m) return bad
  const [y, mo, d, h, mi] = [m[1], m[2], m[3], m[4], m[5]].map(Number)
  const s = m[6] ? Number(m[6]) : 0
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return bad
  const wall = Date.UTC(y, mo - 1, d, h, mi, s)
  const check = new Date(wall)
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return bad // e.g. Feb 30
  let ms: number
  let assumedZone = false
  if (m[7]) {
    const off = m[7].toUpperCase()
    let delta = 0
    if (off !== 'Z') {
      const digits = off.replace(':', '')
      const sign = digits[0] === '-' ? -1 : 1
      const oh = Number(digits.slice(1, 3))
      const om = digits.length > 3 ? Number(digits.slice(3, 5)) : 0
      if (oh > 14 || om > 59) return bad
      delta = sign * (oh * 60 + om) * 60_000
    }
    ms = wall - delta
  } else {
    assumedZone = true
    const first = offsetMs(wall, zone)
    ms = wall - first
    const second = offsetMs(ms, zone)
    if (second !== first) ms = wall - second
  }
  if (!Number.isFinite(ms)) return bad
  return { ok: true, ms, iso: new Date(ms).toISOString(), assumedZone }
}

// ---- database lookups ---------------------------------------------------------------------------

/** Distinct, valid UUIDs only. Returns null when any entry is not a UUID. */
export function uniqueUuids(values: unknown): string[] | null {
  if (!Array.isArray(values)) return null
  if (!values.every(isUuid)) return null
  return [...new Set(values as string[])]
}

export interface SchoolStudent {
  id: string
  name: string
  status: string
  admissionStatus: string
}

/** Students of this school among `ids`. Missing or foreign ids are simply absent. */
export async function loadStudentsByIds(ctx: DbCtx, ids: string[]): Promise<SchoolStudent[] | null> {
  if (ids.length === 0) return []
  const { data, error } = await ctx.admin
    .from('students')
    .select('id,first_name,last_name,status,admission_status')
    .eq('school_id', ctx.schoolId)
    .in('id', ids)
  if (error) return null
  return ((data || []) as Array<Record<string, unknown>>).map((s) => ({
    id: String(s.id),
    name: cleanName(personName(s.first_name, s.last_name)),
    status: typeof s.status === 'string' ? s.status : '',
    admissionStatus: typeof s.admission_status === 'string' ? s.admission_status : '',
  }))
}

export interface SchoolStaff {
  id: string
  name: string
  role: string
  status: string
}

export async function loadStaffByIds(ctx: DbCtx, ids: string[]): Promise<SchoolStaff[] | null> {
  if (ids.length === 0) return []
  const { data, error } = await ctx.admin
    .from('staff_members')
    .select('id,name,role,status')
    .eq('school_id', ctx.schoolId)
    .in('id', ids)
  if (error) return null
  return ((data || []) as Array<Record<string, unknown>>).map((s) => ({
    id: String(s.id),
    name: cleanName(s.name),
    role: typeof s.role === 'string' ? s.role : '',
    status: typeof s.status === 'string' ? s.status : '',
  }))
}

export interface SchoolPlan {
  id: string
  title: string
  subjectId: string
  unitCount: number
}

export async function loadPlansByIds(ctx: DbCtx, ids: string[]): Promise<SchoolPlan[] | null> {
  if (ids.length === 0) return []
  const { data, error } = await ctx.admin
    .from('curriculum_plans')
    .select('id,title,subject_id,units')
    .eq('school_id', ctx.schoolId)
    .in('id', ids)
  if (error) return null
  return ((data || []) as Array<Record<string, unknown>>).map((p) => ({
    id: String(p.id),
    title: cleanTitle(p.title),
    subjectId: String(p.subject_id ?? ''),
    unitCount: Array.isArray(p.units) ? p.units.length : 0,
  }))
}

/** "A, B and C". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

// ---- shared preview/run validation for class tools -------------------------------------------------

export type Checked<T> = { ok: true; value: T } | { ok: false; reply: string; status: number }

const refuse = (reply: string, status = 400): { ok: false; reply: string; status: number } => ({ ok: false, reply, status })
const LOOKUP_FAILED = 'I could not check that against your school records just now. Please try again in a moment.'

/** Every id must be an active student of this school who has finished admission. */
export async function checkClassStudents(ctx: DbCtx, ids: string[]): Promise<Checked<SchoolStudent[]>> {
  const found = await loadStudentsByIds(ctx, ids)
  if (found === null) return refuse(LOOKUP_FAILED, 503)
  if (found.length !== ids.length)
    return refuse('I could not match one or more of those students to your school records. Tell me their names and I will look them up again.', 404)
  const inactive = found.filter((s) => s.status !== 'active')
  if (inactive.length)
    return refuse(`${joinNames(inactive.map((s) => s.name))} ${inactive.length === 1 ? 'is' : 'are'} not an active student, so they cannot be placed in a class.`)
  // Mirrors the classes API: children still waiting on their admission fee cannot be placed in a class.
  const waiting = found.filter((s) => s.admissionStatus === 'pending_payment')
  if (waiting.length)
    return refuse(
      `${joinNames(waiting.map((s) => s.name))} ${waiting.length === 1 ? 'has' : 'have'} not completed admission yet (the admission fee is unpaid). Admit them first, then add them to a class.`,
    )
  const order = new Map(ids.map((id, i) => [id, i]))
  return { ok: true, value: [...found].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)) }
}

/** Every id must be a teacher/guide of this school who is not inactive. */
export async function checkClassGuides(ctx: DbCtx, ids: string[]): Promise<Checked<SchoolStaff[]>> {
  const found = await loadStaffByIds(ctx, ids)
  if (found === null) return refuse(LOOKUP_FAILED, 503)
  if (found.length !== ids.length)
    return refuse('I could not match one or more of those guides to your staff list. Tell me who should lead the class and I will look them up.', 404)
  const notGuides = found.filter((s) => s.role !== 'teacher_guide' || s.status === 'inactive')
  if (notGuides.length)
    return refuse(`${joinNames(notGuides.map((s) => s.name))} cannot lead a class right now (they are not an active guide).`)
  const order = new Map(ids.map((id, i) => [id, i]))
  return { ok: true, value: [...found].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)) }
}

/** Every id must be a plan of this school, and the plans must cover different subjects (one curriculum per subject). */
export async function checkClassPlans(ctx: DbCtx, ids: string[]): Promise<Checked<SchoolPlan[]>> {
  const found = await loadPlansByIds(ctx, ids)
  if (found === null) return refuse(LOOKUP_FAILED, 503)
  if (found.length !== ids.length)
    return refuse('I could not match one or more of those curriculum plans to your school. Ask me to list the plans and pick from those.', 404)
  if (new Set(found.map((p) => p.subjectId)).size !== found.length)
    return refuse('A class can have only one curriculum plan per subject. Pick plans from different subjects.')
  const order = new Map(ids.map((id, i) => [id, i]))
  return { ok: true, value: [...found].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)) }
}

/** Maps a school_classes write error to the same message and status the classes API uses. */
export function classSaveError(error: { code?: string } | null | undefined): { status: number; error: string } {
  const code = error?.code ?? ''
  if (code === '23505') return { status: 409, error: 'A class with that name already exists. Choose another name.' }
  if (code === '23514')
    return {
      status: 400,
      error:
        'Check students, teachers and subject assignments. Choose people and curricula from your school, with one curriculum per subject. An active class also needs at least one guide.',
    }
  if (['42P01', 'PGRST205'].includes(code)) return { status: 503, error: 'Classes are not available yet. Please contact your school administrator.' }
  if (code === '42501') return { status: 403, error: 'Only the school owner can change classes.' }
  return { status: 503, error: 'Your class could not be saved. Please try again.' }
}

export const VERSION_CONFLICT = 'This class changed in another window. Reload the class and try again.'

/** Collapses whitespace, matching validateClass. */
export const normalizeClassName = (name: string) => name.replace(/\s+/g, ' ').trim()

/** Names in a card line: first few, then "and N more". */
export function summarizeNames(names: string[], max = 8): string {
  if (names.length <= max) return names.join(', ')
  return `${names.slice(0, max).join(', ')} and ${names.length - max} more`
}

/** True when an active class of this school already has this name (the same rule as the unique index). */
export async function activeClassNameTaken(ctx: DbCtx, name: string): Promise<boolean | null> {
  const { data, error } = await ctx.admin.from('school_classes').select('id,name').eq('school_id', ctx.schoolId).eq('archived', false)
  if (error) return null
  const wanted = normalizeClassName(name).toLowerCase()
  return ((data || []) as Array<{ name?: unknown }>).some((c) => typeof c.name === 'string' && normalizeClassName(c.name).toLowerCase() === wanted)
}
