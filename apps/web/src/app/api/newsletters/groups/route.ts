import { NextRequest, NextResponse } from 'next/server'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError } from '@/lib/newsletter-route'
import {
  deleteSchoolAudienceGroup,
  listSchoolAudienceGroups,
  upsertSchoolAudienceGroup,
} from '@/lib/newsletter-subscribers-server'

function isValidEmail(email: string): boolean {
  const trimmed = email.trim()
  return trimmed.length >= 5 && trimmed.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
}

export async function GET() {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)

    const groups = await listSchoolAudienceGroups(c.ctx.schoolId)
    return NextResponse.json({ groups })
  } catch (e) {
    return serverError(e, '/api/newsletters/groups')
  }
}

export async function POST(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)

    const body = await readBody(req)
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      return errorResponse(BAD_BODY)
    }
    const b = body as Record<string, unknown>

    const name = typeof b.name === 'string' ? b.name.trim() : ''
    if (!name) return errorResponse({ status: 400, error: 'Enter a group name.' })

    const description = typeof b.description === 'string' ? b.description.trim() : undefined
    const id = typeof b.id === 'string' && b.id.trim() ? b.id.trim() : undefined

    const rawEmails = Array.isArray(b.members) ? b.members : Array.isArray(b.member_emails) ? b.member_emails : []
    const memberEmails = rawEmails
      .filter((e): e is string => typeof e === 'string')
      .map((e) => e.trim().toLowerCase())
      .filter(isValidEmail)

    if (memberEmails.length === 0) {
      return errorResponse({ status: 400, error: 'Add at least one valid member email to this group.' })
    }

    const groups = await upsertSchoolAudienceGroup(c.ctx.schoolId, {
      id,
      name,
      description,
      members: memberEmails,
    })

    return NextResponse.json({ groups })
  } catch (e) {
    return serverError(e, '/api/newsletters/groups')
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)

    const idFromQuery = req.nextUrl.searchParams.get('id')?.trim()
    let id = idFromQuery
    if (!id) {
      const body = await readBody(req)
      if (body && typeof body === 'object' && !Array.isArray(body)) {
        const raw = (body as Record<string, unknown>).id
        if (typeof raw === 'string') id = raw.trim()
      }
    }
    if (!id) return errorResponse({ status: 400, error: 'Choose an audience group to delete.' })

    const groups = await deleteSchoolAudienceGroup(c.ctx.schoolId, id)
    return NextResponse.json({ groups })
  } catch (e) {
    return serverError(e, '/api/newsletters/groups')
  }
}
