import type { ModuleVisibility } from '@/lib/modules'
import { newslettersEnabled, rangeError, validateNewsletterInput, type NewsletterInput } from '@/lib/newsletter'

// Pure request rules for the newsletter API (NL-1). No Next or Supabase imports, so the routes stay
// thin and every decision here is unit tested. Newsletters are OPERATOR ONLY: teachers, students
// and parents get 403. The school never comes from the request.

export type NewsletterClass = { id: string }
export type NewsletterContext<K extends NewsletterClass = NewsletterClass> = {
  role: string
  moduleVisibility: Partial<ModuleVisibility> | null | undefined
  /** Operator: every class in the school. */
  classes: readonly K[]
}
export type Denied = { ok: false; status: number; error: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isNewsletterId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value)

const bad = (error: string, status = 422): Denied => ({ ok: false, status, error })
const asObject = (body: unknown) =>
  (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>

/** Role and module gate shared by every newsletter route and the page. */
export function authorizeNewsletterAccess(ctx: Pick<NewsletterContext, 'role' | 'moduleVisibility'>): { ok: true } | Denied {
  if (ctx.role !== 'operator') return { ok: false, status: 403, error: 'Only school leaders can manage newsletters.' }
  if (!newslettersEnabled(ctx.moduleVisibility))
    return { ok: false, status: 403, error: 'Messages and announcements are not turned on for your school.' }
  return { ok: true }
}

/** Gate plus: a named class must belong to the operator's school (else 404). No class means all families. */
export function authorizeNewsletterAudience(
  ctx: NewsletterContext,
  classId: string | null | undefined,
): { ok: true; classId: string | null } | Denied {
  const gate = authorizeNewsletterAccess(ctx)
  if (!gate.ok) return gate
  if (classId === null || classId === undefined || classId === '') return { ok: true, classId: null }
  if (!isNewsletterId(classId)) return bad('Choose a class.', 400)
  if (!ctx.classes.some((c) => c.id === classId)) return bad('That class could not be found.', 404)
  return { ok: true, classId }
}

export type ParsedDraftRequest = { ok: true; value: { from: string; to: string; classId: string | null } } | Denied

/** POST /api/newsletters/draft body: { from, to, classId? }. Any school_id in the body is ignored. */
export function parseDraftRequest(body: unknown): ParsedDraftRequest {
  const b = asObject(body)
  const problem = rangeError({ from: b.from, to: b.to })
  if (problem) return bad(problem, 400)
  let classId: string | null = null
  if (b.classId !== undefined && b.classId !== null && b.classId !== '') {
    if (!isNewsletterId(b.classId)) return bad('Choose a class.', 400)
    classId = b.classId
  }
  return { ok: true, value: { from: b.from as string, to: b.to as string, classId } }
}

export type ParsedSaveRequest =
  | { ok: true; value: { id: string | null; version: number; input: NewsletterInput } }
  | Denied

/**
 * POST /api/newsletters body: { id?, classId?, title, dateFrom, dateTo, sections, version? }. Omit id and
 * version (or send 0) to create a draft; send both to update. A school_id (or any other key) is ignored.
 */
export function parseSaveRequest(body: unknown): ParsedSaveRequest {
  const b = asObject(body)
  let id: string | null = null
  if (b.id !== undefined && b.id !== null && b.id !== '') {
    if (!isNewsletterId(b.id)) return bad('Choose a newsletter.', 400)
    id = b.id
  }
  let version = 0
  if (b.version !== undefined && b.version !== null) {
    if (typeof b.version !== 'number' || !Number.isInteger(b.version) || b.version < 0)
      return bad('Refresh the page before editing this newsletter.', 409)
    version = b.version
  }
  if (id === null && version !== 0) return bad('Refresh the page before editing this newsletter.', 409)
  if (id !== null && version < 1) return bad('Refresh the page before editing this newsletter.', 409)
  const checked = validateNewsletterInput({
    title: b.title,
    date_from: b.dateFrom,
    date_to: b.dateTo,
    class_id: b.classId,
    sections: b.sections,
  })
  if (!checked.ok) return bad(checked.errors[0])
  return { ok: true, value: { id, version, input: checked.value } }
}

// ---------------------------------------------------------------------------------------------
// Sending (NL-2)

export type SendMode = 'test' | 'all'
export type ParsedSendRequest = { ok: true; value: { id: string; version: number; mode: SendMode; confirm: boolean } } | Denied

/**
 * POST /api/newsletters/send body: { id, version, mode: 'test' | 'all', confirm? }. Any other key (a school
 * id, recipients, sections) is ignored on purpose: the school comes from the session, the content from
 * the saved row and the recipients from the database.
 */
export function parseSendRequest(body: unknown): ParsedSendRequest {
  const b = asObject(body)
  if (!isNewsletterId(b.id)) return bad('Choose a newsletter.', 400)
  if (typeof b.version !== 'number' || !Number.isInteger(b.version) || b.version < 1)
    return bad('Save the newsletter before sending it.', 409)
  if (b.mode !== 'test' && b.mode !== 'all') return bad('Choose how to send.', 400)
  if (b.confirm !== undefined && typeof b.confirm !== 'boolean') return bad('Confirm before sending.', 400)
  return { ok: true, value: { id: b.id, version: b.version, mode: b.mode, confirm: b.confirm === true } }
}

/** Operators only, with the communication module on. Teachers, students and parents get 403. */
export function authorizeSend(ctx: Pick<NewsletterContext, 'role' | 'moduleVisibility'>): { ok: true } | Denied {
  return authorizeNewsletterAccess(ctx)
}

export const EMAIL_NOT_SET_UP = "Email isn't set up yet, so nothing was sent."

export type SendPlan = { ok: true; action: 'send_test' | 'send_all' } | Denied

/**
 * Decides what a send request may do. 'test' only ever sends one copy to the signed-in operator and
 * never changes the newsletter. 'all' needs confirm === true, the current version, a draft, a working
 * email setup and at least one recipient; only then does the route mark the newsletter sent (first)
 * and send. Every refusal happens before anything is marked or sent.
 */
export function sendPlan(input: {
  mode: SendMode
  confirm: boolean
  version: number
  newsletter: { status: string; version: number }
  emailConfigured: boolean
  recipientCount: number
}): SendPlan {
  const { mode, newsletter } = input
  if (mode === 'all' && newsletter.status === 'sending') return bad('This newsletter is being sent right now.', 409)
  if (mode === 'all' && newsletter.status === 'sent') return bad('This newsletter was already sent.', 422)
  // draft sends now; scheduled and failed are "Send now" (the route claims them first).
  if (input.version !== newsletter.version)
    return bad('This newsletter changed. Reopen it, check it and save before sending.', 409)
  if (mode === 'all' && input.confirm !== true) return bad('Confirm before sending to families.', 400)
  if (!input.emailConfigured) return bad(EMAIL_NOT_SET_UP, 503)
  if (mode === 'test') return { ok: true, action: 'send_test' }
  if (!Number.isInteger(input.recipientCount) || input.recipientCount < 1)
    return bad('There are no families to send this to yet.', 422)
  return { ok: true, action: 'send_all' }
}
