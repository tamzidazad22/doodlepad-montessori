import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { isVersionConflictCode } from '@/lib/db-errors'
import { getSchoolTimeZone } from '@/lib/school-time-zone'
import { isNewsletterId } from '@/lib/newsletter-access'
import { rangeError, type Newsletter, type NewsletterInput, type NewsletterSummary } from '@/lib/newsletter'
import { parseTargetAudiences, parseTargetGroupIds, type ExternalAudienceTag, type TargetAudienceKey } from '@/lib/external-audience'
import { getProspectiveInquiryEmails, listSchoolAudienceGroups, listSchoolSubscribers } from '@/lib/newsletter-subscribers-server'

// Tenant-scoped newsletter data access (NL-1). Callers must already have authorized the actor
// (see newsletter-access.ts: operators only). The admin client bypasses RLS, so every query filters by
// school_id. Until supabase/migrations/20261207_newsletters.sql is applied the table does not exist:
// reads answer 503 with a plain message.
//
// PRIVACY: only family email addresses leave this module for sending, never student ids or names.

type Admin = ReturnType<typeof createAdminClient>
const admin = (): Admin => createAdminClient()
const LIST_LIMIT = 200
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
  if (isVersionConflictCode(code)) return { error: 'This newsletter changed. Refresh before saving.', status: 409 }
  if (code === '23505') return { error: 'This newsletter changed. Refresh before saving.', status: 409 }
  if (code === '23514' && message && !/violates check constraint/i.test(message)) return { error: message, status: 422 }
  if (code === '23514') return { error: 'Check the newsletter details and try again.', status: 422 }
  return { error: 'The newsletter could not be saved. Try again.', status: 500 }
}

const SUMMARY_COLUMNS =
  'id,school_id,class_id,title,date_from,date_to,status,sent_at,recipient_count,created_by,created_at,updated_at,version'
// Added by the schedule migration; the list falls back to SUMMARY_COLUMNS until it is applied.
const SCHEDULE_SUMMARY_COLUMNS = `${SUMMARY_COLUMNS},scheduled_for,last_error`

