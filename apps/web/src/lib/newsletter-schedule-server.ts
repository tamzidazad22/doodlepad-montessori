import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { isMissingSchema, type NewsletterFailure } from '@/lib/newsletter-server'
import { afterFailure, CRON_BATCH, isStaleSending, SCHEDULE_ERROR_MAX_LENGTH } from '@/lib/newsletter-schedule'
import type { Newsletter } from '@/lib/newsletter'

// Database side of schedule send. Every state change is ONE guarded UPDATE (status, and where it
// matters version), so two cron runs, two tabs or a cron run racing "Send now" can never both win:
// the loser's UPDATE matches no row. The admin client bypasses RLS, so every query filters by school_id
// unless it is the cron job, which works across schools and only ever touches rows it just claimed.
//
// Until supabase/migrations/20261215_newsletter_schedule_send.sql is applied the new columns do not
// exist: schedulingAvailable() answers false (the UI hides Schedule send) and the writes below answer 503.

type Admin = ReturnType<typeof createAdminClient>
const admin = (): Admin => createAdminClient()

const NOT_AVAILABLE = "Scheduling isn't available yet. Send the newsletter now instead."
const SCHEDULE_COLUMNS = 'scheduled_for,scheduled_by,send_attempts,send_claimed_at,last_error'

type DbError = { message?: string; code?: string } | null | undefined
/** A column from the schedule migration is missing (Postgres 42703, PostgREST PGRST204), or the status check refuses a new status. */
export function isMissingScheduleColumn(error: DbError): boolean {
  if (!error) return false
  if (['42703', 'PGRST204'].includes(error.code ?? '')) return true
  return isMissingSchema(error) || /column .* does not exist|could not find the .* column/i.test(error.message ?? '')
}

/** True once the schedule migration is applied. Never throws. */
export async function schedulingAvailable(): Promise<boolean> {
  try {
    const { error } = await admin().from('newsletters').select(SCHEDULE_COLUMNS).limit(1)
    return !error
  } catch {
    return false
  }
}

const fail = (error: string, status: number): NewsletterFailure => ({ ok: false, error, status })
function writeFailure(error: DbError): NewsletterFailure {
  if (isMissingScheduleColumn(error)) return fail(NOT_AVAILABLE, 503)
  if (error?.code === '23514') return fail('Check the newsletter and try again.', 422)
  return fail('The newsletter could not be updated. Try again.', 500)
}

const CONFLICT = 'This newsletter changed. Reopen it and try again.'

/**
 * draft | scheduled | failed -> scheduled for `scheduledFor` (an ISO instant). Guarded by status and
 * version, so a stale tab or a send that just started matches no row (409).
 */
