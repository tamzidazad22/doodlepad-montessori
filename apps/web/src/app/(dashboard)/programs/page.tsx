import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { normalizeModuleVisibility } from '@/lib/modules'
import { getProgramsForSchool, isMultiProgramEnabled } from '@/lib/programs-server'
import type { SchoolClass, ClassPerson, Program } from '@/lib/classes'
import ProgramsClient from './ProgramsClient'

export const metadata = {
  title: 'Campus Programs | Doodlepad',
}

export default async function ProgramsPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const role = getUserRole(user)
  const isOperator = isOperatorRole(role)
  if (!isOperator && role !== 'teacher_guide') {
    redirect('/dashboard')
  }

  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) {
    redirect('/dashboard')
  }

  const admin = createAdminClient()

  // Load school details and check multi_program capability
  const { data: school, error: schoolError } = await admin
    .from('schools')
    .select('id, name, module_visibility, multi_program')
    .eq('id', schoolId)
    .maybeSingle()

  if (schoolError || !school) {
    redirect('/dashboard')
  }

  const visibility = normalizeModuleVisibility(school.module_visibility)
  const isEnabled = Boolean(
    school.multi_program ||
    visibility['multi_program.programs_catalog'] ||
    visibility['multi_program.cohort_scoping'] ||
    isMultiProgramEnabled(school.module_visibility)
  )

  if (!isEnabled) {
    redirect('/dashboard')
  }

  // Fetch programs, classes with program_id, and active teachers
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

  const initialClasses = (classesRes.data || []) as unknown as SchoolClass[]
  const teachers: ClassPerson[] = (teachersRes.data || []).map((t) => ({
    id: t.id,
    name: t.name || t.email,
    email: t.email,
    status: t.status,
  }))

  return (
    <ProgramsClient
      schoolName={school.name}
      programs={programs}
      initialClasses={initialClasses}
      teachers={teachers}
      isOperator={isOperator}
      schoolId={schoolId}
    />
  )
}
