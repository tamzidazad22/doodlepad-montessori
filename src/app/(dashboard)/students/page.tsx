import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import StudentsClient from './StudentsClient'
import { loadGradeOptions } from '@/lib/grades-server'
import { loadFieldTripRoster, type FieldTripStudent } from '@/lib/field-trip-server'
import type { GradeChoice } from '@/lib/grades'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getSchoolTimeZone } from '@/lib/school-week'
import { todayIn } from '@/lib/week-calendar'
import { DEFAULT_TIME_ZONE } from '@/lib/school-settings'
import { detectArchetype, normalizeModuleVisibility, type SchoolArchetype } from '@/lib/modules'
import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'

export default async function StudentsPage() {
  const supabase = await createClient()
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (role !== 'operator') {
    redirect(getRoleHomePath(role))
  }

  let schoolModel: SchoolArchetype = 'custom'
  let students = []
  let families: { id: string; name: string }[] = []
  let classes: { id: string; name: string; student_ids: string[] }[] = []
  let grades: GradeChoice[] = []
  let currency = 'USD'
  let emergencyRoster: FieldTripStudent[] = []
  let schoolName = ''
  const attendance: Record<string, string> = {}
  // "Today" is the school's calendar day, not the server's (UTC) day.
  let today = todayIn(DEFAULT_TIME_ZONE)

  if (user) {
    const { data: school } = await supabase.from('schools').select('id,currency,name,module_visibility').eq('operator_id', user.id).single()
    if (school) {
      schoolModel = detectArchetype(normalizeModuleVisibility(school.module_visibility))
      grades = await loadGradeOptions(createAdminClient(), school.id)
      currency = String(school.currency || 'USD').toUpperCase()
      schoolName = String(school.name || '')
      today = todayIn(await getSchoolTimeZone(createAdminClient(), school.id))
      emergencyRoster = await loadFieldTripRoster(createAdminClient(), school.id)
      const [studentData, classData, attData, familyData] = await Promise.all([
        supabase.from('students').select('*').eq('school_id', school.id).order('last_name'),
        supabase
          .from('school_classes')
          .select('id,name,student_ids')
          .eq('school_id', school.id)
          .eq('archived', false)
          .order('name'),
        supabase
          .from('attendance')
          .select('student_id, status')
          .eq('school_id', school.id)
          .eq('date', today),
        supabase
          .from('families')
          .select('id,name')
          .eq('school_id', school.id)
          .eq('status', 'active')
          .order('name'),
      ])
      families = (familyData.data || []) as typeof families
      students = studentData.data || []
      classes = (classData.data || []) as typeof classes
      attData.data?.forEach((r) => {
        attendance[r.student_id] = r.status
      })
    }
  }

  return (
    <StudentsClient
      families={families}
      grades={grades}
      currency={currency}
      today={today}
      classes={classes}
      initialStudents={students}
      initialAttendance={attendance}
      emergencyRoster={emergencyRoster}
      schoolName={schoolName}
      schoolModel={schoolModel}
    />
  )
}
