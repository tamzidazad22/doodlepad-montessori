import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getRequestUser } from '@/lib/auth/request-user'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { schoolToday } from '@/lib/attendance-timeclock'
import { loadFieldTripRoster } from '@/lib/field-trip-server'
import AttendanceTimeclockClient from './AttendanceTimeclockClient'
import { detectArchetype } from '@/lib/modules'

export default async function AttendancePage(props: {
  searchParams?: Promise<{ tab?: string; date?: string; view?: string }> | { tab?: string; date?: string; view?: string }
}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)

  if (!isOperatorRole(role) && role !== 'teacher_guide') {
    redirect(getRoleHomePath(role))
  }

  const { schoolId, moduleVisibility } = await getPrimarySchoolContextForUser(user, role)
  if (!schoolId || moduleVisibility.attendance === false) {
    redirect(getRoleHomePath(role))
  }

  const resolvedParams = props.searchParams ? await props.searchParams : undefined
  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id, name, time_zone')
    .eq('id', schoolId)
    .single()

  const timeZone = school?.time_zone || 'America/New_York'
  const today = schoolToday(timeZone)

  if (role === 'teacher_guide') {
    if (detectArchetype(moduleVisibility) === 'childcare') redirect('/teacher-home')
    const workspace = await getTeacherWorkspace(user)
    if (workspace.schoolId !== schoolId) redirect('/teacher-home')
    const [students, attendance, notices] = workspace.studentIds.length ? await Promise.all([
      admin.from('students')
        .select('id, first_name, last_name, grade_level, allergies')
        .eq('school_id', schoolId)
        .eq('status', 'active')
        .in('id', workspace.studentIds)
        .order('last_name'),
      admin.from('attendance')
        .select('*')
        .eq('school_id', schoolId)
        .eq('date', today)
        .in('student_id', workspace.studentIds),
      admin.from('advance_absences')
        .select('*')
        .eq('school_id', schoolId)
        .eq('status', 'acknowledged')
        .lte('start_date', today)
        .gte('end_date', today)
        .in('student_id', workspace.studentIds),
    ]) : [null, null, null]

    if (students?.error || attendance?.error) {
      return <p role="alert" className="p-8 text-rose-700">Attendance could not be loaded. Refresh to try again.</p>
    }

    return (
      <AttendanceTimeclockClient
        schoolId={schoolId}
        schoolName={school?.name || ''}
        timeZone={timeZone}
        today={today}
        initialDate={today}
        initialTab="students"
        moduleVisibility={moduleVisibility}
        teacherView
        students={students?.data || []}
        classes={workspace.classes}
        staff={[]}
        initialAttendance={attendance?.data || []}
        initialStaffEntries={[]}
        initialOpenEntries={[]}
        initialAdvanceNotices={notices?.data || []}
      />
    )
  }

  const initialDate = resolvedParams?.date || today
  const initialTab = resolvedParams?.tab === 'staff' ? 'staff' : 'students'
  const initialShowHeadcount = resolvedParams?.view === 'headcount'

  // Fetch students, classes, staff members, families, and today's records
  const [
    studentsResult,
    classesResult,
    staffResult,
    attendanceResult,
    timeEntriesResult,
    familiesResult,
    fieldTripRoster,
    advanceNoticesResult,
  ] = await Promise.all([
    admin
      .from('students')
      .select('id, first_name, last_name, grade_level, status, family_id, parent_name, parent_email, allergies, notes')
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
    admin
      .from('families')
      .select('id, name, email, phone, secondary_parent_name, secondary_parent_phone, secondary_guardian_name, secondary_guardian_phone')
      .eq('school_id', schoolId),
    loadFieldTripRoster(admin, schoolId).catch(() => []),
    admin
      .from('advance_absences')
      .select('*')
      .eq('school_id', schoolId)
      .eq('status', 'acknowledged')
      .lte('start_date', initialDate)
      .gte('end_date', initialDate)
      .then((r) => r, () => ({ data: [] })),
  ])

  // Build family & emergency contact lookups
  const familyMap = new Map((familiesResult.data || []).map((f) => [f.id, f]))
  const fieldTripMap = new Map((fieldTripRoster || []).map((s) => [s.id, s]))

  const enrichedStudents = (studentsResult.data || []).map((s) => {
    const fam = s.family_id ? familyMap.get(s.family_id) : undefined
    const ft = fieldTripMap.get(s.id)

    const primaryName = (s.parent_name || fam?.name || ft?.emergencyContacts?.[0]?.name || '').trim() || 'Parent / Guardian'
    const primaryPhone = (fam?.phone || ft?.emergencyContacts?.[0]?.phone || '').trim()

    const secondaryName = (fam?.secondary_parent_name || fam?.secondary_guardian_name || ft?.pickupPeople?.[0]?.name || ft?.emergencyContacts?.[1]?.name || '').trim()
    const secondaryPhone = (fam?.secondary_parent_phone || fam?.secondary_guardian_phone || ft?.pickupPeople?.[0]?.phone || ft?.emergencyContacts?.[1]?.phone || '').trim()

    const pickupPeople = ft?.pickupPeople && ft.pickupPeople.length > 0
      ? ft.pickupPeople
      : secondaryName
      ? [{ name: secondaryName, relationship: 'Authorized Pickup / Guardian', phone: secondaryPhone }]
      : []

    const emergencyContacts = ft?.emergencyContacts && ft.emergencyContacts.length > 0
      ? ft.emergencyContacts
      : primaryPhone
      ? [{ name: primaryName, relationship: 'Primary Guardian', phone: primaryPhone }]
      : []

    return {
      id: s.id,
      first_name: s.first_name,
      last_name: s.last_name,
      grade_level: s.grade_level,
      status: s.status,
      family_id: s.family_id,
      primary_guardian_name: primaryName,
      primary_guardian_phone: primaryPhone,
      secondary_guardian_name: secondaryName || null,
      secondary_guardian_phone: secondaryPhone || null,
      pickup_guardian: secondaryName || (pickupPeople[0]?.name) || primaryName,
      pickup_people: pickupPeople,
      emergency_contacts: emergencyContacts,
      allergies: ft?.allergies || (s as { allergies?: string | null }).allergies || null,
      medical_notes: ft?.medicalNotes || null,
      carries_epipen: ft?.carriesEpipen || false,
      epipen_location: ft?.epipenLocation || null,
      notes: (s as { notes?: string | null }).notes || null,
    }
  })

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
      initialShowHeadcount={initialShowHeadcount}
      moduleVisibility={moduleVisibility}
      students={enrichedStudents}
      classes={classesResult.data || []}
      staff={staffResult.data || []}
      initialAttendance={attendanceResult.data || []}
      initialStaffEntries={timeEntriesResult.data || []}
      initialOpenEntries={openEntries || []}
      initialAdvanceNotices={advanceNoticesResult.data || []}
    />
  )
}
