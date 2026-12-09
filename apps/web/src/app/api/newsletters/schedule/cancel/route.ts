import { NextRequest, NextResponse } from 'next/server'
import { authorizeNewsletterAccess } from '@/lib/newsletter-access'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError } from '@/lib/newsletter-route'
import { parseCancelRequest } from '@/lib/newsletter-schedule'
import { cancelSchedule } from '@/lib/newsletter-schedule-server'

// POST /api/newsletters/schedule/cancel { id, version } -> { newsletter }
// Returns a scheduled (or failed) newsletter to a draft. Operator only; the school comes from the session.
// If the cron job has already started sending it, the guarded update matches nothing and this answers 409.
export async function POST(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const gate = authorizeNewsletterAccess(c.ctx)
    if (!gate.ok) return errorResponse(gate)
    const body = await readBody(req)
    if (body === null) return errorResponse(BAD_BODY)
    const parsed = parseCancelRequest(body)
    if (!parsed.ok) return errorResponse(parsed)
    const result = await cancelSchedule({ schoolId: c.ctx.schoolId, ...parsed.value })
    if (!result.ok) return errorResponse(result)
    return NextResponse.json({ newsletter: result.newsletter })
  } catch (e) {
    return serverError(e)
  }
}
