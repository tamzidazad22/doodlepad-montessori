import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser, getSchoolIdsForUser } from '@/lib/school-context'
import FormsClient, { type OperatorStudentOption } from './FormsClient'
import type { SchoolForm } from '@/lib/forms'
import { loadSchoolForms, loadParentLearnerProfiles } from '@/lib/forms-server'
import type { ParentLearnerProfile } from '@/lib/forms-server'
import { getOrCreateForm } from '@/lib/enrolment-server'
import { getRequestUser } from '@/lib/auth/request-user'

export default async function FormsPage() {
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (!isOperatorRole(role) && role !== 'parent') {
    redirect(getRoleHomePath(role))
  }

  const admin = createAdminClient()
  let forms: SchoolForm[] = []
  let eoiToken: string | null = null
  let students: OperatorStudentOption[] = []

  if (user && isOperatorRole(role)) {
    const schoolId = await getPrimarySchoolIdForUser(user, role)

    if (schoolId) {
      forms = await loadSchoolForms(admin, schoolId)

      try {
        const enrolmentForm = await getOrCreateForm(admin, schoolId)
        eoiToken = enrolmentForm.token ?? null
      } catch {
        eoiToken = null
      }

      const [studentsRes, familiesRes, appsRes] = await Promise.all([
        admin
          .from('students')
          .select(
            'id, first_name, last_name, allergies, date_of_birth, grade_level, family_id, parent_name, parent_email, parent_phone, notes',
          )
          .eq('school_id', schoolId)
          .eq('status', 'active')
          .order('last_name'),
        admin
          .from('families')
          .select('id, name, email, phone, home_address, second_guardian')
          .eq('school_id', schoolId)
          .eq('status', 'active'),
        admin
          .from('enrolment_applications')
          .select(
            'family_id, parent_email, details, emergency_contacts, home_address, second_guardian',
          )
          .eq('school_id', schoolId),
      ])

      const familiesMap = new Map((familiesRes.data || []).map((f) => [f.id, f]))
      const appsByFamily = new Map(
        (appsRes.data || []).filter((a) => a.family_id).map((a) => [a.family_id, a]),
      )
      const appsByEmail = new Map(
        (appsRes.data || [])
          .filter((a) => a.parent_email)
          .map((a) => [String(a.parent_email).toLowerCase(), a]),
      )

      students = ((studentsRes.data || []) as Array<Record<string, unknown>>).map((s) => {
        const fam = typeof s.family_id === 'string' ? familiesMap.get(s.family_id) : undefined
        const app =
          (typeof s.family_id === 'string' ? appsByFamily.get(s.family_id) : undefined) ||
          (typeof s.parent_email === 'string'
            ? appsByEmail.get(s.parent_email.toLowerCase())
            : undefined)
        return {
          id: String(s.id),
          first_name: String(s.first_name || ''),
          last_name: String(s.last_name || ''),
          allergies: (s.allergies as string | null) ?? null,
          date_of_birth: (s.date_of_birth as string | null) ?? null,
          grade_level: (s.grade_level as string | null) ?? null,
          family_id: (s.family_id as string | null) ?? null,
          parent_name: (s.parent_name as string | null) ?? null,
          parent_email: (s.parent_email as string | null) ?? null,
          parent_phone: (s.parent_phone as string | null) ?? null,
          notes: (s.notes as string | null) ?? null,
          family: fam ?? null,
          application: app ?? null,
        }
      })
    }
  }

  if (user?.email && role === 'parent') {
    const schoolIds = await getSchoolIdsForUser(user, role)

    if (schoolIds.length > 0) {
      const { data } = await admin
        .from('forms')
        .select('*, form_responses(*)')
        .in('school_id', schoolIds)
        .eq('status', 'published')
        .order('created_at', { ascending: false })

      forms = ((data || []) as SchoolForm[]).map((form) => ({
        ...form,
        form_responses: (form.form_responses || []).filter((response) => (
          response.parent_email.toLowerCase() === user.email?.toLowerCase()
        )),
      }))
    }
  }

  let learners: ParentLearnerProfile[] = []
  if (user && role === 'parent') {
    learners = await loadParentLearnerProfiles(admin, user)
  }

  return (
    <FormsClient
      viewerRole={role}
      initialForms={forms}
      eoiToken={eoiToken}
      learners={learners}
      students={students}
    />
  )
}
