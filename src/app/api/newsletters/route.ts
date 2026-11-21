import { NextRequest, NextResponse } from 'next/server'
import { authorizeNewsletterAccess, isNewsletterId, parseSaveRequest } from '@/lib/newsletter-access'
import { deleteDraft, getNewsletter, listNewsletters, saveNewsletter } from '@/lib/newsletter-server'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError } from '@/lib/newsletter-route'

// Operator only (teachers, students and parents get 403) and the communication module must be on.
// The school comes from the session. A 503 means the newsletters migration is not applied yet.

// GET /api/newsletters -> { newsletters } (no body text); GET /api/newsletters?id=... -> { newsletter }.
export async function GET(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const id = req.nextUrl.searchParams.get('id')
    if (id !== null) {
      if (!isNewsletterId(id)) return errorResponse({ status: 404, error: 'That newsletter could not be found.' })
      const one = await getNewsletter(c.ctx.schoolId, id)
      if (!one.ok) return errorResponse(one)
      return NextResponse.json({ newsletter: one.newsletter })
    }
    const list = await listNewsletters(c.ctx.schoolId)
    if (!list.ok) return errorResponse(list)
    return NextResponse.json({ newsletters: list.newsletters })
  } catch (e) {
    return serverError(e)
  }
}

// POST /api/newsletters { id?, classId?, title, dateFrom, dateTo, sections, version? }
// Omit id (and version) to create a draft; send id and the current version to update one.
export async function POST(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const body = await readBody(req)
    if (body === null) return errorResponse(BAD_BODY)
    const parsed = parseSaveRequest(body)
    if (!parsed.ok) return errorResponse(parsed)
    const { class_id: classId } = parsed.value.input
    if (classId && !c.ctx.classes.some((k) => k.id === classId))
      return errorResponse({ status: 404, error: 'That class could not be found.' })
    const result = await saveNewsletter({
      schoolId: c.ctx.schoolId,
      actorId: c.ctx.actorId,
      id: parsed.value.id,
      input: parsed.value.input,
      version: parsed.value.version,
    })
    if (!result.ok) return errorResponse(result)
    return NextResponse.json({ newsletter: result.newsletter }, { status: parsed.value.id ? 200 : 201 })
  } catch (e) {
    return serverError(e)
  }
}

// DELETE /api/newsletters?id=... -> removes one draft. Sent newsletters cannot be deleted (422).
export async function DELETE(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const id = req.nextUrl.searchParams.get('id')
    if (!isNewsletterId(id)) return errorResponse({ status: 400, error: 'Choose a newsletter.' })
    const gate = authorizeNewsletterAccess(c.ctx)
    if (!gate.ok) return errorResponse(gate)
    const result = await deleteDraft(c.ctx.schoolId, id)
    if (!result.ok) return errorResponse(result)
    return NextResponse.json({ id, deleted: true })
  } catch (e) {
    return serverError(e)
  }
}
