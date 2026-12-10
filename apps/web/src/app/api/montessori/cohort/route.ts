import { NextRequest, NextResponse } from 'next/server'
import { montessoriContext, errorResponse, serverError } from '@/lib/montessori-route'
import { getMontessoriCohortPeers, batchAssignMontessoriActivity } from '@/lib/montessori-server'
import { MONTESSORI_AREAS, type MontessoriArea } from '@/lib/montessori'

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

export async function POST(req: NextRequest) {
  try {
    const ctx = await montessoriContext()
    if (!ctx.ok) return errorResponse(ctx)

    const body = await req.json()
    const { studentIds, activityName, area, subArea, action, status } = body

    if (!Array.isArray(studentIds) || studentIds.length === 0 || !studentIds.every((id: unknown) => typeof id === 'string')) {
      return NextResponse.json({ error: 'studentIds must be a non-empty array of strings' }, { status: 400 })
    }
    if (!activityName || typeof activityName !== 'string') {
      return NextResponse.json({ error: 'activityName is required' }, { status: 400 })
    }
    const validAreas = MONTESSORI_AREAS.map((a) => a.key)
    if (!validAreas.includes(area as MontessoriArea)) {
      return NextResponse.json({ error: 'area must be a valid MontessoriArea' }, { status: 400 })
    }

    const result = await batchAssignMontessoriActivity({
      schoolId: ctx.schoolId,
      studentIds,
      area: area as MontessoriArea,
      subArea,
      activityName,
      action,
      status,
    })

    return NextResponse.json({ success: true, count: result.count, studentIds: result.studentIds })
  } catch (e) {
    return serverError(e)
  }
}
