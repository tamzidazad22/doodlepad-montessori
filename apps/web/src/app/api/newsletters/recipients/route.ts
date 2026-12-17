import { NextRequest, NextResponse } from 'next/server'
import { authorizeSend, isNewsletterId } from '@/lib/newsletter-access'
import { getNewsletter, resolveNewsletterAudienceRecipients, resolveNewsletterRecipients } from '@/lib/newsletter-server'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError } from '@/lib/newsletter-route'
import { parseTargetAudiences, parseTargetGroupIds, parseTargetProgramIds, parseTargetMemberEmails } from '@/lib/external-audience'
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
    const rawGroupIds = req.nextUrl.searchParams.get('target_group_ids')
    const rawProgramIds = req.nextUrl.searchParams.get('target_program_ids')
    const rawMemberEmails =
      req.nextUrl.searchParams.get('target_member_addresses') ??
      req.nextUrl.searchParams.get('target_member_emails') ??
      req.nextUrl.searchParams.get('selected_program_member_emails')
    const targetAudiences = rawAudiences ? parseTargetAudiences(rawAudiences.split(',')) : []
    const targetGroupIds = rawGroupIds ? parseTargetGroupIds(rawGroupIds.split(',')) : []
    const targetProgramIds = rawProgramIds ? parseTargetProgramIds(rawProgramIds.split(',')) : []
    const targetMemberEmails = rawMemberEmails ? parseTargetMemberEmails(rawMemberEmails.split(',')) : []
    const recipients =
      targetAudiences.length > 0 || targetGroupIds.length > 0 || targetProgramIds.length > 0
        ? await resolveNewsletterAudienceRecipients(
            c.ctx.schoolId,
            found.newsletter.class_id,
            targetAudiences,
            targetGroupIds,
            targetProgramIds,
            targetMemberEmails,
          )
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
    const targetAudiences = Array.isArray(b.target_audiences) && b.target_audiences.length > 0 ? parseTargetAudiences(b.target_audiences) : []
    const targetGroupIds = parseTargetGroupIds(b.target_group_ids)
    const targetProgramIds = parseTargetProgramIds(b.target_program_ids)
    const targetMemberEmails = parseTargetMemberEmails(b.target_member_emails ?? b.selected_program_member_emails)
    const recipients = await resolveNewsletterAudienceRecipients(
      c.ctx.schoolId,
      found.newsletter.class_id,
      targetAudiences,
      targetGroupIds,
      targetProgramIds,
      targetMemberEmails,
    )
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
