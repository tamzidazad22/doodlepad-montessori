import { notFound, redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { createAdminClient } from '@/lib/supabase/admin'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { normalizeModuleVisibility } from '@/lib/modules'
import TeacherDailyFeedClient from './TeacherDailyFeedClient'

export default async function ClassDailyFeedPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: classId } = await params
  const user = await getRequestUser()
  if (!user) redirect('/login')

  const role = getUserRole(user)
  if (!isOperatorRole(role) && role !== 'teacher_guide') {
    redirect(getRoleHomePath(role))
  }

  const admin = createAdminClient()

  // Load class
  const { data: schoolClass, error: classError } = await admin
    .from('school_classes')
    .select('id, name, grouping, school_id, student_ids')
    .eq('id', classId)
    .eq('archived', false)
    .maybeSingle()

  if (classError || !schoolClass) {
    notFound()
  }

  // Authorization check
  if (isOperatorRole(role)) {
    const { data: school } = await admin
      .from('schools')
      .select('id')
      .eq('id', schoolClass.school_id)
      .eq('operator_id', user.id)
      .maybeSingle()

    if (!school) {
      redirect(getRoleHomePath(role))
    }
  } else if (role === 'teacher_guide') {
    try {
      const workspace = await getTeacherWorkspace(user)
      if (workspace.schoolId !== schoolClass.school_id) {
        redirect(getRoleHomePath(role))
      }
      if (!workspace.classes.some((c) => c.id === classId)) {
        redirect(getRoleHomePath(role))
      }
    } catch {
      redirect(getRoleHomePath(role))
    }
  }

  // Load school info
  const { data: school } = await admin
    .from('schools')
    .select('id, name, time_zone, module_visibility')
    .eq('id', schoolClass.school_id)
    .maybeSingle()

  // Load students belonging to this class
  const studentIds = (schoolClass.student_ids as string[]) || []
  let students: Array<{ id: string; first_name: string; last_name: string; grade_level?: string | null }> = []

  if (studentIds.length > 0) {
    const { data: studentRows } = await admin
      .from('students')
      .select('id, first_name, last_name, grade_level, status')
      .eq('school_id', schoolClass.school_id)
      .in('id', studentIds)
      .order('first_name')

    students = (studentRows || []).filter((s) => s.status !== 'inactive')
  }

  const isRoomLog = normalizeModuleVisibility(school?.module_visibility).daily_care
  const backLink = isRoomLog ? '/classes/room-log' : role === 'teacher_guide' ? '/teacher-classes' : '/classes'
  const timeZone = school?.time_zone || 'America/New_York'

  return (
    <TeacherDailyFeedClient
      classInfo={{
        id: schoolClass.id,
        name: schoolClass.name,
        grouping: schoolClass.grouping,
        school_id: schoolClass.school_id,
        student_ids: studentIds,
      }}
      students={students}
      schoolName={school?.name || 'Microschool'}
      timeZone={timeZone}
      backLink={backLink}
      isRoomLog={isRoomLog}
      userRole={role === 'teacher_guide' ? 'teacher_guide' : 'operator'}
    />
  )
}
