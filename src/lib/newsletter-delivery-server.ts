import 'server-only'
import { createHash } from 'node:crypto'
import { emailConfigured, sendEmail } from '@/lib/email'
import { newsletterEmail } from '@/lib/newsletter-email'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSchoolProfile } from '@/lib/school-profile'
import { resolveNewsletterRecipients } from '@/lib/newsletter-server'
import { markClaimedSent } from '@/lib/newsletter-schedule-server'
import { EMAIL_NOT_SET_UP } from '@/lib/newsletter-access'
import type { Newsletter } from '@/lib/newsletter'

// The one place that turns a saved newsletter into emails. The "Send to families" route and the
// scheduled-send cron job both use it, so the content, the idempotency keys and the pacing are identical.

const SEND_GAP_MS = 600

export type NewsletterSchool = { name: string; logoUrl: string | null; contactEmail: string | null }

/** The email for a saved newsletter. `fallbackSchoolName` covers a school with no profile name yet. */
export function buildNewsletterMessage(params: {
  newsletter: Newsletter
  school: NewsletterSchool
  fallbackSchoolName: string
  className: string | null
  origin: string
}) {
  const { newsletter: n, school } = params
  return newsletterEmail({
    schoolName: school.name || params.fallbackSchoolName,
    logoUrl: school.logoUrl,
    className: params.className ?? undefined,
    title: n.title,
    sections: n.sections,
    dateRange: { from: n.date_from, to: n.date_to },
    url: `${params.origin}/parents/newsletters/${n.id}`,
  })
}

/**
 * Emails every address, a little apart to stay under the email service's rate limit. The idempotency key
 * is per newsletter and address, so a repeated attempt never delivers a second copy. Returns the number
 * that failed (counts only: addresses are never logged).
 */
export async function emailNewsletter(params: {
  id: string
  emails: string[]
  replyTo: string | null
  message: ReturnType<typeof newsletterEmail>
}): Promise<number> {
  let failed = 0
  for (const to of params.emails) {
    const result = await sendEmail({
      to,
      replyTo: params.replyTo,
      idempotencyKey: `newsletter-${params.id}-${createHash('sha256').update(to).digest('hex').slice(0, 24)}`,
      ...params.message,
    })
    if (!result.sent) failed += 1
    await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS))
  }
  if (failed) console.error(`Newsletter ${params.id}: ${failed} of ${params.emails.length} emails failed.`)
  return failed
}

export type ClaimedDelivery =
  | { ok: true; newsletter: Newsletter; recipients: number; deliver: () => Promise<number> }
  | { ok: false; retryable: boolean; error: string }

/**
 * Finishes a newsletter this caller has CLAIMED (status 'sending'): re-checks who it reaches NOW (families
 * who enrolled or left since it was scheduled), marks it sent, and returns `deliver`, which sends the
 * emails. The caller awaits deliver() (cron) or runs it after the response (Send now). A failure before the
 * row is marked sent changes nothing for families and says whether another attempt can help.
 */
export async function prepareClaimedDelivery(params: {
  newsletter: Newsletter
  schoolName: string
  origin: string
}): Promise<ClaimedDelivery> {
  const { newsletter } = params
  if (!emailConfigured()) return { ok: false, retryable: false, error: EMAIL_NOT_SET_UP }
  const resolved = await resolveNewsletterRecipients(newsletter.school_id, newsletter.class_id)
  if (!resolved.ok) {
    // A class that is gone or archived will not come back; a database hiccup might.
    return { ok: false, retryable: resolved.status >= 500, error: resolved.error }
  }
  if (resolved.emails.length < 1) return { ok: false, retryable: false, error: 'There were no families to send this to.' }

  const school = await getSchoolProfile(createAdminClient(), newsletter.school_id)
  const marked = await markClaimedSent({ id: newsletter.id, recipientCount: resolved.emails.length })
  if (!marked) return { ok: false, retryable: true, error: 'The newsletter could not be marked as sent. Nothing was sent.' }

  const message = buildNewsletterMessage({
    newsletter: marked,
    school,
    fallbackSchoolName: params.schoolName,
    className: resolved.className,
    origin: params.origin,
  })
  return {
    ok: true,
    newsletter: marked,
    recipients: resolved.emails.length,
    deliver: () => emailNewsletter({ id: marked.id, emails: resolved.emails, replyTo: school.contactEmail, message }),
  }
}
