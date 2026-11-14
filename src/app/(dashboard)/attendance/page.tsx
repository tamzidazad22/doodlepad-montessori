import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getRequestUser } from '@/lib/auth/request-user'
import { schoolToday } from '@/lib/attendance-timeclock'
import AttendanceTimeclockClient from './AttendanceTimeclockClient'

export default async function AttendancePage(props: {
  searchParams?: Promise<{ tab?: string; date?: string }> | { tab?: string; date?: string }
}) {
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (role !== 'operator') {
    redirect(getRoleHomePath(role))
  }

  const { schoolId, moduleVisibility } = await getPrimarySchoolContextForUser(user, role)
  if (!schoolId || moduleVisibility.attendance === false) {
    redirect('/dashboard')
  }

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id, name, time_zone')
    .eq('id', schoolId)
    .single()

  const timeZone = school?.time_zone || 'America/New_York'
  const today = schoolToday(timeZone)

  const resolvedParams = props.searchParams ? await props.searchParams : undefined
  const initialDate = resolvedParams?.date || today
  const initialTab = resolvedParams?.tab === 'staff' ? 'staff' : 'students'

  // Fetch students, classes, staff members, and today's records
  const [studentsResult, classesResult, staffResult, attendanceResult, timeEntriesResult] =
    await Promise.all([
      admin
        .from('students')
        .select('id, first_name, last_name, grade_level, status')
        .eq('school_id', schoolId)
        .eq('status', 'active')
        .order('last_name'),
      admin
        .from('school_classes')
        .select('id, name, student_ids')
        .eq('school_id', schoolId)
        .eq('archived', false)
        .order('name'),
      admin
        .from('staff_members')
        .select('id, name, email, role, status')
        .eq('school_id', schoolId)
        .order('name'),
      admin
        .from('attendance')
        .select('*, students(first_name, last_name, grade_level)')
        .eq('school_id', schoolId)
        .eq('date', initialDate),
      admin
        .from('staff_time_entries')
        .select('*, staff_members(id, name, email, role)')
        .eq('school_id', schoolId)
        .gte('clock_in_at', `${initialDate}T00:00:00.000Z`)
        .lte('clock_in_at', `${initialDate}T23:59:59.999Z`)
        .order('clock_in_at', { ascending: false }),
    ])

  // Also query any currently open staff time entries
  const { data: openEntries } = await admin
    .from('staff_time_entries')
    .select('*, staff_members(id, name, email, role)')
    .eq('school_id', schoolId)
    .is('clock_out_at', null)
    .order('clock_in_at', { ascending: false })

  return (
    <AttendanceTimeclockClient
      schoolId={schoolId}
      schoolName={school?.name || ''}
      timeZone={timeZone}
      today={today}
      initialDate={initialDate}
      initialTab={initialTab}
      students={studentsResult.data || []}
      classes={classesResult.data || []}
      staff={staffResult.data || []}
      initialAttendance={attendanceResult.data || []}
      initialStaffEntries={timeEntriesResult.data || []}
      initialOpenEntries={openEntries || []}
    />
  )
}
