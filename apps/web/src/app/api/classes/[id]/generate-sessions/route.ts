import { NextRequest, NextResponse } from 'next/server'
import { workflowAccess } from '@/lib/workflow-access'
import { generateSubjectSeriesDrafts } from '@/lib/learning-workflow'
import { isUuid } from '@/lib/curriculum'
import { getSchoolTimeZone } from '@/lib/school-week'

async function verifyClassAccess(
  access: Awaited<ReturnType<typeof workflowAccess>>,
  classId: string,
) {
  if ('error' in access) return { error: access.error, status: access.status }
  if (access.role !== 'operator' && access.role !== 'teacher_guide') {
    return { error: 'Teaching or administrative access required.', status: 403 }
  }
  const hasAccess = access.classes.some((c) => c.id === classId)
  if (!hasAccess && access.role === 'teacher_guide') {
    return { error: 'Class access denied.', status: 403 }
  }
  const schoolId = access.schoolIds[0]
  if (!hasAccess && access.role === 'operator') {
    const { data: cls } = await access.db
      .from('school_classes')
      .select('id')
      .eq('id', classId)
      .eq('school_id', schoolId)
      .maybeSingle()
    if (!cls) return { error: 'Class not found in your school.', status: 404 }
  }
  return { schoolId, db: access.db, user: access.user }
}

function timeToMinutes(t: string): number | null {
  const m = t.trim().match(/^(\d{1,2}):([0-5]\d)$/)
  if (!m || Number(m[1]) > 23) return null
  return Number(m[1]) * 60 + Number(m[2])
}

// GET /api/classes/[id]/generate-sessions?status=planned,completed&limit=200
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    if (!isUuid(id)) return NextResponse.json({ error: 'Valid class ID required.' }, { status: 400 })

    const a = await workflowAccess()
    const check = await verifyClassAccess(a, id)
    if ('error' in check) return NextResponse.json({ error: check.error }, { status: check.status })

    const p = req.nextUrl.searchParams
    const statusParam = p.get('status')
    const limit = Math.min(Math.max(1, Number(p.get('limit') || 200)), 500)

    let query = check.db
      .from('learning_sessions')
      .select('*')
      .eq('school_id', check.schoolId)
      .eq('class_id', id)
      .order('starts_at', { ascending: true })
      .limit(limit)

    if (statusParam) {
      const statuses = statusParam.split(',').map((s) => s.trim()).filter(Boolean)
      if (statuses.length === 1) {
        query = query.eq('status', statuses[0])
      } else if (statuses.length > 1) {
        query = query.in('status', statuses)
      }
    }

    const { data, error } = await query
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ sessions: [] })
      }
      return NextResponse.json({ error: 'Could not load sessions.' }, { status: 500 })
    }

    const sessions = (data || []).map((s, idx) => ({ ...s, session_number: idx + 1 }))
    return NextResponse.json({ sessions })
  } catch {
    return NextResponse.json({ error: 'Failed to fetch sessions.' }, { status: 500 })
  }
}

