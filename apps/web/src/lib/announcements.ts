export const AUDIENCES = ['all', 'parents', 'students', 'staff'] as const
export type Audience = (typeof AUDIENCES)[number]

export const TITLE_MAX = 120
export const BODY_MAX = 50000

export type AnnouncementInput = {
  title?: string
  body?: string
  audience?: Audience
  is_pinned?: boolean
  /** ISO timestamp, or null to clear an expiry. Left out when the request did not mention it. */
  expires_at?: string | null
  /** The one class this is for. Set when posting and never changed. Null or missing means the whole school. */
  class_id?: string | null
  /** Multiple classes this announcement is broadcast to. */
  class_ids?: string[]
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Parsed = { ok: true; value: AnnouncementInput } | { ok: false; error: string }

/**
 * Checks an announcement request and keeps only the fields we allow, so a request cannot set
 * other columns (school, dates, ids). With `partial`, missing fields are left out for an update.
 */
export function parseAnnouncement(raw: unknown, { partial = false, now = new Date() } = {}): Parsed {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Send the announcement details.' }
  const input = raw as Record<string, unknown>
  const value: AnnouncementInput = {}

  if (!partial || 'title' in input) {
    const title = typeof input.title === 'string' ? input.title.trim() : ''
    if (!title) return { ok: false, error: 'Add a title.' }
    if (title.length > TITLE_MAX) return { ok: false, error: `Keep the title under ${TITLE_MAX} characters.` }
    value.title = title
  }
  if (!partial || 'body' in input) {
    const body = typeof input.body === 'string' ? input.body.trim() : ''
    if (!body) return { ok: false, error: 'Write a message.' }
    if (body.length > BODY_MAX) return { ok: false, error: `Keep the message under ${BODY_MAX} characters.` }
    value.body = body
  }
  if ('audience' in input || !partial) {
    const audience = input.audience === undefined && !partial ? 'all' : input.audience
    if (!AUDIENCES.includes(audience as Audience)) return { ok: false, error: 'Choose who this is for.' }
    value.audience = audience as Audience
  }
  // Classes chosen when posting. Class announcements go to the families of those children.
  if (!partial && input.class_ids !== undefined && input.class_ids !== null) {
    if (!Array.isArray(input.class_ids)) return { ok: false, error: 'Choose classes from the list.' }
    const ids = (input.class_ids as unknown[]).filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    for (const cid of ids) {
      if (!UUID.test(cid)) return { ok: false, error: 'Choose valid classes from the list.' }
    }
    if (ids.length > 0) {
      if (value.audience === 'students')
        return { ok: false, error: 'Class announcements go to families, not to students alone.' }
      value.class_ids = [...new Set(ids)]
      if (!value.class_id) value.class_id = value.class_ids[0]
      if (value.audience !== 'staff') value.audience = 'parents'
    }
  }

  // A single class chosen when posting.
  if (!partial && input.class_id !== undefined && input.class_id !== null && input.class_id !== '') {
    if (typeof input.class_id !== 'string' || !UUID.test(input.class_id))
      return { ok: false, error: 'Choose a class from the list.' }
    if (value.audience === 'students')
      return { ok: false, error: 'Class announcements go to families, not to students alone.' }
    value.class_id = input.class_id
    if ('class_ids' in input && (!value.class_ids || value.class_ids.length === 0)) {
      value.class_ids = [input.class_id]
    }
    if (value.audience !== 'staff') value.audience = 'parents'
  }
  if ('is_pinned' in input) {
    if (typeof input.is_pinned !== 'boolean') return { ok: false, error: 'Important must be on or off.' }
    value.is_pinned = input.is_pinned
  }
  if ('expires_at' in input) {
    if (input.expires_at === null || input.expires_at === '') value.expires_at = null
    else {
      const when = typeof input.expires_at === 'string' ? new Date(input.expires_at) : null
      if (!when || Number.isNaN(when.getTime())) return { ok: false, error: 'Choose a valid end date.' }
      if (when <= now) return { ok: false, error: 'The end date must be in the future.' }
      value.expires_at = when.toISOString()
    }
  }
  return { ok: true, value }
}

/** True once an announcement has passed its end date. */
export function isExpired(a: { expires_at?: string | null }, now = new Date()) {
  return Boolean(a.expires_at) && new Date(a.expires_at as string) <= now
}

/** True when a family with children in these classes should see the announcement. */
export function visibleToClasses(a: { class_id?: string | null }, classIds: string[]) {
  return !a.class_id || classIds.includes(a.class_id)
}

/**
 * PostgREST filter for school-wide announcements plus those for the given classes. The ids come
 * from our own database, never from a request.
 */
export const classFilter = (classIds: string[]) =>
  classIds.length ? `class_id.is.null,class_id.in.(${classIds.join(',')})` : 'class_id.is.null'

/**
 * PostgREST filter for what a teacher sees: announcements for everyone, plus those for the
 * classes they teach. The ids come from our own database, never from a request.
 */
export const teacherFilter = (classIds: string[]) =>
  classIds.length
    ? `and(class_id.is.null,audience.in.(all,staff)),class_id.in.(${classIds.join(',')})`
    : 'and(class_id.is.null,audience.in.(all,staff))'
