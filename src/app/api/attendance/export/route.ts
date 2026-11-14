import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import {
  exportStaffTimeEntriesCsv,
  exportStudentAttendanceCsv,
  schoolToday,
  type StaffCsvExportRow,
  type StudentCsvExportRow,
} from '@/lib/attendance-timeclock'

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator') {
    return NextResponse.json({ error: 'Only operators can export attendance records.' }, { status: 403 })
  }

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id, time_zone, name')
    .eq('operator_id', user.id)
    .maybeSingle()

  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })
  const timeZone = school.time_zone || 'America/New_York'

  const { searchParams } = new URL(req.url)
  const kind = searchParams.get('kind') === 'staff' ? 'staff' : 'students'
  const today = schoolToday(timeZone)
  const from = searchParams.get('from') || today
  const to = searchParams.get('to') || today

  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return NextResponse.json(
      { error: "Invalid date range format. Expected 'YYYY-MM-DD'." },
      { status: 400 },
    )
  }

  if (kind === 'students') {
    const { data: attendanceRows, error } = await admin
      .from('attendance')
      .select('date, status, notes, check_in_at, check_out_at, students(first_name, last_name, grade_level)')
      .eq('school_id', school.id)
      .gte('date', from)
      .lte('date', to)
      .order('date', { ascending: true })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    type DbAttendanceRow = {
      date: string
      status: string
      notes: string | null
      check_in_at: string | null
      check_out_at: string | null
      students: {
        first_name: string
        last_name: string
        grade_level: string | null
      } | null
    }

    const mapped: StudentCsvExportRow[] = ((attendanceRows || []) as unknown as DbAttendanceRow[]).map((row) => ({
      date: row.date,
      student_name: row.students ? `${row.students.last_name}, ${row.students.first_name}` : 'Unknown Student',
      grade_level: row.students?.grade_level || '',
      status: row.status,
      check_in_at: row.check_in_at,
      check_out_at: row.check_out_at,
      notes: row.notes,
    }))

    const csvContent = exportStudentAttendanceCsv(mapped, timeZone)
    const filename = `student-attendance-${from}-to-${to}.csv`

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  }

  // kind === 'staff'
  const fromIso = `${from}T00:00:00.000Z`
  const toIso = `${to}T23:59:59.999Z`

  const { data: staffEntries, error } = await admin
    .from('staff_time_entries')
    .select('clock_in_at, clock_out_at, note, edited_at, staff_members(name, email, role)')
    .eq('school_id', school.id)
    .gte('clock_in_at', fromIso)
    .lte('clock_in_at', toIso)
    .order('clock_in_at', { ascending: true })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  type DbStaffTimeRow = {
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

  const mapped: StaffCsvExportRow[] = ((staffEntries || []) as unknown as DbStaffTimeRow[]).map((row) => ({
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
