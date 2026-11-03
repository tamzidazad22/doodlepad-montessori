import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'

type Failure = { error: string; status: number }

/** The signed-in operator and their school, for routes only operators may call. */
export async function requireOperatorSchool(): Promise<
  { user: User; schoolId: string } | Failure
> {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) return { error: 'Sign in to continue.', status: 401 }
  if (getUserRole(user) !== 'operator') return { error: 'Only school operators can do this.', status: 403 }
  const { data: school, error } = await createAdminClient()
    .from('schools')
    .select('id')
    .eq('operator_id', user.id)
    .maybeSingle()
  if (error) return { error: 'Your school could not be loaded.', status: 503 }
  if (!school) return { error: 'Set up your school first.', status: 403 }
  return { user, schoolId: school.id as string }
}

/**
 * Who may manage a student's login: the school's operator, or a parent linked to that child.
 * Returns the student's school when allowed.
 */
export async function requireStudentManager(studentId: string): Promise<
  { user: User; schoolId: string; firstName: string } | Failure
> {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) return { error: 'Sign in to continue.', status: 401 }
  const admin = createAdminClient()
  const { data: student, error } = await admin
    .from('students')
    .select('id,school_id,first_name,status')
    .eq('id', studentId)
    .maybeSingle()
  if (error) return { error: 'The student could not be loaded.', status: 503 }
  if (!student) return { error: 'Student not found.', status: 404 }
  const role = getUserRole(user)
  if (role === 'operator') {
    const { data: school } = await admin
      .from('schools')
      .select('id')
      .eq('id', student.school_id)
      .eq('operator_id', user.id)
      .maybeSingle()
    if (school) return { user, schoolId: student.school_id as string, firstName: student.first_name }
  } else if (role === 'parent') {
    const { data: link } = await admin
      .from('student_guardians')
      .select('student_id')
      .eq('student_id', studentId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (link && student.status === 'active')
      return { user, schoolId: student.school_id as string, firstName: student.first_name }
  }
  return { error: 'You cannot manage this student.', status: 403 }
}
