import { createHash } from 'node:crypto'
import { after, NextRequest, NextResponse } from 'next/server'
import { authorizeSend, parseSendRequest, sendPlan } from '@/lib/newsletter-access'
import { getNewsletter, markNewsletterSent, resolveNewsletterRecipients } from '@/lib/newsletter-server'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError, type NewsletterRequestContext } from '@/lib/newsletter-route'
import { emailConfigured, sendEmail } from '@/lib/email'
import { newsletterEmail } from '@/lib/newsletter-email'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSchoolProfile } from '@/lib/school-profile'
import { siteOrigin } from '@/lib/site-origin'
import type { Newsletter } from '@/lib/newsletter'

// Operator only. The school comes from the session, the content from the SAVED row, the recipients from
// the database: nothing about tenancy, text or addresses is read from the request body.
//
// mode 'test': one copy to the signed-in operator, subject prefixed "[Test] ". Never changes the newsletter.
// mode 'all':  needs confirm === true and the current version. The draft -> sent transition is made
//              atomically in the database FIRST (mark_newsletter_sent), so a second click or a second
//              tab cannot send twice. Only then is email sent, after the response.
const SEND_GAP_MS = 600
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

    const found = await getNewsletter(c.ctx.schoolId, id)
    if (!found.ok) return errorResponse(found)
    const saved = found.newsletter

    // Count recipients only for a real send; a test goes to the operator alone.
    let emails: string[] = []
    let className: string | null = null
    if (mode === 'all') {
      const resolved = await resolveNewsletterRecipients(c.ctx.schoolId, saved.class_id)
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
    const message = newsletterEmail({
      schoolName: school.name || c.ctx.schoolName,
      logoUrl: school.logoUrl,
      className: className ?? undefined,
      title: saved.title,
      sections: saved.sections,
      dateRange: { from: saved.date_from, to: saved.date_to },
      url: `${origin}/parents/newsletters/${id}`,
    })
    after(async () => {
      let failed = 0
      for (const to of emails) {
        const result = await sendEmail({
          to,
          replyTo: school.contactEmail,
          idempotencyKey: `newsletter-${id}-${createHash('sha256').update(to).digest('hex').slice(0, 24)}`,
          ...message,
        })
        if (!result.sent) failed += 1
        await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS))
      }
      // Counts only: addresses are never logged.
      if (failed) console.error(`Newsletter ${id}: ${failed} of ${emails.length} emails failed.`)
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
