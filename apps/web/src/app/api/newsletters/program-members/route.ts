import { NextRequest, NextResponse } from 'next/server'
import { errorResponse, newsletterContext, serverError } from '@/lib/newsletter-route'
import { getProgramMembersForSchool } from '@/lib/newsletter-server'

export async function GET(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const programId = req.nextUrl.searchParams.get('program_id') || undefined
    const members = await getProgramMembersForSchool(c.ctx.schoolId, programId)
    return NextResponse.json({ members })
  } catch (e) {
    return serverError(e)
  }
}
