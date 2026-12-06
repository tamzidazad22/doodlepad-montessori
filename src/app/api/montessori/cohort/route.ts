import { NextRequest, NextResponse } from 'next/server'
import { montessoriContext, errorResponse, serverError } from '@/lib/montessori-route'
import { getMontessoriCohortPeers } from '@/lib/montessori-server'

export async function GET(req: NextRequest) {
  try {
    const ctx = await montessoriContext()
    if (!ctx.ok) return errorResponse(ctx)

    const studentId = req.nextUrl.searchParams.get('studentId')
    const activityName = req.nextUrl.searchParams.get('activityName')

    if (!studentId || !activityName) {
      return NextResponse.json({ error: 'studentId and activityName are required' }, { status: 400 })
    }

    const peers = await getMontessoriCohortPeers(ctx.schoolId, studentId, activityName)
    return NextResponse.json({ peers })
  } catch (e) {
    return serverError(e)
  }
}