export async function listNewsletters(
  schoolId: string,
): Promise<{ ok: true; newsletters: NewsletterSummary[] } | NewsletterFailure> {
  const query = (columns: string) =>
    admin().from('newsletters').select(columns).eq('school_id', schoolId).order('updated_at', { ascending: false }).limit(LIST_LIMIT)
  let { data, error } = await query(SCHEDULE_SUMMARY_COLUMNS)
  // Schedule columns missing (migration not applied yet): list without them.
  if (error && ['42703', 'PGRST204'].includes(error.code ?? '')) ({ data, error } = await query(SUMMARY_COLUMNS))
  if (error) {
    if (isMissingSchema(error)) {
      warnMissingOnce(error)
      return { ok: false, error: NOT_ON, status: 503 }
    }
    return { ok: false, error: 'Newsletters could not be loaded.', status: 500 }
  }
  return { ok: true, newsletters: (data ?? []) as unknown as NewsletterSummary[] }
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
  const hasCta = params.input.sections.some((s) => s.kind === 'cta' || s.button_text || s.button_url)
  const rpcSections = hasCta
    ? params.input.sections.map((s) => (s.kind === 'cta' ? { id: s.id, kind: 'text', heading: s.heading, body: s.body, ...(s.imageUrl ? { imageUrl: s.imageUrl } : {}), ...(s.imageCaption ? { imageCaption: s.imageCaption } : {}) } : s))
    : params.input.sections
  const data: Record<string, unknown> = {
    title: params.input.title,
    date_from: params.input.date_from,
    date_to: params.input.date_to,
    sections: rpcSections,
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
  const savedRow = row as Newsletter
  if (hasCta) {
    const { data: updated, error: patchErr } = await admin()
      .from('newsletters')
      .update({ sections: params.input.sections })
      .eq('id', savedRow.id)
      .eq('school_id', params.schoolId)
      .select('*')
      .maybeSingle()
    if (!patchErr && updated) return { ok: true, newsletter: updated as Newsletter }
  }
  return { ok: true, newsletter: savedRow }
}

/** Deletes one DRAFT in this school. Sent newsletters can never be deleted (422). */
export async function deleteDraft(schoolId: string, id: string): Promise<{ ok: true } | NewsletterFailure> {
  const found = await getNewsletter(schoolId, id)
  if (!found.ok) return found
  if (found.newsletter.status !== 'draft') return { ok: false, error: 'Only drafts can be deleted. Cancel the schedule first to return it to a draft.', status: 422 }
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

/**
 * Atomic draft -> sent transition (the double-send guard). The route sends email only after this
 * succeeds. 409: the version is stale; 422: already sent; 403: not an operator of this school.
 */
export async function markNewsletterSent(params: {
  schoolId: string
  actorId: string
  id: string
  version: number
  recipientCount: number
}): Promise<{ ok: true; newsletter: Newsletter } | NewsletterFailure> {
  const { data: row, error } = await admin().rpc('mark_newsletter_sent', {
    p_actor: params.actorId,
    p_school: params.schoolId,
    p_id: params.id,
    p_version: params.version,
    p_recipient_count: params.recipientCount,
  })
  if (error) {
    if (isVersionConflictCode(error.code)) return { ok: false, error: 'This newsletter changed. Reopen it, check it and save before sending.', status: 409 }
    if (error.code === '23514') return { ok: false, error: 'This newsletter was already sent.', status: 422 }
    if (error.code === '42501') return { ok: false, error: 'You do not have access to send this newsletter.', status: 403 }
    if (isMissingSchema(error)) return { ok: false, error: NOT_ON, status: 503 }
    return { ok: false, error: 'The newsletter could not be sent. Nothing was sent. Try again.', status: 500 }
  }
  return { ok: true, newsletter: row as Newsletter }
}

// ---------------------------------------------------------------------------------------------
// Recipients (NL-2)

/** Most families one newsletter is emailed to, the same cap as announcements. */
export const MAX_RECIPIENTS = 200
const FAMILY_ROWS = 1000
// The class name and its roster of child ids. The ids stay on the server: they are only used to find
// families, and only emails (never ids or names) are returned.
const CLASS_ROSTER = 'name,student_ids'

export type NewsletterRecipients = {
  ok: true
  /** De-duplicated, lowercase, at most MAX_RECIPIENTS. SERVER ONLY: the browser only ever gets a count. */
  emails: string[]
  /** Distinct families before the cap. */
  total: number
  className: string | null
}

/**
 * The active families a newsletter goes to: every active family when classId is null, otherwise the
 * families of the active children in that (not archived) class. Mirrors the announcements route (that
 * route is deliberately left untouched, so this logic is duplicated here). Every query filters by school_id.
 */
export async function resolveNewsletterRecipients(
  schoolId: string,
  classId: string | null,
): Promise<NewsletterRecipients | NewsletterFailure> {
  return resolveNewsletterAudienceRecipients(schoolId, classId, ['enrolled'])
}

export async function resolveNewsletterAudienceRecipients(
  schoolId: string,
  classId: string | null,
  targetAudiences?: TargetAudienceKey[],
  targetGroupIds?: string[],
): Promise<NewsletterRecipients | NewsletterFailure> {
  const db = admin()
  const groupIds = parseTargetGroupIds(targetGroupIds)
  const audiences =
    targetAudiences && targetAudiences.length > 0
      ? parseTargetAudiences(targetAudiences)
      : groupIds.length > 0
        ? ([] as TargetAudienceKey[])
        : (['enrolled'] as TargetAudienceKey[])
  const includeEnrolled = audiences.includes('enrolled')
  const externalTags = new Set<ExternalAudienceTag>(audiences.filter((a): a is ExternalAudienceTag => a !== 'enrolled'))

  let className: string | null = null
  const rows: { email: unknown }[] = []
  let failed: DbError = null

  if (includeEnrolled) {
    if (!classId) {
      const res = await db.from('families').select('email').eq('school_id', schoolId).eq('status', 'active').limit(FAMILY_ROWS)
      failed = res.error
      rows.push(...((res.data ?? []) as { email: unknown }[]))
    } else {
      const found = await db
        .from('school_classes')
        .select(CLASS_ROSTER)
        .eq('school_id', schoolId)
        .eq('id', classId)
        .eq('archived', false)
        .maybeSingle()
      if (found.error) return { ok: false, error: 'The families could not be loaded.', status: 500 }
      if (!found.data) return { ok: false, error: 'That class could not be found.', status: 404 }
      className = typeof found.data.name === 'string' ? found.data.name : null
      const studentIds = ((found.data.student_ids as string[] | null) ?? []).filter((x) => typeof x === 'string')
      const familyIds = new Set<string>()
      for (const ids of chunks(studentIds, CHUNK)) {
        const kids = await db.from('students').select('family_id').eq('school_id', schoolId).eq('status', 'active').in('id', ids)
        if (kids.error) failed = kids.error
        for (const k of (kids.data ?? []) as { family_id: string | null }[]) if (k.family_id) familyIds.add(k.family_id)
      }
      for (const ids of chunks([...familyIds], CHUNK)) {
        const res = await db.from('families').select('email').eq('school_id', schoolId).eq('status', 'active').in('id', ids)
        if (res.error) failed = res.error
        rows.push(...((res.data ?? []) as { email: unknown }[]))
      }
    }
    if (failed) return { ok: false, error: 'The families could not be loaded.', status: 500 }
  }

  if (externalTags.size > 0) {
    const { subscribers } = await listSchoolSubscribers(schoolId)
    for (const sub of subscribers) {
      if (externalTags.has(sub.tag)) {
        rows.push({ email: sub.email })
      }
    }
    if (externalTags.has('prospective')) {
      const inquiryEmails = await getProspectiveInquiryEmails(schoolId)
      for (const email of inquiryEmails) {
        rows.push({ email })
      }
    }
  }

  if (groupIds.length > 0) {
    const groups = await listSchoolAudienceGroups(schoolId)
    const selectedIds = new Set(groupIds)
    for (const group of groups) {
      if (!selectedIds.has(group.id)) continue
      for (const email of group.members) {
        rows.push({ email })
      }
    }
  }

  const unique = [
    ...new Set(rows.map((r) => (typeof r.email === 'string' ? r.email.trim().toLowerCase() : '')).filter((e) => e.includes('@'))),
  ]
  return { ok: true, emails: unique.slice(0, MAX_RECIPIENTS), total: unique.length, className }
}



const chunks = <T,>(items: readonly T[], size: number): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}
