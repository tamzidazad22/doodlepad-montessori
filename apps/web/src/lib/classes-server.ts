import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { isSuperAdmin } from '@/lib/admin-access'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { isMissingColumn } from '@/lib/admission-access'
import type { ModuleVisibility } from '@/lib/modules'

export function isMultiProgramEnabled(school?: {
  multi_program?: boolean | null
  module_visibility?: Partial<ModuleVisibility> | null
} | null): boolean {
  return Boolean(
    school?.multi_program ||
    school?.module_visibility?.['multi_program.cohort_scoping'] ||
    school?.module_visibility?.['multi_program.programs_catalog']
  )
}

export const CLASS_SELECT_COLUMNS =
  'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, custom_subjects, materials, program_id, version, updated_at'
export const CLASS_FALLBACK_COLUMNS =
  'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, version, updated_at'

export async function fetchSchoolClasses(schoolId: string) {
  const admin = createAdminClient()
  let res: any = await admin
    .from('school_classes')
    .select(CLASS_SELECT_COLUMNS)
    .eq('school_id', schoolId)
    .order('name')
  if (isMissingColumn(res.error)) {
    res = await admin
      .from('school_classes')
      .select(
        'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, custom_subjects, materials, version, updated_at',
      )
      .eq('school_id', schoolId)
      .order('name')
    if (isMissingColumn(res.error)) {
      res = await admin
        .from('school_classes')
        .select(CLASS_FALLBACK_COLUMNS)
        .eq('school_id', schoolId)
        .order('name')
    }
  }
  return res
}

export async function getClassesContext() {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return { error: 'Sign in to manage classes.', status: 401 } as const
  const role = getUserRole(user)
  if (!isOperatorRole(role) && role !== 'teacher_guide')
    return { error: 'Only school operators and teacher guides can view classes.', status: 403 } as const
  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId)
    return { error: 'Set up your school in Settings before adding classes.', status: 403 } as const
  const admin = createAdminClient()
  const [schoolRes, staffRes] = await Promise.all([
    admin.from('schools').select('setup_class_count').eq('id', schoolId).maybeSingle(),
    admin.from('staff_members').select('id').eq('school_id', schoolId).eq('email', user.email!).maybeSingle(),
  ])
  if (schoolRes.error)
    return { error: 'We could not load your school. Try again.', status: 503 } as const
  const currentStaffId = staffRes.data?.id ?? null
  return {
    db: admin,
    admin,
    userClient: db,
    schoolId,
    setupClassCount: Number(schoolRes.data?.setup_class_count) || 1,
    isOperator: isOperatorRole(role),
    isSuperAdmin: isSuperAdmin(user),
    role,
    currentStaffId,
  } as const
}