// POST /api/classes/[id]/generate-sessions
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    if (!isUuid(id)) return NextResponse.json({ error: 'Valid class ID required.' }, { status: 400 })

    const a = await workflowAccess()
    const check = await verifyClassAccess(a, id)
    if ('error' in check) return NextResponse.json({ error: check.error }, { status: check.status })

    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
    }

    const { term_start_date, term_end_date, days_of_week, start_time, end_time } = body as Record<string, unknown>

    if (typeof term_start_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(term_start_date)) {
      return NextResponse.json({ error: 'Provide term_start_date in YYYY-MM-DD format.' }, { status: 400 })
    }
    if (typeof term_end_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(term_end_date)) {
      return NextResponse.json({ error: 'Provide term_end_date in YYYY-MM-DD format.' }, { status: 400 })
    }
    if (term_end_date < term_start_date) {
      return NextResponse.json({ error: 'term_end_date must be on or after term_start_date.' }, { status: 400 })
    }
    if (!Array.isArray(days_of_week) || days_of_week.length === 0) {
      return NextResponse.json({ error: 'Provide at least one day in days_of_week.' }, { status: 400 })
    }
    if (typeof start_time !== 'string') {
      return NextResponse.json({ error: 'Provide start_time in HH:MM format.' }, { status: 400 })
    }
    if (typeof end_time !== 'string') {
      return NextResponse.json({ error: 'Provide end_time in HH:MM format.' }, { status: 400 })
    }

    const startMins = timeToMinutes(start_time)
    const endMins = timeToMinutes(end_time)
    if (startMins === null) {
      return NextResponse.json({ error: 'start_time must be in HH:MM format.' }, { status: 400 })
    }
    if (endMins === null) {
      return NextResponse.json({ error: 'end_time must be in HH:MM format.' }, { status: 400 })
    }
    const durationMinutes = endMins - startMins
    if (durationMinutes <= 0) {
      return NextResponse.json({ error: 'end_time must be after start_time.' }, { status: 400 })
    }
    if (durationMinutes > 1440) {
      return NextResponse.json({ error: 'Session duration cannot exceed 24 hours.' }, { status: 400 })
    }

    const { schoolId, db, user } = check

    // Fetch class data
    const { data: clsData, error: clsErr } = await db
      .from('school_classes')
      .select('id, name, student_ids, guide_ids')
      .eq('id', id)
      .eq('school_id', schoolId)
      .maybeSingle()

    if (clsErr || !clsData) {
      return NextResponse.json({ error: 'Class not found.' }, { status: 404 })
    }

    const studentIds: string[] = clsData.student_ids || []
    const guideIds: string[] = clsData.guide_ids || []

    if (!studentIds.length) {
      return NextResponse.json(
        { error: 'Class must have at least one enrolled student to generate sessions.' },
        { status: 400 },
      )
    }
    if (!guideIds.length) {
      return NextResponse.json(
        { error: 'Class must have at least one educator assigned to generate sessions.' },
        { status: 400 },
      )
    }

    const timezone =
      typeof body.timezone === 'string' && body.timezone.trim()
        ? body.timezone.trim()
        : await getSchoolTimeZone(db, schoolId)

    const seriesTitle =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim()
        : clsData.name || 'Class Session'

    let drafts
    try {
      drafts = generateSubjectSeriesDrafts({
        cls: { id, name: clsData.name, student_ids: studentIds, guide_ids: guideIds },
        title: seriesTitle,
        startDate: term_start_date as string,
        endDate: term_end_date as string,
        daysOfWeek: days_of_week as string[],
        time: start_time as string,
        durationMinutes,
        timeZone: timezone,
        schoolId,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate session schedule.'
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    if (drafts.length > 200) {
      return NextResponse.json(
        { error: `Too many sessions generated (${drafts.length}). Shorten the term or reduce meeting days to stay within 200.` },
        { status: 400 },
      )
    }

    const skipExisting = body.skip_existing !== false

    let existingStartDates = new Set<string>()
    if (skipExisting && drafts.length > 0) {
      const { data: existing } = await db
        .from('learning_sessions')
        .select('starts_at')
        .eq('school_id', schoolId)
        .eq('class_id', id)
        .neq('status', 'cancelled')
        .gte('starts_at', `${term_start_date}T00:00:00Z`)
        .lte('starts_at', `${term_end_date}T23:59:59Z`)

      existingStartDates = new Set(
        (existing || []).map((s) => new Date(s.starts_at).toISOString().slice(0, 10)),
      )
    }

    const toInsert = drafts
      .filter((d) => {
        if (!skipExisting) return true
        const dateKey = new Date(d.starts_at).toISOString().slice(0, 10)
        return !existingStartDates.has(dateKey)
      })
      .map((d) => {
        const sid = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : undefined
        const row: Record<string, unknown> = {
          school_id: schoolId,
          class_id: id,
          activity_id: null,
          activity_snapshot: {
            ...d.activity_snapshot,
            school_id: schoolId,
            title: d.title,
          },
          student_ids: d.student_ids,
          guide_ids: d.guide_ids,
          adaptations: {},
          starts_at: d.starts_at,
          ends_at: d.ends_at,
          timezone: d.timezone,
          status: 'planned',
          private_notes: d.private_notes || '',
          version: 1,
          updated_by: user.id,
        }
        if (sid) row.id = sid
        return row
      })

    const skippedCount = drafts.length - toInsert.length

    if (!toInsert.length) {
      return NextResponse.json({
        ok: true,
        sessions: [],
        createdCount: 0,
        skippedCount,
        message: 'All sessions for this term already exist on the calendar.',
      })
    }

    const { data: inserted, error: insertErr } = await db
      .from('learning_sessions')
      .insert(toInsert)
      .select('*')

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message || 'Failed to save sessions.' }, { status: 500 })
    }

    const sessions = (inserted || []).map((s, idx) => ({
      ...s,
      session_number: existingStartDates.size + idx + 1,
    }))

    return NextResponse.json({
      ok: true,
      sessions,
      createdCount: sessions.length,
      skippedCount,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to generate sessions.'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
