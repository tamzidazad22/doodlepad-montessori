import { NextRequest, NextResponse } from 'next/server'
import { authorizeSend, isNewsletterId } from '@/lib/newsletter-access'
import { getNewsletter, resolveNewsletterAudienceRecipients, resolveNewsletterRecipients } from '@/lib/newsletter-server'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError } from '@/lib/newsletter-route'
import { parseTargetAudiences } from '@/lib/external-audience'
import { emailConfigured } from '@/lib/email'

// GET /api/newsletters/recipients?id=...&target_audiences=enrolled,grant_donor -> { count, capped, emailConfigured }.
// POST /api/newsletters/recipients { id, target_audiences } -> { count, capped, emailConfigured }.
// Operator only; the school comes from the session. Only a COUNT leaves the server, never an email address.
export async function GET(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const gate = authorizeSend(c.ctx)
    if (!gate.ok) return errorResponse(gate)
    const id = req.nextUrl.searchParams.get('id')
    if (!isNewsletterId(id)) return errorResponse({ status: 404, error: 'That newsletter could not be found.' })
    const found = await getNewsletter(c.ctx.schoolId, id)
    if (!found.ok) return errorResponse(found)
    const rawAudiences = req.nextUrl.searchParams.get('target_audiences')
    const targetAudiences = rawAudiences ? parseTargetAudiences(rawAudiences.split(',')) : undefined
    const recipients = targetAudiences
      ? await resolveNewsletterAudienceRecipients(c.ctx.schoolId, found.newsletter.class_id, targetAudiences)
      : await resolveNewsletterRecipients(c.ctx.schoolId, found.newsletter.class_id)
    if (!recipients.ok) return errorResponse(recipients)
    return NextResponse.json({
      count: recipients.emails.length,
      capped: recipients.total > recipients.emails.length,
      emailConfigured: emailConfigured(),
    })
  } catch (e) {
    return serverError(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const gate = authorizeSend(c.ctx)
    if (!gate.ok) return errorResponse(gate)
    const body = await readBody(req)
    if (body === null || typeof body !== 'object' || Array.isArray(body)) return errorResponse(BAD_BODY)
    const b = body as Record<string, unknown>
    if (!isNewsletterId(b.id)) return errorResponse({ status: 404, error: 'That newsletter could not be found.' })
    const found = await getNewsletter(c.ctx.schoolId, b.id)
    if (!found.ok) return errorResponse(found)
    const targetAudiences = parseTargetAudiences(b.target_audiences)
    const recipients = await resolveNewsletterAudienceRecipients(c.ctx.schoolId, found.newsletter.class_id, targetAudiences)
    if (!recipients.ok) return errorResponse(recipients)
    return NextResponse.json({
      count: recipients.emails.length,
      capped: recipients.total > recipients.emails.length,
      emailConfigured: emailConfigured(),
    })
  } catch (e) {
    return serverError(e)
  }
}
