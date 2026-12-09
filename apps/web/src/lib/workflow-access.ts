import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getStudentProfile } from '@/lib/student-portal'
import { getParentChildIds, getParentFamilyIds } from '@/lib/families-server'
import type { SchoolClass } from '@/lib/classes'
export async function workflowAccess() {
  const auth = await createClient()
  const {
    data: { user },
  } = await auth.auth.getUser()
  if (!user) return { error: 'Sign in to continue.', status: 401 } as const
  if (!user.email_confirmed_at)
    return { error: 'Verify your email to access learning records.', status: 403 } as const
  const role = getUserRole(user),
    db = createAdminClient()
  if (isOperatorRole(role)) {
    // Owner (schools.operator_id) or an active school_operators member; admins act as operators.
    const schoolId = await getPrimarySchoolIdForUser(user, role)
    if (!schoolId) return { error: 'Set up your school first.', status: 403 } as const
    const { data, error: classError } = await db
      .from('school_classes')
      .select('*')
      .eq('school_id', schoolId)
      .order('name')
    if (classError) throw new Error('Classes could not be loaded.')
    return {
      db,
      user,
      // Downstream gates compare against 'operator', so every operator-class role reports it.
      role: 'operator' as const,
      schoolIds: [schoolId],
      classes: (data || []) as SchoolClass[],
      studentIds: [] as string[],
      student: null,
    }
  }
  if (role === 'teacher_guide') {
    const w = await getTeacherWorkspace(user)
    if (!w.schoolId)
      return { error: 'Ask your school to link your teacher account.', status: 403 } as const
    return {
      db,
      user,
      role,
      schoolIds: [w.schoolId as string],
      classes: w.classes,
      studentIds: w.studentIds,
      student: null,
    }
  }
  if (role === 'student') {
    const student = await getStudentProfile(user.id)
    if (!student)
      return { error: 'Ask your school to link your student login.', status: 403 } as const
    return {
      db,
      user,
      role,
      schoolIds: [student.school_id],
      classes: [] as SchoolClass[],
      studentIds: [student.id],
      student,
    }
  }
  const familyIds = await getParentFamilyIds(db, user.id)
  const { data: children, error } = familyIds.length
    ? await db
        .from('students')
        .select('id,school_id,first_name,last_name')
        .in('family_id', familyIds)
        .eq('status', 'active')
    : { data: [], error: null }
  if (error) throw new Error('Family learners could not be loaded.')
  // A child still waiting on the admission fee is not a learner yet.
  const admitted = new Set(await getParentChildIds(db, user.id))
  const learners = (children || []).filter((s) => admitted.has(s.id as string))
  return {
    db,
    user,
    role,
    schoolIds: [...new Set(learners.map((s) => s.school_id as string))],
    classes: [] as SchoolClass[],
    studentIds: learners.map((s) => s.id as string),
    student: null,
    children: learners,
  }
}
export type WorkflowAccess = Exclude<Awaited<ReturnType<typeof workflowAccess>>, { error: unknown }>
export async function checkResourceFiles(
  access: WorkflowAccess,
  items: { file_id?: string }[],
  sessionId?: string,
) {
  const files = items.flatMap((r) => (r.file_id ? [r.file_id] : []))
  if (!files.length) return
  const { data, error } = await access.db
    .from('learning_files')
    .select('id,uploaded_by,session_id')
    .in('school_id', access.schoolIds)
    .in('id', files)
  if (
    error ||
    new Set((data || []).map((f) => f.id)).size !== new Set(files).size ||
    (access.role !== 'student' && (data || []).some((f) => f.session_id)) ||
    (access.role === 'student' &&
      (data || []).some((f) => f.uploaded_by !== access.user.id || f.session_id !== sessionId))
  )
    throw new Error('Choose files uploaded for this school and session.')
}
