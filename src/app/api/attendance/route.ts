import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { ROLL_CALL_STATUSES, schoolToday } from '@/lib/attendance-timeclock'
import { zonedIso } from '@/lib/learning-workflow'
import { isDateString } from '@/lib/week-calendar'
import { detectArchetype, normalizeModuleVisibility } from '@/lib/modules'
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
  if (!isOperatorRole(role) && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const admin = createAdminClient()
  let schoolId: string | null = null
  let timeZone = 'America/New_York'
  let teacherStudentIds: string[] | null = null

  if (isOperatorRole(role)) {
    let { data: school } = await admin
      .from('schools')
      .select('id, time_zone')
      .eq('operator_id', user.id)
      .maybeSingle()
    if (!school) {
      const primarySchoolId = await getPrimarySchoolIdForUser(user, role)
      if (primarySchoolId) {
        const { data: fallbackSchool } = await admin
          .from('schools')
          .select('id, time_zone')
          .eq('id', primarySchoolId)
          .maybeSingle()
        school = fallbackSchool
      }
    }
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
  if (!isOperatorRole(role) && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const rollCall = body?.roll_call === true || typeof body?.student_id === 'string'
  const onlyUnrecorded = rollCall && body?.only_unrecorded === true
  if (role === 'teacher_guide' && !rollCall) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const admin = createAdminClient()
  const workspace = role === 'teacher_guide' ? await getTeacherWorkspace(user) : null
  if (workspace && !workspace.schoolId) {
    return NextResponse.json({ error: 'No school assigned to teacher' }, { status: 404 })
  }

  let school: { id: string; time_zone: string | null; module_visibility: unknown } | null = null
  if (isOperatorRole(role)) {
    const { data: schoolByOp } = await admin
      .from('schools')
      .select('id, time_zone, module_visibility')
      .eq('operator_id', user.id)
      .maybeSingle()
    school = schoolByOp
    if (!school) {
      const primarySchoolId = await getPrimarySchoolIdForUser(user, role)
      if (primarySchoolId) {
        const { data: fallbackSchool } = await admin
          .from('schools')
          .select('id, time_zone, module_visibility')
          .eq('id', primarySchoolId)
          .maybeSingle()
        school = fallbackSchool
      }
    }
  } else {
    const { data: teacherSchool } = await admin
      .from('schools')
      .select('id, time_zone, module_visibility')
      .eq('id', workspace!.schoolId)
      .maybeSingle()
    school = teacherSchool
  }
  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })
  const timeZone = school.time_zone || 'America/New_York'
  const now = new Date()
  const today = schoolToday(timeZone, now)

  if (rollCall) {
    const visibility = normalizeModuleVisibility(school.module_visibility)
    if (!visibility.attendance || detectArchetype(visibility) === 'childcare') {
      return NextResponse.json({ error: 'Daily roll call is unavailable for this school.' }, { status: 403 })
    }
  }

  const records = typeof body?.student_id === 'string' ? [body] : body?.records
  const allowedStatuses: readonly string[] = rollCall ? ROLL_CALL_STATUSES : ['present', 'absent', 'late', 'excused']

  if (!Array.isArray(records) || !records.length || records.length > 500) {
    return NextResponse.json({ error: 'Valid attendance records are required.' }, { status: 400 })
  }

  for (const r of records) {
    if (!r || typeof r.student_id !== 'string' || !isDateString(r.date)) {
      return NextResponse.json({ error: 'Valid attendance records are required.' }, { status: 400 })
    }
    if (r.date > today) {
      if (r.status && ['present', 'absent', 'late', 'tardy', 'excused'].includes(r.status)) {
        return NextResponse.json(
          { error: 'Attendance cannot be recorded for future dates. Only notes may be added in advance.' },
          { status: 400 },
        )
      }
      if (typeof r.notes !== 'string' || !r.notes.trim()) {
        return NextResponse.json(
          { error: 'Attendance cannot be recorded for future dates. Only notes may be added in advance.' },
          { status: 400 },
        )
      }
    } else {
      if (!allowedStatuses.includes(r.status) || (onlyUnrecorded && r.status !== 'present')) {
        return NextResponse.json({ error: 'Valid attendance records are required.' }, { status: 400 })
      }
    }
  }

  const ids = [...new Set(records.map((r) => r.student_id))]
  if (workspace) {
    const assigned = new Set(workspace.studentIds)
    if (ids.some((id) => !assigned.has(id)) || records.some((r) => r.date !== today)) {
      return NextResponse.json(
        { error: 'Teachers may only record today’s attendance for their assigned students.' },
        { status: 403 },
      )
    }
  }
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

  const dates = [...new Set(records.map((r) => r.date))]
  const stamps = new Map<string, string>()
  if (rollCall) {
    try {
      for (const { date, status } of records) {
        if ((status === 'present' || status === 'tardy') && !stamps.has(date)) {
          stamps.set(date, date === today ? now.toISOString() : zonedIso(`${date}T12:00`, timeZone))
        }
      }
    } catch {
      return NextResponse.json({ error: 'Choose a valid attendance date for this school.' }, { status: 400 })
    }
  }
  const previous = new Map<string, {
    check_in_at: string | null
    check_in_by: string | null
    check_out_at: string | null
    check_out_by: string | null
  }>()
  if (rollCall && !onlyUnrecorded) {
    const { data: existing, error } = await admin
      .from('attendance')
      .select('student_id, date, check_in_at, check_in_by, check_out_at, check_out_by')
      .eq('school_id', school.id)
      .in('date', dates)
      .in('student_id', ids)
    if (error) return NextResponse.json({ error: 'Could not load existing attendance.' }, { status: 500 })
    for (const row of existing || []) previous.set(`${row.date}/${row.student_id}`, row)
  }

  const toUpsert = records.map(
    (r: { student_id: string; date: string; status?: string | null; notes?: string }) => {
      const isFuture = r.date > today
      const resolvedStatus = isFuture
        ? null
        : r.status === 'tardy'
          ? 'late'
          : r.status || null
      const baseRecord = {
        student_id: r.student_id,
        date: r.date,
        // The attendance schema and reporting use 'late' for tardy learners.
        status: resolvedStatus,
        notes: typeof r.notes === 'string' ? r.notes.slice(0, 5000) : null,
        school_id: school.id,
      }
      if (!rollCall || isFuture) return baseRecord

      const existing = previous.get(`${r.date}/${r.student_id}`)
      const present = r.status === 'present' || r.status === 'tardy'
      return {
        ...baseRecord,
        check_in_at: present ? existing?.check_in_at || existing?.check_out_at || stamps.get(r.date) : null,
        check_in_by: present ? existing?.check_in_by || user.id : null,
        check_out_at: present ? existing?.check_out_at || null : null,
        check_out_by: present ? existing?.check_out_by || null : null,
      }
    },
  )

  const { data, error } = await admin
    .from('attendance')
    .upsert(toUpsert, { onConflict: 'student_id,date', ignoreDuplicates: onlyUnrecorded })
    .select()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  if (onlyUnrecorded && data && data.length < toUpsert.length) {
    const { data: current, error: readError } = await admin
      .from('attendance')
      .select('*')
      .eq('school_id', school.id)
      .in('date', dates)
      .in('student_id', ids)
    if (!readError) return NextResponse.json({ attendance: current, marked_count: data.length })
  }
  if (onlyUnrecorded) return NextResponse.json({ attendance: data, marked_count: data?.length ?? 0 })
  return NextResponse.json({ attendance: data })
}
