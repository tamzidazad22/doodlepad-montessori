import { NextRequest, NextResponse } from 'next/server'
import { montessoriContext, errorResponse, serverError } from '@/lib/montessori-route'
import {
  getMontessoriLessonRecords,
  upsertMontessoriLessonRecord,
  deleteMontessoriLessonRecord,
  populateDefaultAlbumForStudent,
} from '@/lib/montessori-server'
import { type MontessoriArea, type MontessoriStatus, type MontessoriEngagement } from '@/lib/montessori'

export async function GET(req: NextRequest) {
  try {
    const ctx = await montessoriContext()
    if (!ctx.ok) return errorResponse(ctx)

    const studentId = req.nextUrl.searchParams.get('studentId')
    if (!studentId) {
      return NextResponse.json({ error: 'studentId is required' }, { status: 400 })
    }

    const areaParam = req.nextUrl.searchParams.get('area') as MontessoriArea | null
    const validAreas: MontessoriArea[] = ['practical_life', 'sensorial', 'language', 'mathematics', 'cultural']
    const area = areaParam && validAreas.includes(areaParam) ? areaParam : undefined

    const records = await getMontessoriLessonRecords(ctx.schoolId, studentId, area)
    return NextResponse.json({ records })
  } catch (e) {
    return serverError(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await montessoriContext()
    if (!ctx.ok) return errorResponse(ctx)

    const body = await req.json()

    if (body.action === 'populate_album') {
      const { studentId, area } = body
      if (!studentId) {
        return NextResponse.json({ error: 'studentId is required' }, { status: 400 })
      }
      const result = await populateDefaultAlbumForStudent(ctx.schoolId, studentId, area)
      const records = await getMontessoriLessonRecords(ctx.schoolId, studentId, area)
      return NextResponse.json({ added: result.added, records })
    }

    const {
      id,
      studentId,
      area,
      subArea,
      activityName,
      status,
      repetitionCount,
      engagementLevel,
      observationNotes,
    } = body

    if (!studentId || !area || !activityName) {
      return NextResponse.json({ error: 'studentId, area, and activityName are required' }, { status: 400 })
    }

    const validAreas: MontessoriArea[] = ['practical_life', 'sensorial', 'language', 'mathematics', 'cultural']
    if (!validAreas.includes(area)) {
      return NextResponse.json({ error: 'Invalid area' }, { status: 400 })
    }

    const validStatuses: MontessoriStatus[] = ['planned', 'presented', 'practicing', 'mastered']
    const validEngagements: MontessoriEngagement[] = ['emerging', 'moderate', 'deep']

    const record = await upsertMontessoriLessonRecord(ctx.schoolId, {
      id: id || undefined,
      studentId,
      area,
      subArea: subArea || '',
      activityName: activityName.trim(),
      status: validStatuses.includes(status) ? status : 'planned',
      repetitionCount: typeof repetitionCount === 'number' ? Math.max(0, repetitionCount) : undefined,
      engagementLevel: validEngagements.includes(engagementLevel) ? engagementLevel : undefined,
      observationNotes: typeof observationNotes === 'string' ? observationNotes : undefined,
    })

    return NextResponse.json({ record })
  } catch (e) {
    return serverError(e)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const ctx = await montessoriContext()
    if (!ctx.ok) return errorResponse(ctx)

    const id = req.nextUrl.searchParams.get('id')
    if (!id) {
      return NextResponse.json({ error: 'Record id is required' }, { status: 400 })
    }

    const success = await deleteMontessoriLessonRecord(ctx.schoolId, id)
    return NextResponse.json({ success })
  } catch (e) {
    return serverError(e)
  }
}
