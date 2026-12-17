import { after, NextRequest, NextResponse } from 'next/server'
import { authorizeSend, parseSendRequest, sendPlan } from '@/lib/newsletter-access'
import { getNewsletter, markNewsletterSent, resolveNewsletterAudienceRecipients, resolveNewsletterRecipients } from '@/lib/newsletter-server'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError, type NewsletterRequestContext } from '@/lib/newsletter-route'
import { emailConfigured, sendEmail } from '@/lib/email'
import { newsletterEmail } from '@/lib/newsletter-email'
import { buildNewsletterMessage, emailNewsletter, prepareClaimedDelivery } from '@/lib/newsletter-delivery-server'
import { claimNewsletter, markClaimFailed } from '@/lib/newsletter-schedule-server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSchoolProfile } from '@/lib/school-profile'
import { siteOrigin } from '@/lib/site-origin'
import { parseTargetAudiences, parseTargetGroupIds, parseTargetProgramIds, parseTargetMemberEmails } from '@/lib/external-audience'
import type { Newsletter } from '@/lib/newsletter'

// Operator only. The school comes from the session, the content from the SAVED row, the recipients from
// the database: nothing about tenancy, text or addresses is read from the request body.
//
// mode 'test': one copy to the signed-in operator, subject prefixed "[Test] ". Never changes the newsletter.
// mode 'all':  needs confirm === true and the current version. The draft -> sent transition is made
//              atomically in the database FIRST (mark_newsletter_sent), so a second click or a second
//              tab cannot send twice. Only then is email sent, after the response.
//              A scheduled or failed newsletter ("Send now") is instead claimed with one guarded update
//              (scheduled -> sending), the same claim the cron job uses, then sent the same way.
const TEST_COOLDOWN_MS = 5000
const lastTest = new Map<string, number>()

type School = { name: string; logoUrl: string | null; contactEmail: string | null }

export async function POST(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const gate = authorizeSend(c.ctx)
    if (!gate.ok) return errorResponse(gate)
    const body = await readBody(req)
    if (body === null) return errorResponse(BAD_BODY)
    const parsed = parseSendRequest(body)
    if (!parsed.ok) return errorResponse(parsed)
    const { id, version, mode, confirm } = parsed.value
    const rawAudiences = (body as Record<string, unknown>).target_audiences
    const targetGroupIds = parseTargetGroupIds((body as Record<string, unknown>).target_group_ids)
    const targetProgramIds = parseTargetProgramIds((body as Record<string, unknown>).target_program_ids)
    const targetMemberEmails = parseTargetMemberEmails(
      (body as Record<string, unknown>).target_member_addresses ??
      (body as Record<string, unknown>).target_member_emails ??
      (body as Record<string, unknown>).selected_program_member_emails
    )
    const targetAudiences =
      Array.isArray(rawAudiences) && rawAudiences.length > 0
        ? parseTargetAudiences(rawAudiences)
        : targetGroupIds.length > 0 || targetProgramIds.length > 0
          ? []
          : parseTargetAudiences(rawAudiences)

    const found = await getNewsletter(c.ctx.schoolId, id)
    if (!found.ok) return errorResponse(found)
    const saved = found.newsletter

    // Count recipients only for a real send; a test goes to the operator alone.
    let emails: string[] = []
    let className: string | null = null
    if (mode === 'all') {
      const resolved =
        targetAudiences.length === 1 &&
        targetAudiences[0] === 'enrolled' &&
        targetGroupIds.length === 0 &&
        targetProgramIds.length === 0
          ? await resolveNewsletterRecipients(c.ctx.schoolId, saved.class_id)
          : await resolveNewsletterAudienceRecipients(
              c.ctx.schoolId,
              saved.class_id,
              targetAudiences,
              targetGroupIds,
              targetProgramIds,
              targetMemberEmails,
            )
      if (!resolved.ok) return errorResponse(resolved)
      emails = resolved.emails
      className = resolved.className
    }
    const plan = sendPlan({
      mode,
      confirm,
      version,
      newsletter: saved,
      emailConfigured: emailConfigured(),
      recipientCount: emails.length,
    })
    if (!plan.ok) return errorResponse(plan)

    const origin = siteOrigin(req.nextUrl.origin)
    const school = await getSchoolProfile(createAdminClient(), c.ctx.schoolId)

    if (plan.action === 'send_test') return await sendTestCopy({ ctx: c.ctx, saved, origin, school })

    // "Send now" for a scheduled (or failed) newsletter: claim it first, so the cron job and this click cannot both send.
    if (saved.status === 'scheduled' || saved.status === 'failed') {
      const claimed = await claimNewsletter({
        id,
        fromStatus: saved.status,
        attempts: saved.send_attempts ?? 0,
        schoolId: c.ctx.schoolId,
        version,
      })
      if (!claimed) return errorResponse({ status: 409, error: 'This newsletter is already being sent or has changed. Reopen it to see where it stands.' })
      const prepared = await prepareClaimedDelivery({ newsletter: claimed, schoolName: c.ctx.schoolName, origin })
      if (!prepared.ok) {
        // An operator-driven send is not retried behind their back: it shows as failed with the reason.
        await markClaimFailed({ id, attempts: (claimed.send_attempts ?? 1), retryable: false, error: prepared.error })
        return errorResponse({ status: 502, error: prepared.error })
      }
      after(async () => {
        await prepared.deliver()
      })
      return NextResponse.json({ newsletter: prepared.newsletter, recipients: prepared.recipients })
    }

    // 1. Atomic draft -> sent. If this fails nothing is sent.
    const marked = await markNewsletterSent({
      schoolId: c.ctx.schoolId,
      actorId: c.ctx.actorId,
      id,
      version,
      recipientCount: emails.length,
    })
    if (!marked.ok) return errorResponse(marked)

    // 2. Send after the response, a little apart, to stay under the email service's rate limit.
    const message = buildNewsletterMessage({
      newsletter: saved,
      school,
      fallbackSchoolName: c.ctx.schoolName,
      className,
      origin,
    })
    after(async () => {
      await emailNewsletter({ id, emails, replyTo: school.contactEmail, message })
    })
    return NextResponse.json({ newsletter: marked.newsletter, recipients: emails.length })
  } catch (e) {
    return serverError(e)
  }
}

async function sendTestCopy(args: { ctx: NewsletterRequestContext; saved: Newsletter; origin: string; school: School }) {
  const { ctx, saved, origin, school } = args
  const to = ctx.actorEmail
  if (!to) return errorResponse({ status: 422, error: 'Your account has no email address to send a test to.' })
  const now = Date.now()
  if (now - (lastTest.get(ctx.actorId) ?? 0) < TEST_COOLDOWN_MS)
    return errorResponse({ status: 429, error: 'Wait a few seconds before sending another test.' })
  lastTest.set(ctx.actorId, now)
  const message = newsletterEmail({
    schoolName: school.name || ctx.schoolName,
    logoUrl: school.logoUrl,
    title: saved.title,
    sections: saved.sections,
    dateRange: { from: saved.date_from, to: saved.date_to },
    url: `${origin}/parents/newsletters/${saved.id}`,
  })
  const result = await sendEmail({ to, replyTo: school.contactEmail, ...message, subject: `[Test] ${message.subject}` })
  if (!result.sent) return errorResponse({ status: 502, error: 'The test email could not be sent. Try again in a moment.' })
  return NextResponse.json({ test: true })
}
