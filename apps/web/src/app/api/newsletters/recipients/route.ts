import { NextRequest, NextResponse } from 'next/server'
import { authorizeSend, isNewsletterId } from '@/lib/newsletter-access'
import { getNewsletter, resolveNewsletterRecipients } from '@/lib/newsletter-server'
import { errorResponse, newsletterContext, serverError } from '@/lib/newsletter-route'
import { emailConfigured } from '@/lib/email'

// GET /api/newsletters/recipients?id=... -> { count, capped, emailConfigured }. Operator only; the
// school comes from the session. Only a COUNT leaves the server, never an email address.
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
    const recipients = await resolveNewsletterRecipients(c.ctx.schoolId, found.newsletter.class_id)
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
