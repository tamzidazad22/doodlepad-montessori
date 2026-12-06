import { NextRequest, NextResponse } from 'next/server'
import { montessoriContext, errorResponse, serverError } from '@/lib/montessori-route'
import {
  getMontessoriChildPlan,
  saveMontessoriChildPlan,
  getMontessoriStudentsSummary,
} from '@/lib/montessori-server'
import { type MontessoriArea } from '@/lib/montessori'

export async function GET(req: NextRequest) {
  try {
    const ctx = await montessoriContext()
    if (!ctx.ok) return errorResponse(ctx)

    const studentId = req.nextUrl.searchParams.get('studentId')
    if (!studentId) {
      const students = await getMontessoriStudentsSummary(ctx.schoolId)
      return NextResponse.json({ students })
    }

    const plan = await getMontessoriChildPlan(ctx.schoolId, studentId)
    return NextResponse.json({ plan })
  } catch (e) {
    return serverError(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await montessoriContext()
    if (!ctx.ok) return errorResponse(ctx)

    const body = await req.json()
    const { studentId, focusArea, notes } = body

    if (!studentId || typeof studentId !== 'string') {
      return NextResponse.json({ error: 'studentId is required' }, { status: 400 })
    }

    const validAreas: MontessoriArea[] = ['practical_life', 'sensorial', 'language', 'mathematics', 'cultural']
    const area: MontessoriArea = validAreas.includes(focusArea) ? focusArea : 'practical_life'

    const plan = await saveMontessoriChildPlan(ctx.schoolId, studentId, area, typeof notes === 'string' ? notes : '')
    return NextResponse.json({ plan })
  } catch (e) {
    return serverError(e)
  }
}
