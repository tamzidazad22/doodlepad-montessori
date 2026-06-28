import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import ParentsClient from './ParentsClient'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'

export default async function ParentsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator' && role !== 'parent') {
    redirect(getRoleHomePath(role))
  }

  let announcements = []
  let students = []
  let attendance = []
  let grades = []

  if (user) {
    if (role === 'operator') {
      const { data: school } = await supabase.from('schools').select('id').eq('operator_id', user.id).single()
      if (school) {
        const [annRes, studRes] = await Promise.all([
          supabase.from('announcements').select('*').eq('school_id', school.id).order('is_pinned', { ascending: false }).order('created_at', { ascending: false }),
          supabase.from('students').select('*').eq('school_id', school.id).order('last_name'),
        ])
        announcements = annRes.data || []
        students = studRes.data || []
      }
    } else if (role === 'parent' && user.email) {
      const admin = createAdminClient()
      const { data: childRecords } = await admin
        .from('students')
        .select('*')
        .ilike('parent_email', user.email)
        .order('last_name')

      students = childRecords || []
      const schoolIds = Array.from(new Set(students.map((student) => student.school_id).filter(Boolean)))
      const studentIds = students.map((student) => student.id).filter(Boolean)

      if (schoolIds.length > 0) {
        const { data: parentAnnouncements } = await admin
          .from('announcements')
          .select('*')
          .in('school_id', schoolIds)
          .in('audience', ['all', 'parents'])
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false })

        announcements = parentAnnouncements || []
      }

      if (studentIds.length > 0) {
        const [attendanceRes, gradesRes] = await Promise.all([
          admin.from('attendance').select('*').in('student_id', studentIds).order('date', { ascending: false }),
          admin.from('grades').select('*').in('student_id', studentIds).order('graded_at', { ascending: false }),
        ])
        attendance = attendanceRes.data || []
        grades = gradesRes.data || []
      }
    }
  }

  return (
    <ParentsClient
      viewerRole={role}
      initialAnnouncements={announcements}
      initialStudents={students}
      initialAttendance={attendance}
      initialGrades={grades}
    />
  )
}
