import { createClient } from '@/lib/supabase/server'
import StudentsClient from './StudentsClient'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'

export default async function StudentsPage({
  compact = false,
}: {
  compact?: boolean
} = {}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator') {
    redirect(getRoleHomePath(role))
  }

  let students = []
  const attendance: Record<string, string> = {}

  if (user) {
    const { data: school } = await supabase.from('schools').select('id').eq('operator_id', user.id).single()
    if (school) {
      const { data: studentData } = await supabase
        .from('students').select('*').eq('school_id', school.id).order('last_name')
      students = studentData || []

      const today = new Date().toISOString().split('T')[0]
      const { data: attData } = await supabase
        .from('attendance').select('student_id, status').eq('date', today)
      if (attData) {
        attData.forEach(r => { attendance[r.student_id] = r.status })
      }
    }
  }

  return <StudentsClient compact={compact} initialStudents={students} initialAttendance={attendance} />
}
