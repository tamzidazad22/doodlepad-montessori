import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { findActiveOperatorSchoolId } from '@/lib/auth/operator'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import {
  exportStaffTimeEntriesCsv,
  exportStudentAttendanceCsv,
  formatTimeInSchoolZone,
  schoolToday,
  type StaffCsvExportRow,
  type StudentCsvExportRow,
} from '@/lib/attendance-timeclock'
import { formatGradeLabel } from '@/lib/grades'
import {
  buildStaffHoursReport,
  filterEntriesByLocalRange,
  staffHoursSummaryCsv,
  utcQueryWindow,
} from '@/lib/staff-hours-report'

type MatrixStudent = {
  id: string
  first_name: string
  last_name: string
  grade_level: string | null
}

type MatrixAttendanceRow = {
  student_id: string
  date: string
  status: string
  check_in_at: string | null
  check_out_at: string | null
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function parseIsoDate(value: string): Date | null {
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? parsed : null
}

function dateRange(from: Date, to: Date): string[] {
  const dates: string[] = []
  for (let cursor = from; cursor <= to; cursor = new Date(cursor.getTime() + 86_400_000)) {
    dates.push(cursor.toISOString().slice(0, 10))
  }
  return dates
}

function attendanceMatrixCsv({
  students,
  rows,
  studentClassesMap,
  dates,
  timeZone,
}: {
  students: MatrixStudent[]
  rows: MatrixAttendanceRow[]
  studentClassesMap: Map<string, string[]>
  dates: string[]
  timeZone: string
}): string {
  const attendanceByStudentDate = new Map<string, MatrixAttendanceRow>()
  for (const row of rows) attendanceByStudentDate.set(`${row.student_id}:${row.date}`, row)

  const dailyPresentCounts = new Map(dates.map((date) => [date, 0]))
  const sortedStudents = [...students].sort((a, b) => (
    a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name)
  ))
  const output: Array<Array<string | number>> = [
    ['Student Name', 'Grade / Class', ...dates, 'Days Present', 'Days Absent', 'Total Hours'],
  ]

  for (const student of sortedStudents) {
    let daysPresent = 0
    let daysAbsent = 0
    let totalHours = 0
    const attendanceCells = dates.map((date) => {
      const row = attendanceByStudentDate.get(`${student.id}:${date}`)
      if (!row) return '-'

      const hasClockRange = Boolean(row.check_in_at && row.check_out_at)
      const clockRange = hasClockRange
        ? ` (${formatTimeInSchoolZone(row.check_in_at, timeZone)} - ${formatTimeInSchoolZone(row.check_out_at, timeZone)})`
        : ''

      if (row.status === 'present' || row.status === 'tardy') {
        daysPresent += 1
        dailyPresentCounts.set(date, (dailyPresentCounts.get(date) || 0) + 1)
      } else if (row.status === 'absent') {
        daysAbsent += 1
      }

      if (hasClockRange) {
        const checkIn = new Date(row.check_in_at!).getTime()
        const checkOut = new Date(row.check_out_at!).getTime()
        if (Number.isFinite(checkIn) && Number.isFinite(checkOut) && checkOut >= checkIn) {
          totalHours += (checkOut - checkIn) / 3_600_000
        }
      }

      if (row.status === 'present') return `Present${clockRange}`
      if (row.status === 'absent') return 'Absent'
      if (row.status === 'tardy' || row.status === 'late') return `Late${clockRange}`
      return row.status.charAt(0).toUpperCase() + row.status.slice(1)
    })

    const gradeLabel = formatGradeLabel(student.grade_level)
    const classLabel = (studentClassesMap.get(student.id) || []).join(', ')
    output.push([
      `${student.last_name}, ${student.first_name}`,
      [gradeLabel, classLabel].filter(Boolean).join(' / '),
      ...attendanceCells,
      daysPresent,
      daysAbsent,
      totalHours.toFixed(1),
    ])
  }

  output.push([
    'Daily Present Count',
    '',
    ...dates.map((date) => dailyPresentCounts.get(date) || 0),
    '',
    '',
    '',
  ])
  return output.map((line) => line.map(csvCell).join(',')).join('\r\n')
}

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (!isOperatorRole(role)) {
    return NextResponse.json({ error: 'Only operators can export attendance records.' }, { status: 403 })
  }

  const admin = createAdminClient()
  let schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) {
    const { schoolId: opSchoolId } = await findActiveOperatorSchoolId(user.id, admin)
    schoolId = opSchoolId
  }

  if (!schoolId) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const { data: school } = await admin
    .from('schools')
    .select('id, time_zone, name')
    .eq('id', schoolId)
    .maybeSingle()

  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })
  const timeZone = school.time_zone || 'America/New_York'

  const { searchParams } = new URL(req.url)
  const kind = searchParams.get('kind') === 'staff' ? 'staff' : 'students'
  const today = schoolToday(timeZone)
  const from = searchParams.get('from') || today
  const to = searchParams.get('to') || today
  const classId = searchParams.get('classId')
  const studentId = searchParams.get('studentId')
  const rawStudentIds = searchParams.get('studentIds')

  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return NextResponse.json(
      { error: "Invalid date range format. Expected 'YYYY-MM-DD'." },
      { status: 400 },
    )
  }

  if (kind === 'students') {
    const requestedFormat = searchParams.get('format')
    const isMatrixExport = requestedFormat === 'matrix' || requestedFormat === 'grid'
    const filename = isMatrixExport
      ? `attendance-regulatory-matrix-${from}-to-${to}.csv`
      : `attendance-report-${from}-to-${to}.csv`

    const matrixFrom = isMatrixExport ? parseIsoDate(from) : null
    const matrixTo = isMatrixExport ? parseIsoDate(to) : null
    if (isMatrixExport && (!matrixFrom || !matrixTo || matrixFrom > matrixTo)) {
      return NextResponse.json({ error: 'Invalid attendance matrix date range.' }, { status: 400 })
    }

    // Determine target student filtering
    let allowedStudentIds: Set<string> | null = null

    if (classId && classId !== 'all') {
      const { data: schoolClass } = await admin
        .from('school_classes')
        .select('id, name, student_ids')
        .eq('id', classId)
        .eq('school_id', school.id)
        .maybeSingle()

      const classStudentIds = Array.isArray(schoolClass?.student_ids) ? (schoolClass.student_ids as string[]) : []
      allowedStudentIds = new Set(classStudentIds)
    }

    if (studentId && studentId !== 'all') {
      if (allowedStudentIds === null) {
        allowedStudentIds = new Set([studentId])
      } else {
        if (allowedStudentIds.has(studentId)) {
          allowedStudentIds = new Set([studentId])
        } else {
          allowedStudentIds = new Set() // Selected student not in the selected class
        }
      }
    } else if (rawStudentIds && rawStudentIds !== 'all') {
      const requested = rawStudentIds.split(',').map((s) => s.trim()).filter(Boolean)
      if (allowedStudentIds === null) {
        allowedStudentIds = new Set(requested)
      } else {
        allowedStudentIds = new Set(requested.filter((id) => allowedStudentIds!.has(id)))
      }
    }

    // If a filter was applied and resulted in 0 matching students, return empty CSV with headers
    if (allowedStudentIds !== null && allowedStudentIds.size === 0) {
      const csvContent = isMatrixExport
        ? attendanceMatrixCsv({
            students: [],
            rows: [],
            studentClassesMap: new Map(),
            dates: dateRange(matrixFrom!, matrixTo!),
            timeZone,
          })
        : exportStudentAttendanceCsv([], timeZone)
      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      })
    }

    let query = admin
      .from('attendance')
      .select('student_id, date, status, notes, check_in_at, check_out_at, students(id, first_name, last_name, grade_level)')
      .eq('school_id', school.id)
      .gte('date', from)
      .lte('date', to)

    if (allowedStudentIds !== null) {
      const idArray = Array.from(allowedStudentIds)
      if (idArray.length === 1) {
        query = query.eq('student_id', idArray[0])
      } else {
        query = query.in('student_id', idArray)
      }
    }

    if (isMatrixExport) query = query.limit(10_000)

    query = query.order('date', { ascending: true })

    const studentsPromise = isMatrixExport
      ? (() => {
          let studentsQuery = admin
            .from('students')
            .select('id, first_name, last_name, grade_level')
            .eq('school_id', school.id)
          if (allowedStudentIds !== null) {
            const ids = Array.from(allowedStudentIds)
            studentsQuery = ids.length === 1 ? studentsQuery.eq('id', ids[0]) : studentsQuery.in('id', ids)
          }
          return studentsQuery.limit(10_000)
        })()
      : Promise.resolve({ data: null, error: null })

    const [{ data: attendanceRows, error }, { data: classesData }, studentsResult] = await Promise.all([
      query,
      admin
        .from('school_classes')
        .select('id, name, student_ids')
        .eq('school_id', school.id)
        .eq('archived', false),
      studentsPromise,
    ])

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    if (studentsResult.error) {
      return NextResponse.json({ error: studentsResult.error.message }, { status: 400 })
    }

    // Build map of student_id -> class names
    const studentClassesMap = new Map<string, string[]>()
    for (const c of classesData || []) {
      for (const sId of (c.student_ids || []) as string[]) {
        const list = studentClassesMap.get(sId) || []
        list.push(c.name)
        studentClassesMap.set(sId, list)
      }
    }

    if (isMatrixExport) {
      const csvContent = attendanceMatrixCsv({
        students: (studentsResult.data || []) as MatrixStudent[],
        rows: (attendanceRows || []) as MatrixAttendanceRow[],
        studentClassesMap,
        dates: dateRange(matrixFrom!, matrixTo!),
        timeZone,
      })
      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      })
    }

    type DbAttendanceRow = {
      student_id: string
      date: string
      status: string
      notes: string | null
      check_in_at: string | null
      check_out_at: string | null
      students: {
        id?: string
        first_name: string
        last_name: string
        grade_level: string | null
      } | null
    }

    const mapped: StudentCsvExportRow[] = ((attendanceRows || []) as unknown as DbAttendanceRow[]).map((row) => {
      const studentClassNames = (row.student_id ? studentClassesMap.get(row.student_id) : null) || []
      const classStr = studentClassNames.join(', ')
      const gradeStr = row.students?.grade_level ? formatGradeLabel(row.students.grade_level) : ''
      const gradeOrClass = [gradeStr, classStr].filter(Boolean).join(' / ') || gradeStr || classStr || ''

      return {
        date: row.date,
        student_name: row.students ? `${row.students.last_name}, ${row.students.first_name}` : 'Unknown Student',
        grade_level: row.students?.grade_level || '',
        grade_or_class: gradeOrClass,
        status: row.status,
        check_in_at: row.check_in_at,
        check_out_at: row.check_out_at,
        notes: row.notes,
      }
    })

    const csvContent = exportStudentAttendanceCsv(mapped, timeZone)

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  }

  // kind === 'staff'. The range is in school-local days: fetch a wider UTC window,
  // then keep entries whose school-local clock-in date is inside [from, to].
  const { fromIso, toIso } = utcQueryWindow(from, to)

  const { data: staffEntries, error } = await admin
    .from('staff_time_entries')
    .select('id, staff_member_id, clock_in_at, clock_out_at, note, edited_at, staff_members(name, email, role)')
    .eq('school_id', school.id)
    .gte('clock_in_at', fromIso)
    .lt('clock_in_at', toIso)
    .order('clock_in_at', { ascending: true })
    .limit(10000)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  type DbStaffTimeRow = {
    id: string
    staff_member_id: string | null
    clock_in_at: string
    clock_out_at: string | null
    note: string | null
    edited_at: string | null
    staff_members: {
      name: string | null
      email: string
      role: string | null
    } | null
  }

  const rows = filterEntriesByLocalRange((staffEntries || []) as unknown as DbStaffTimeRow[], timeZone, from, to)
  const format = searchParams.get('format')

  if (format === 'json' || format === 'summary') {
    const report = buildStaffHoursReport({
      timeZone,
      from,
      to,
      entries: rows.map((row) => ({
        id: row.id,
        staff_member_id: row.staff_member_id,
        name: row.staff_members?.name || row.staff_members?.email || 'Staff Member',
        role: row.staff_members?.role || 'Staff',
        clock_in_at: row.clock_in_at,
        clock_out_at: row.clock_out_at,
        note: row.note,
        edited_at: row.edited_at,
      })),
    })
    if (format === 'json') {
      return NextResponse.json({ schoolName: school.name, timeZone, report })
    }
    return new NextResponse(staffHoursSummaryCsv(report), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="staff-hours-summary-${from}-to-${to}.csv"`,
      },
    })
  }

  const mapped: StaffCsvExportRow[] = rows.map((row) => ({
    date: schoolToday(timeZone, new Date(row.clock_in_at)),
    staff_name: row.staff_members?.name || row.staff_members?.email || 'Staff Member',
    role: row.staff_members?.role || 'Staff',
    clock_in_at: row.clock_in_at,
    clock_out_at: row.clock_out_at,
    note: row.note,
    edited: Boolean(row.edited_at),
  }))

  const csvContent = exportStaffTimeEntriesCsv(mapped, timeZone)
  const filename = `staff-timeclock-${from}-to-${to}.csv`

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
