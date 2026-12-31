import { createAdminClient } from '@/lib/supabase/admin'
import StudentsClient from './StudentsClient'
import { loadGradeOptions } from '@/lib/grades-server'
import { loadFieldTripRoster, loadEmergencySheetRoster, type FieldTripStudent } from '@/lib/field-trip-server'
import { buildEmergencyBinder, type EmergencySheetData } from '@/lib/emergency-sheet'
import { getSchoolProfile } from '@/lib/school-profile'
import type { EmergencySheetSchool } from '@/components/students/EmergencySheet'
import type { GradeChoice } from '@/lib/grades'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getSchoolTimeZone } from '@/lib/school-time-zone'
import { todayIn } from '@/lib/time-zone'
import { DEFAULT_TIME_ZONE } from '@/lib/school-settings'
import { detectArchetype, normalizeModuleVisibility, type SchoolArchetype } from '@/lib/modules'
import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'

export default async function StudentsPage({
  searchParams,
}: {
  searchParams?: Promise<{ record?: string }> | { record?: string }
} = {}) {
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
  let activeSchoolId: string | undefined = undefined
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
    const admin = createAdminClient()
    const context = await getPrimarySchoolContextForUser(user, role)
    let school: { id: string; currency?: string | null; name?: string | null; module_visibility?: unknown } | null = null
    if (context.schoolId) {
      const { data: s } = await admin.from('schools').select('id,currency,name,module_visibility').eq('id', context.schoolId).maybeSingle()
      school = s
    }
    if (!school) {
      const { data: s } = await admin.from('schools').select('id,currency,name,module_visibility').eq('operator_id', user.id).maybeSingle()
      school = s
    }
    if (school) {
      activeSchoolId = school.id
      schoolModel = detectArchetype(normalizeModuleVisibility(school.module_visibility))
      grades = await loadGradeOptions(admin, school.id)
      currency = String(school.currency || 'USD').toUpperCase()
      schoolName = String(school.name || '')
      today = todayIn(await getSchoolTimeZone(admin, school.id))
      emergencyRoster = await loadFieldTripRoster(admin, school.id)
      const [emergencySources, schoolProfile] = await Promise.all([
        loadEmergencySheetRoster(admin, school.id),
        getSchoolProfile(admin, school.id),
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
      const [studentData, classData, attData, familyData, accountData] = await Promise.all([
        admin.from('students').select('*').eq('school_id', school.id).order('last_name'),
        admin
          .from('school_classes')
          .select('id,name,student_ids')
          .eq('school_id', school.id)
          .eq('archived', false)
          .order('name'),
        admin
          .from('attendance')
          .select('student_id, status')
          .eq('school_id', school.id)
          .eq('date', today),
        admin
          .from('families')
          .select('id,name')
          .eq('school_id', school.id)
          .eq('status', 'active')
          .order('name'),
        admin
          .from('student_accounts')
          .select('student_id, username, pin')
          .eq('school_id', school.id),
      ])
      families = (familyData.data || []) as typeof families
      const accountsByStudent = new Map(
        (accountData.data || []).map((a: any) => [a.student_id, a]),
      )
      students = ((studentData.data || []) as any[]).map((s) => {
        const acc = accountsByStudent.get(s.id)
        return {
          ...s,
          username: acc?.username ?? s.username ?? null,
          pin: acc?.pin ?? s.pin ?? null,
        }
      })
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
      schoolId={activeSchoolId}
      schoolModel={schoolModel}
      linkedRecordId={linkedRecordId}
    />
  )
}
