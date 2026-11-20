import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser, getSchoolIdsForUser } from '@/lib/school-context'
import FormsClient from './FormsClient'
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

  return <FormsClient viewerRole={role} initialForms={forms} eoiToken={eoiToken} learners={learners} />
}