export async function scheduleNewsletter(params: {
  schoolId: string
  actorId: string
  id: string
  version: number
  scheduledFor: string
}): Promise<{ ok: true; newsletter: Newsletter } | NewsletterFailure> {
  const { data, error } = await admin()
    .from('newsletters')
    .update({
      status: 'scheduled',
      scheduled_for: params.scheduledFor,
      scheduled_by: params.actorId,
      send_attempts: 0,
      send_claimed_at: null,
      last_error: null,
      version: params.version + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('school_id', params.schoolId)
    .eq('id', params.id)
    .eq('version', params.version)
    .in('status', ['draft', 'scheduled', 'failed'])
    .select('*')
  if (error) return writeFailure(error)
  if (!data?.length) return fail(CONFLICT, 409)
  return { ok: true, newsletter: data[0] as Newsletter }
}

/** scheduled | failed -> draft again (schedule cleared). A newsletter already being sent cannot be cancelled (409). */
export async function cancelSchedule(params: {
  schoolId: string
  id: string
  version: number
}): Promise<{ ok: true; newsletter: Newsletter } | NewsletterFailure> {
  const { data, error } = await admin()
    .from('newsletters')
    .update({
      status: 'draft',
      scheduled_for: null,
      scheduled_by: null,
      send_attempts: 0,
      send_claimed_at: null,
      last_error: null,
      version: params.version + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('school_id', params.schoolId)
    .eq('id', params.id)
    .eq('version', params.version)
    .in('status', ['scheduled', 'failed'])
    .select('*')
  if (error) return writeFailure(error)
  if (!data?.length) return fail('This newsletter is already being sent or has changed. Reopen it to see where it stands.', 409)
  return { ok: true, newsletter: data[0] as Newsletter }
}

/**
 * Claims one newsletter for sending: scheduled | failed -> sending. This single UPDATE is the double-send
 * guard for scheduled sends. `dueBefore` (cron only) also requires that the time has come. Null when
 * somebody else got there first.
 */
export async function claimNewsletter(params: {
  id: string
  fromStatus: 'scheduled' | 'failed'
  attempts: number
  schoolId?: string
  version?: number
  dueBefore?: string
}): Promise<Newsletter | null> {
  const now = new Date().toISOString()
  let q = admin()
    .from('newsletters')
    .update({ status: 'sending', send_claimed_at: now, send_attempts: params.attempts + 1, updated_at: now })
    .eq('id', params.id)
    .eq('status', params.fromStatus)
    .eq('send_attempts', params.attempts)
  if (params.schoolId) q = q.eq('school_id', params.schoolId)
  if (params.version !== undefined) q = q.eq('version', params.version)
  if (params.dueBefore) q = q.lte('scheduled_for', params.dueBefore)
  const { data, error } = await q.select('*')
  if (error || !data?.length) return null
  return data[0] as Newsletter
}

/** Due scheduled newsletters (any school), claimed one by one. Rows another run claims first are skipped. */
export async function claimDueNewsletters(now: Date = new Date()): Promise<{ claimed: Newsletter[]; available: boolean }> {
  const { data, error } = await admin()
    .from('newsletters')
    .select('id,status,scheduled_for,send_attempts')
    .eq('status', 'scheduled')
    .lte('scheduled_for', now.toISOString())
    .order('scheduled_for')
    .limit(CRON_BATCH)
  if (error) return { claimed: [], available: !isMissingScheduleColumn(error) }
  const claimed: Newsletter[] = []
  for (const row of (data ?? []) as Array<{ id: string; send_attempts: number | null }>) {
    const won = await claimNewsletter({
      id: row.id,
      fromStatus: 'scheduled',
      attempts: row.send_attempts ?? 0,
      dueBefore: now.toISOString(),
    })
    if (won) claimed.push(won)
  }
  return { claimed, available: true }
}

/**
 * A run that died after claiming leaves a 'sending' row behind. Nothing was emailed yet at that point
 * (the row is marked sent BEFORE any email goes out), so it goes back to 'scheduled' for the next run.
 */
export async function releaseStaleSending(now: Date = new Date()): Promise<number> {
  const { data, error } = await admin().from('newsletters').select('id,status,send_claimed_at,send_attempts').eq('status', 'sending').limit(50)
  if (error) return 0
  let released = 0
  for (const row of (data ?? []) as Array<{ id: string; status: string; send_claimed_at: string | null; send_attempts: number | null }>) {
    if (!isStaleSending(row, now)) continue
    const attempts = row.send_attempts ?? 1
    const { data: done } = await admin()
      .from('newsletters')
      .update({
        status: afterFailure(attempts, true),
        last_error: 'The last attempt was interrupted before it finished.',
        send_claimed_at: null,
      })
      .eq('id', row.id)
      .eq('status', 'sending')
      .eq('send_attempts', row.send_attempts ?? 0)
      .select('id')
    if (done?.length) released += 1
  }
  return released
}

/** sending -> sent. Called before any email goes out so the family link works the moment the email lands. */
export async function markClaimedSent(params: { id: string; recipientCount: number }): Promise<Newsletter | null> {
  const now = new Date().toISOString()
  const { data, error } = await admin()
    .from('newsletters')
    .update({ status: 'sent', sent_at: now, recipient_count: params.recipientCount, last_error: null, send_claimed_at: null, updated_at: now })
    .eq('id', params.id)
    .eq('status', 'sending')
    .select('*')
  if (error || !data?.length) return null
  return data[0] as Newsletter
}

/** sending -> scheduled (retry on the next run) or failed (visible in the app with a retry). */
export async function markClaimFailed(params: { id: string; attempts: number; retryable: boolean; error: string }) {
  const { error } = await admin()
    .from('newsletters')
    .update({
      status: afterFailure(params.attempts, params.retryable),
      last_error: params.error.slice(0, SCHEDULE_ERROR_MAX_LENGTH),
      send_claimed_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.id)
    .eq('status', 'sending')
  if (error) console.error(`Newsletter ${params.id}: could not record a failed send.`)
}
