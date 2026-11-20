import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import StudentsClient from './StudentsClient'
import { loadGradeOptions } from '@/lib/grades-server'
import { loadFieldTripRoster, loadEmergencySheetRoster, type FieldTripStudent } from '@/lib/field-trip-server'
import { buildEmergencyBinder, type EmergencySheetData } from '@/lib/emergency-sheet'
import { getSchoolProfile } from '@/lib/school-profile'
import type { EmergencySheetSchool } from '@/components/students/EmergencySheet'
import type { GradeChoice } from '@/lib/grades'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getSchoolTimeZone } from '@/lib/school-week'
import { todayIn } from '@/lib/week-calendar'
import { DEFAULT_TIME_ZONE } from '@/lib/school-settings'
import { detectArchetype, normalizeModuleVisibility, type SchoolArchetype } from '@/lib/modules'
import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'

export default async function StudentsPage({
  searchParams,
}: {
  searchParams?: Promise<{ record?: string }> | { record?: string }
} = {}) {
  const supabase = await createClient()
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (!isOperatorRole(role)) {
    redirect(getRoleHomePath(role))
  }

  let schoolModel: SchoolArchetype = 'custom'
  let students = []
  let families: { id: string; name: string }[] = []
  let classes: { id: string; name: string; student_ids: string[] }[] = []
  let grades: GradeChoice[] = []
  let currency = 'USD'
  let emergencyRoster: FieldTripStudent[] = []
  let emergencySheets: EmergencySheetData[] = []
  let schoolName = ''
  let emergencySchool: EmergencySheetSchool = {
    name: '',
    logoUrl: null,
    phone: null,
    email: null,
    address: null,
    website: null,
  }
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
      const [emergencySources, schoolProfile] = await Promise.all([
        loadEmergencySheetRoster(createAdminClient(), school.id),
        getSchoolProfile(createAdminClient(), school.id),
      ])
      emergencySheets = buildEmergencyBinder(emergencySources, today)
      emergencySchool = {
        name: schoolProfile.name || schoolName,
        logoUrl: schoolProfile.logoUrl,
        phone: schoolProfile.phone,
        email: schoolProfile.contactEmail,
        address: schoolProfile.address,
        website: schoolProfile.website,
      }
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
  const linkedRecordId = (await searchParams)?.record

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
      emergencySheets={emergencySheets}
      emergencySchool={emergencySchool}
      schoolName={schoolName}
      schoolModel={schoolModel}
      linkedRecordId={linkedRecordId}
    />
  )
}
