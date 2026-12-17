import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { normalizeModuleVisibility } from '@/lib/modules'
import { getProgramsForSchool } from '@/lib/programs-server'
import { getTeacherWorkspace } from '@/lib/portal-server'
import type { SchoolClass } from '@/lib/classes'
import ProgramsContentClient from './ProgramsContentClient'

export const metadata = {
  title: 'Learning Blocks & Cohort Schedules | Doodlepad',
}

export default async function ProgramsContentPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()

  if (!user) redirect('/login')

  const role = getUserRole(user)
  const isOperator = isOperatorRole(role)
  const isTeacher = role === 'teacher_guide'
  if (!isOperator && !isTeacher) redirect('/dashboard')

  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) redirect('/dashboard')

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id, name, module_visibility, multi_program')
    .eq('id', schoolId)
    .maybeSingle()

  if (!school) redirect('/dashboard')

  const visibility = normalizeModuleVisibility(school.module_visibility)
  const canManageContent = Boolean(
    visibility['multi_program.cohort_scoping'] ||
    visibility['multi_program.programs_catalog'] ||
    school.multi_program
  )

  let teacherHasClasses = false
  if (isTeacher) {
    const workspace = await getTeacherWorkspace(user).catch(() => null)
    teacherHasClasses = Boolean(workspace && workspace.classes.length > 0)
  }

  if (!canManageContent && !(isTeacher && teacherHasClasses)) {
    redirect(isTeacher ? '/teacher-home' : '/programs')
  }

  const [programs, classesRes, teachersRes] = await Promise.all([
    getProgramsForSchool(schoolId),
    admin
      .from('school_classes')
      .select('id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, custom_subjects, materials, program_id, version, updated_at')
      .eq('school_id', schoolId)
      .eq('archived', false)
      .order('name'),
    admin
      .from('staff_members')
      .select('id, name, email, status')
      .eq('school_id', schoolId)
      .eq('status', 'active')
      .order('name'),
  ])

  return (
    <ProgramsContentClient
      schoolId={schoolId}
      schoolName={school.name}
      programs={programs}
      initialClasses={(classesRes.data || []) as unknown as SchoolClass[]}
      teachers={(teachersRes.data || []).map((t: { id: string; name: string | null; email: string; status: string }) => ({
        id: t.id,
        name: t.name || t.email,
        email: t.email,
        status: t.status,
      }))}
    />
  )
}
