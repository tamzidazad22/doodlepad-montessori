import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { schoolToday } from '@/lib/attendance-timeclock'
import {
  type AdvanceAbsence,
  isDateCoveredByAbsence,
  getInMemoryAbsences,
} from '@/lib/advance-absences'

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const admin = createAdminClient()
  let schoolId: string | null = null
  let timeZone = 'America/New_York'
  let teacherStudentIds: string[] | null = null

  if (role === 'operator') {
    const { data: school } = await admin
      .from('schools')
      .select('id, time_zone')
      .eq('operator_id', user.id)
      .maybeSingle()
    if (!school) return NextResponse.json({ attendance: [] })
    schoolId = school.id
    if (school.time_zone) timeZone = school.time_zone
  } else {
    // teacher_guide: filter strictly to assigned classes
    const workspace = await getTeacherWorkspace(user)
    if (!workspace.schoolId) return NextResponse.json({ attendance: [] })
    schoolId = workspace.schoolId
    teacherStudentIds = workspace.studentIds

    const { data: school } = await admin
      .from('schools')
      .select('time_zone')
      .eq('id', schoolId)
      .maybeSingle()
    if (school?.time_zone) timeZone = school.time_zone

    if (!teacherStudentIds.length) {
      return NextResponse.json({ attendance: [] })
    }
  }

  const { searchParams } = new URL(req.url)
  const date = searchParams.get('date') || schoolToday(timeZone)

  let query = admin
    .from('attendance')
    .select('*, students(first_name, last_name, grade_level)')
    .eq('school_id', schoolId)
    .eq('date', date)

  if (teacherStudentIds) {
    query = query.in('student_id', teacherStudentIds)
  }

  const { data, error } = await query

  if (error) {
    return NextResponse.json({ attendance: [], advance_notices: [] })
  }

  // Advance absence notices covering this date, so roll-call screens can badge
  // children who are expected out, late, or leaving early without extra fetches.
  let advanceNotices: AdvanceAbsence[] = []
  try {
    let noticeQuery = admin
      .from('advance_absences')
      .select('*')
      .eq('school_id', schoolId)
      .eq('status', 'acknowledged')
      .lte('start_date', date)
      .gte('end_date', date)
    if (teacherStudentIds) {
      noticeQuery = noticeQuery.in('student_id', teacherStudentIds)
    }
    const { data: notices, error: noticeError } = await noticeQuery.limit(500)
    if (noticeError) {
      advanceNotices = getInMemoryAbsences({ schoolId, studentIds: teacherStudentIds, date })
    } else {
      advanceNotices = ((notices || []) as AdvanceAbsence[]).filter((n) =>
        isDateCoveredByAbsence(n, date),
      )
    }
  } catch {
    advanceNotices = getInMemoryAbsences({ schoolId, studentIds: teacherStudentIds, date })
  }

  return NextResponse.json({ attendance: data || [], advance_notices: advanceNotices })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id')
    .eq('operator_id', user.id)
    .single()
  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const body = await req.json()
  const { records } = body // Array of { student_id, date, status, notes }

  if (
    !Array.isArray(records) ||
    !records.length ||
    records.length > 500 ||
    records.some(
      (r) =>
        !r ||
        typeof r.student_id !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
        !['present', 'absent', 'late', 'excused'].includes(r.status),
    )
  )
    return NextResponse.json({ error: 'Valid attendance records are required.' }, { status: 400 })

  const ids = [...new Set(records.map((r) => r.student_id))]
  const { data: students, error: studentError } = await admin
    .from('students')
    .select('id')
    .eq('school_id', school.id)
    .in('id', ids)
  if (studentError || students?.length !== ids.length)
    return NextResponse.json(
      { error: 'Attendance must belong to students in your school.' },
      { status: 403 },
    )

  const toUpsert = records.map(
    (r: { student_id: string; date: string; status: string; notes?: string }) => ({
      student_id: r.student_id,
      date: r.date,
      status: r.status,
      notes: typeof r.notes === 'string' ? r.notes.slice(0, 5000) : null,
      school_id: school.id,
    }),
  )

  const { data, error } = await admin
    .from('attendance')
    .upsert(toUpsert, { onConflict: 'student_id,date' })
    .select()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ attendance: data })
}
