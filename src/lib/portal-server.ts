import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'
import { getStudentProfile } from '@/lib/student-portal'
import type { SchoolClass } from '@/lib/classes'
import { teacherLearnerIds, studentClassView } from '@/lib/portal-model'
export async function getTeacherWorkspace(user: User | null) {
  if (!user || getUserRole(user) !== 'teacher_guide') throw new Error('Teacher account required.')
  const schoolId = await getSchoolIdForTeachingUser(user, 'teacher_guide')
  if (!schoolId) return { schoolId: null, classes: [] as SchoolClass[], studentIds: [] as string[] }
  const db = createAdminClient()
  const { data: staff, error: staffError } = await db
    .from('staff_members')
    .select('id')
    .eq('school_id', schoolId)
    .eq('user_id', user.id)
    .neq('status', 'inactive')
    .eq('role', 'teacher_guide')
    .maybeSingle()
  if (staffError) throw new Error('We could not load your staff record. Try again.')
  if (!staff) return { schoolId, classes: [] as SchoolClass[], studentIds: [] as string[] }
  const { data, error } = await db
    .from('school_classes')
    .select(
      'id,name,grouping,grade_notes,archived,student_ids,guide_ids,assignments,version,updated_at',
    )
    .eq('school_id', schoolId)
    .eq('archived', false)
    .contains('guide_ids', [staff.id])
    .order('name')
  if (error) throw new Error('We could not load your classes. Try again.')
  const classes = (data || []) as SchoolClass[]
  return { schoolId, classes, studentIds: teacherLearnerIds(classes) }
}
export async function getTeachingLearnerIds(user: User | null): Promise<string[] | null> {
  if (!user) return []
  if (getUserRole(user) === 'operator') return null
  if (getUserRole(user) !== 'teacher_guide') return []
  return (await getTeacherWorkspace(user)).studentIds
}
export async function getStudentClassWorkspace(user: User | null) {
  if (!user || getUserRole(user) !== 'student') throw new Error('Student account required.')
  const student = await getStudentProfile(user.id)
  if (!student) return { student: null, classes: [] }
  const { data, error } = await createAdminClient()
    .from('school_classes')
    .select('id,name,archived,student_ids,assignments')
    .eq('school_id', student.school_id)
    .eq('archived', false)
    .contains('student_ids', [student.id])
    .order('name')
  if (error) throw new Error('We could not load your subjects. Try again.')
  return {
    student,
    classes: ((data || []) as SchoolClass[]).flatMap((c) => {
      const view = studentClassView(c, student.id)
      return view ? [view] : []
    }),
  }
}
