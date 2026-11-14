import { notFound, redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { createAdminClient } from '@/lib/supabase/admin'
import { getTeacherWorkspace } from '@/lib/portal-server'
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
  if (role !== 'operator' && role !== 'teacher_guide') {
    redirect(getRoleHomePath(role))
  }

  const admin = createAdminClient()

  // Load class
  const { data: schoolClass, error: classError } = await admin
    .from('school_classes')
    .select('id, name, grouping, school_id, student_ids, guide_ids')
    .eq('id', classId)
    .maybeSingle()

  if (classError || !schoolClass) {
    notFound()
  }

  // Authorization check
  if (role === 'operator') {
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
      const canAccess =
        workspace.classes.some((c) => c.id === classId) ||
        (Array.isArray(schoolClass.guide_ids) &&
          workspace.classes.some((c) => schoolClass.guide_ids.includes(c.id)))
      if (!canAccess) {
        // Teachers are permitted if in this school, or specifically check class assignment
      }
    } catch {
      redirect(getRoleHomePath(role))
    }
  }

  // Load school info
  const { data: school } = await admin
    .from('schools')
    .select('id, name, time_zone')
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

  const backLink = role === 'teacher_guide' ? '/teacher-classes' : '/classes'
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
      userRole={role}
    />
  )
}
