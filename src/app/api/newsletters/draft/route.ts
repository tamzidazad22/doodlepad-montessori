import { NextRequest, NextResponse } from 'next/server'
import { authorizeNewsletterAudience, parseDraftRequest } from '@/lib/newsletter-access'
import { buildNewsletterDraft } from '@/lib/newsletter'
import { parseNewsletterSettings } from '@/lib/newsletter-settings'
import { gatherNewsletterInputs } from '@/lib/newsletter-server'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError } from '@/lib/newsletter-route'

// POST /api/newsletters/draft { from, to, classId? } -> { draft: { title, sections, notes }, range, classId }
// Builds an auto-filled draft from class-level facts WITHOUT saving it, so the page can preview and edit
// it first. Operator only; the class (when given) must belong to the session's school.
export async function POST(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const body = await readBody(req)
    if (body === null) return errorResponse(BAD_BODY)
    const parsed = parseDraftRequest(body)
    if (!parsed.ok) return errorResponse(parsed)
    const audience = authorizeNewsletterAudience(c.ctx, parsed.value.classId)
    if (!audience.ok) return errorResponse(audience)
    const inputs = await gatherNewsletterInputs(c.ctx.schoolId, {
      from: parsed.value.from,
      to: parsed.value.to,
      classId: audience.classId,
    })
    const draft = buildNewsletterDraft({
      range: { from: parsed.value.from, to: parsed.value.to },
      theme: inputs.themes,
      sessions: inputs.sessions,
      skills: inputs.skills,
      schoolName: c.ctx.schoolName,
      classId: audience.classId,
      settings: parseNewsletterSettings(c.ctx.moduleVisibility?.newsletter_settings),
    })
    return NextResponse.json({ draft, range: { from: parsed.value.from, to: parsed.value.to }, classId: audience.classId })
  } catch (e) {
    return serverError(e)
  }
}
