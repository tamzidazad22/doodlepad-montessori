import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { findActiveOperatorSchoolId } from '@/lib/auth/operator'
import { getTeacherWorkspace } from '@/lib/portal-server'
import {
  buildStudentCheckMutation,
  schoolToday,
  validateCheckDirection,
} from '@/lib/attendance-timeclock'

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

  const admin = createAdminClient()
  let schoolId: string | null = null
  let timeZone = 'America/New_York'
  let teacherStudentIds: string[] | null = null

  if (isOperatorRole(role)) {
    const { schoolId: opSchoolId } = await findActiveOperatorSchoolId(user.id, admin)
    if (!opSchoolId) return NextResponse.json({ error: 'No school found' }, { status: 404 })
    const { data: school } = await admin
      .from('schools')
      .select('id, time_zone')
      .eq('id', opSchoolId)
      .maybeSingle()
    if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })
    schoolId = school.id
    if (school.time_zone) timeZone = school.time_zone
  } else {
    // teacher_guide
    const workspace = await getTeacherWorkspace(user)
    if (!workspace.schoolId) {
      return NextResponse.json({ error: 'No school assigned to teacher' }, { status: 404 })
    }
    schoolId = workspace.schoolId
    teacherStudentIds = workspace.studentIds

    const { data: school } = await admin
      .from('schools')
      .select('time_zone')
      .eq('id', schoolId)
      .maybeSingle()
    if (school?.time_zone) timeZone = school.time_zone
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 })
  }

  const { student_id, student_ids, direction, date: requestedDate, at } = body

  if (!schoolId) {
    return NextResponse.json({ error: 'No school found for user.' }, { status: 404 })
  }

  if (!student_id && (!Array.isArray(student_ids) || student_ids.length === 0)) {
    return NextResponse.json({ error: 'student_id or student_ids is required' }, { status: 400 })
  }

  let validDirection: 'in' | 'out'
  try {
    validDirection = validateCheckDirection(direction)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid direction'
    return NextResponse.json({ error: message }, { status: 400 })
  }

  const todayDate = schoolToday(timeZone)
  const targetDate = typeof requestedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
    ? requestedDate
    : todayDate

  if (targetDate > todayDate) {
    return NextResponse.json(
      { error: 'Attendance cannot be recorded for future dates. Only notes may be added in advance.' },
      { status: 400 },
    )
  }

  // Teachers may only record check in / out for today
  if (role === 'teacher_guide' && targetDate !== todayDate) {
    return NextResponse.json(
      { error: 'Teachers may only record attendance for today.' },
      { status: 403 },
    )
  }

  // Bulk student check-in path
  if (Array.isArray(student_ids) && student_ids.length > 0) {
    const rawIds = student_ids.filter((id): id is string => typeof id === 'string' && id.length > 0)
    if (!rawIds.length) {
      return NextResponse.json({ error: 'Valid student_ids are required' }, { status: 400 })
    }

    // Verify all students belong to this school
    const { data: students, error: studentError } = await admin
      .from('students')
      .select('id, school_id')
      .eq('school_id', schoolId)
      .in('id', rawIds)

    if (studentError || !students || students.length !== rawIds.length) {
      return NextResponse.json({ error: 'Some students were not found in this school.' }, { status: 404 })
    }

    if (role === 'teacher_guide') {
      const allAssigned = rawIds.every((id) => teacherStudentIds && teacherStudentIds.includes(id))
      if (!allAssigned) {
        return NextResponse.json({ error: 'Some students are not in your assigned classes.' }, { status: 403 })
      }
    }

    // Stamp time: operator may pass custom ISO `at`, teacher always uses now
    let nowIso = new Date().toISOString()
    if (role === 'operator' && typeof at === 'string' && !isNaN(new Date(at).getTime())) {
      nowIso = new Date(at).toISOString()
    }

    // Fetch existing attendance rows for these students
    const { data: existingRows } = await admin
      .from('attendance')
      .select('*')
      .eq('date', targetDate)
      .in('student_id', rawIds)

    const existingMap = new Map<string, Record<string, unknown>>()
    for (const r of existingRows || []) {
      existingMap.set(r.student_id as string, r)
    }

    const mutations = []
    for (const sId of rawIds) {
      const existing = existingMap.get(sId)
      try {
        const m = buildStudentCheckMutation({
          existingRow: existing,
          direction: validDirection,
          nowIso,
          actorId: user.id,
          schoolId,
          studentId: sId,
          date: targetDate,
        })
        mutations.push(m)
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to build check mutation'
        return NextResponse.json({ error: msg }, { status: 400 })
      }
    }

    const { data: updatedRecords, error: upsertError } = await admin
      .from('attendance')
      .upsert(mutations, { onConflict: 'student_id,date' })
      .select('*, students(first_name, last_name, grade_level)')

    if (upsertError) {
      return NextResponse.json({ error: upsertError.message }, { status: 400 })
    }

    return NextResponse.json({
      success: true,
      records: updatedRecords || [],
    })
  }

  // Single student check-in/out path
  if (typeof student_id !== 'string') {
    return NextResponse.json({ error: 'student_id is required' }, { status: 400 })
  }

  // Verify student belongs to this school
  const { data: student, error: studentError } = await admin
    .from('students')
    .select('id, school_id')
    .eq('id', student_id)
    .eq('school_id', schoolId)
    .maybeSingle()

  if (studentError || !student) {
    return NextResponse.json({ error: 'Student not found in this school.' }, { status: 404 })
  }

  // If teacher, verify student belongs to their assigned classes
  if (role === 'teacher_guide' && (!teacherStudentIds || !teacherStudentIds.includes(student_id))) {
    return NextResponse.json(
      { error: 'Student is not in your assigned classes.' },
      { status: 403 },
    )
  }

  // Stamp time: operator may pass custom ISO `at`, teacher always uses now
  let nowIso = new Date().toISOString()
  if (role === 'operator' && typeof at === 'string' && !isNaN(new Date(at).getTime())) {
    nowIso = new Date(at).toISOString()
  }

  // Fetch existing attendance row for (student_id, date) if present
  const { data: existingRow } = await admin
    .from('attendance')
    .select('*')
    .eq('student_id', student_id)
    .eq('date', targetDate)
    .maybeSingle()

  let mutation
  try {
    mutation = buildStudentCheckMutation({
      existingRow,
      direction: validDirection,
      nowIso,
      actorId: user.id,
      schoolId,
      studentId: student_id,
      date: targetDate,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to build check mutation'
    return NextResponse.json({ error: message }, { status: 400 })
  }

  const { data: updatedRecord, error: upsertError } = await admin
    .from('attendance')
    .upsert(mutation, { onConflict: 'student_id,date' })
    .select('*, students(first_name, last_name, grade_level)')
    .single()

  if (upsertError) {
    return NextResponse.json({ error: upsertError.message }, { status: 400 })
  }

  return NextResponse.json({
    success: true,
    record: updatedRecord,
  })
}
