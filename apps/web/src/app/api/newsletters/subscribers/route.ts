import { NextRequest, NextResponse } from 'next/server'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError } from '@/lib/newsletter-route'
import { normalizeAudienceTag, type ExternalAudienceTag } from '@/lib/external-audience'
import {
  deleteSchoolSubscriber,
  listAllSchoolContacts,
  listSchoolSubscribers,
  resolvePublicSchool,
  upsertSchoolSubscribers,
} from '@/lib/newsletter-subscribers-server'

function isValidEmail(email: string): boolean {
  const trimmed = email.trim()
  return trimmed.length >= 5 && trimmed.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
}

function buildCounts(
  subscribers: { tag: ExternalAudienceTag }[],
  enrolledCount: number,
  inquiryCount: number,
) {
  const tagCounts: Record<ExternalAudienceTag, number> = {
    prospective: 0,
    grant_donor: 0,
    community: 0,
    volunteer: 0,
    alumni: 0,
  }
  for (const s of subscribers) {
    tagCounts[s.tag] = (tagCounts[s.tag] ?? 0) + 1
  }
  return {
    enrolled: enrolledCount,
    prospective: tagCounts.prospective + inquiryCount,
    prospectiveSubscribers: tagCounts.prospective,
    inquirySynced: inquiryCount,
    grant_donor: tagCounts.grant_donor,
    community: tagCounts.community,
    volunteer: tagCounts.volunteer,
    alumni: tagCounts.alumni,
    totalExternal: subscribers.length,
  }
}

export async function GET() {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)

    const { subscribers, enrolledCount, inquiryCount } = await listSchoolSubscribers(c.ctx.schoolId)
    const allContacts = await listAllSchoolContacts(c.ctx.schoolId, subscribers)
    return NextResponse.json({
      subscribers,
      allContacts,
      counts: buildCounts(subscribers, enrolledCount, inquiryCount),
    })
  } catch (e) {
    return serverError(e, '/api/newsletters/subscribers')
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await readBody(req)
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      return errorResponse(BAD_BODY)
    }
    const b = body as Record<string, unknown>

    // Check if an authenticated operator is calling (allows single add or bulk CSV import).
    const c = await newsletterContext()
    if (c.ok) {
      const replace = b.replace === true
      const incomingList: Array<{ name: string; email: string; tag: ExternalAudienceTag }> = []

      if (Array.isArray(b.subscribers)) {
        for (const item of b.subscribers) {
          if (!item || typeof item !== 'object') continue
          const row = item as Record<string, unknown>
          const email = typeof row.email === 'string' ? row.email.trim().toLowerCase() : ''
          if (!isValidEmail(email)) continue
          const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim() : email.split('@')[0] || 'Subscriber'
          const tag = normalizeAudienceTag(row.tag)
          incomingList.push({ name, email, tag })
        }
        if (incomingList.length === 0 && !replace) {
          return errorResponse({ status: 400, error: 'No valid email addresses found to import.' })
        }
      } else {
        const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : ''
        const name = typeof b.name === 'string' ? b.name.trim() : ''
        if (!name) return errorResponse({ status: 400, error: 'Enter a subscriber name.' })
        if (!isValidEmail(email)) return errorResponse({ status: 400, error: 'Enter a valid email address.' })
        incomingList.push({ name, email, tag: normalizeAudienceTag(b.tag) })
      }

      const result = await upsertSchoolSubscribers(c.ctx.schoolId, incomingList, { replace })
      const [{ enrolledCount, inquiryCount }, allContacts] = await Promise.all([
        listSchoolSubscribers(c.ctx.schoolId),
        listAllSchoolContacts(c.ctx.schoolId, result.subscribers),
      ])
      return NextResponse.json({
        subscribers: result.subscribers,
        allContacts,
        added: result.added,
        updated: result.updated,
        counts: buildCounts(result.subscribers, enrolledCount, inquiryCount),
      })
    }

    // Public unauthenticated subscription from /newsletters/subscribe.
    if (Array.isArray(b.subscribers)) {
      return errorResponse({ status: 401, error: 'Sign in as a school leader to bulk import subscribers.' })
    }
    const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : ''
    const name = typeof b.name === 'string' ? b.name.trim() : ''
    if (!name) return errorResponse({ status: 400, error: 'Please enter your name.' })
    if (!isValidEmail(email)) return errorResponse({ status: 400, error: 'Please enter a valid email address.' })

    const requestedSchoolId = typeof b.schoolId === 'string' ? b.schoolId.trim() : null
    const school = await resolvePublicSchool(requestedSchoolId)
    if (!school) {
      return errorResponse({ status: 404, error: 'This school subscription page is not available.' })
    }

    const tag = normalizeAudienceTag(b.tag ?? 'community')
    await upsertSchoolSubscribers(school.id, [{ name, email, tag }])
    return NextResponse.json({ ok: true, schoolName: school.name }, { status: 201 })
  } catch (e) {
    return serverError(e, '/api/newsletters/subscribers')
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
    if (!id) return errorResponse({ status: 400, error: 'Choose a subscriber to remove.' })

    const subscribers = await deleteSchoolSubscriber(c.ctx.schoolId, id)
    const [{ enrolledCount, inquiryCount }, allContacts] = await Promise.all([
      listSchoolSubscribers(c.ctx.schoolId),
      listAllSchoolContacts(c.ctx.schoolId, subscribers),
    ])
    return NextResponse.json({
      subscribers,
      allContacts,
      counts: buildCounts(subscribers, enrolledCount, inquiryCount),
    })
  } catch (e) {
    return serverError(e, '/api/newsletters/subscribers')
  }
}
