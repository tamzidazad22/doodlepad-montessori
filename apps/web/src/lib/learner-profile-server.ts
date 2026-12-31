import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { getSchoolTimeZone } from '@/lib/school-time-zone'
import { ageFromBirthDate, attendanceSummary, type RecordRow } from '@/lib/learner-profile'
import { todayIn } from '@/lib/time-zone'
import type { SchoolClass } from '@/lib/classes'

export type LearnerProfile = {
  id: string
  schoolId: string
  name: string
  firstName: string
  gradeLevel: string | null
  age: number | null
  timeZone: string
  classes: Array<{ id: string; name: string }>
  family: {
    name: string
    email: string
    phone: string | null
    secondaryName?: string | null
    secondaryPhone?: string | null
  } | null
  /** Daily attendance (the attendance register), across every recorded day. */
  attendance: ReturnType<typeof attendanceSummary>
}

const ATTENDANCE_STATUSES = new Set(['present', 'absent', 'late', 'excused'])

/**
 * What an operator or teacher sees about one learner. Teachers are limited to learners in a class
 * they teach. The family section reads only guardian contact fields.
 */
export async function loadLearnerProfile(user: User | null, studentId: string): Promise<LearnerProfile | null> {
  if (!user) return null

  const role = getUserRole(user)
  const admin = createAdminClient()
  let schoolId: string
  let classes: SchoolClass[]

  if (isOperatorRole(role)) {
    const operatorSchoolId = await getPrimarySchoolIdForUser(user, role)
    if (!operatorSchoolId) return null
    schoolId = operatorSchoolId

    const { data } = await admin
      .from('school_classes')
      .select('id,name,grouping,grade_notes,archived,student_ids,guide_ids,version,updated_at')
      .eq('school_id', schoolId)
      .eq('archived', false)
      .contains('student_ids', [studentId])
      .order('name')
    classes = (data || []) as SchoolClass[]
  } else if (role === 'teacher_guide') {
    const workspace = await getTeacherWorkspace(user)
    if (!workspace.schoolId || !workspace.studentIds.includes(studentId)) return null
    schoolId = workspace.schoolId
    classes = workspace.classes.filter((c) => c.student_ids.includes(studentId))
  } else {
    return null
  }

  const { data: student } = await admin
    .from('students')
    .select('id,first_name,last_name,grade_level,date_of_birth,family_id,parent_name,parent_email,parent_phone')
    .eq('id', studentId)
    .eq('school_id', schoolId)
    .eq('status', 'active')
    .maybeSingle()
  if (!student) return null

  const [timeZone, familyRes, attendanceRes] = await Promise.all([
    getSchoolTimeZone(admin, schoolId),
    student.family_id
      ? admin
          .from('families')
          .select('name,email,phone,secondary_parent_name,secondary_parent_phone')
          .eq('id', student.family_id)
          .eq('school_id', schoolId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    admin.from('attendance').select('status').eq('school_id', schoolId).eq('student_id', studentId).limit(2000),
  ])
  const attendanceRows: RecordRow[] = (attendanceRes.data ?? [])
    .map((r) => String((r as { status?: string | null }).status ?? ''))
    .filter((status) => ATTENDANCE_STATUSES.has(status))
    .map((status) => ({ attendance: status as RecordRow['attendance'] }))

  const phone = familyRes.data?.phone
    ? String(familyRes.data.phone)
    : student.parent_phone
      ? String(student.parent_phone)
      : null
  const secondaryName = familyRes.data?.secondary_parent_name ? String(familyRes.data.secondary_parent_name) : null
  const secondaryPhone = familyRes.data?.secondary_parent_phone ? String(familyRes.data.secondary_parent_phone) : null
  const family = familyRes.data || student.parent_email || phone
    ? {
        name: String(familyRes.data?.name || student.parent_name || 'Parent or guardian'),
        email: String(familyRes.data?.email ?? student.parent_email ?? ''),
        phone,
        secondaryName,
        secondaryPhone,
      }
    : null

  return {
    id: student.id as string,
    schoolId,
    name: `${student.first_name} ${student.last_name}`.trim(),
    firstName: String(student.first_name),
    gradeLevel: (student.grade_level as string | null) ?? null,
    age: ageFromBirthDate(student.date_of_birth as string | null, todayIn(timeZone)),
    timeZone,
    classes: classes.map((c) => ({ id: c.id, name: c.name })),
    family,
    attendance: attendanceSummary(attendanceRows),
  }
}
