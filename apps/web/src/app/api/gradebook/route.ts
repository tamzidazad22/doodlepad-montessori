import { NextRequest, NextResponse } from 'next/server'
import { authorizeGradebookClass } from '@/lib/gradebook-access'
import { errorResponse, gradebookContext, loadClassGradebook, serverError } from '@/lib/gradebook-route'

// GET /api/gradebook?classId=... -> students, active skills and scores for one class.
export async function GET(req: NextRequest) {
  try {
    const c = await gradebookContext()
    if (!c.ok) return errorResponse(c)
    const access = authorizeGradebookClass(c.ctx, req.nextUrl.searchParams.get('classId'))
    if (!access.ok) return errorResponse(access)
    return NextResponse.json(await loadClassGradebook(c.ctx, access.klass))
  } catch (e) {
    return serverError(e)
  }
}
