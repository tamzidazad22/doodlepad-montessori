import { NextRequest, NextResponse } from 'next/server'
import { authorizeSend } from '@/lib/newsletter-access'
import { getNewsletter, resolveNewsletterRecipients } from '@/lib/newsletter-server'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError } from '@/lib/newsletter-route'
import { parseScheduleRequest, validateSchedule } from '@/lib/newsletter-schedule'
import { scheduleNewsletter } from '@/lib/newsletter-schedule-server'
import { emailConfigured } from '@/lib/email'
import { scheduleNewsletterTrigger } from '@/lib/qstash-client'
import { getSchoolTimeZone } from '@/lib/school-time-zone'
import { siteOrigin } from '@/lib/site-origin'

// POST /api/newsletters/schedule { id, version, date, time } -> { newsletter }
// Schedules a saved draft, or reschedules a scheduled or failed newsletter. Operator only; the school
// comes from the session. The date and time are the SCHOOL's wall-clock time: the zone is read from the
// school's settings, never from the request. Moving to 'scheduled' locks the newsletter (it is no longer a
// draft, so it cannot be edited or sent twice) until the schedule is cancelled.
export async function POST(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const gate = authorizeSend(c.ctx)
    if (!gate.ok) return errorResponse(gate)
    const body = await readBody(req)
    if (body === null) return errorResponse(BAD_BODY)
    const parsed = parseScheduleRequest(body)
    if (!parsed.ok) return errorResponse(parsed)
    const { id, version, date, time } = parsed.value

    const timeZone = await getSchoolTimeZone(c.ctx.db, c.ctx.schoolId)
    const when = validateSchedule({ date, time, timeZone })
    if (!when.ok) return errorResponse({ status: 422, error: when.error })

    const found = await getNewsletter(c.ctx.schoolId, id)
    if (!found.ok) return errorResponse(found)
    const saved = found.newsletter
    if (saved.version !== version)
      return errorResponse({ status: 409, error: 'This newsletter changed. Reopen it, check it and save before scheduling.' })
    if (!['draft', 'scheduled', 'failed'].includes(saved.status))
      return errorResponse({
        status: 409,
        error: saved.status === 'sent' ? 'This newsletter was already sent.' : 'This newsletter is being sent right now.',
      })
    if (!emailConfigured()) return errorResponse({ status: 503, error: "Email isn't set up yet, so nothing can be scheduled." })
    const recipients = await resolveNewsletterRecipients(c.ctx.schoolId, saved.class_id)
    if (!recipients.ok) return errorResponse(recipients)
    if (recipients.emails.length < 1) return errorResponse({ status: 422, error: 'There are no families to send this to yet.' })

    const result = await scheduleNewsletter({
      schoolId: c.ctx.schoolId,
      actorId: c.ctx.actorId,
      id,
      version,
      scheduledFor: when.scheduledFor,
    })
    if (!result.ok) return errorResponse(result)
    await scheduleNewsletterTrigger({
      origin: siteOrigin(req.nextUrl.origin),
      scheduledFor: when.scheduledFor,
    })
    return NextResponse.json({ newsletter: result.newsletter, timeZone })
  } catch (e) {
    return serverError(e)
  }
}
