import 'server-only'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { SchoolForm } from '@/lib/forms'
import { attachResponders } from '@/lib/forms'
import { buildCentralRecord, type CentralStudentRecord } from '@/lib/central-student-record'

export type ParentLearnerProfile = {
  id: string
  name: string
  grade: string | null
  record: CentralStudentRecord
}

/** A school's forms with every response, who gave it, and which families have not answered yet. */
export async function loadSchoolForms(admin: SupabaseClient, schoolId: string) {
  const [formsRes, familiesRes] = await Promise.all([
    admin
      .from('forms')
      .select('*, form_responses(*)')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false }),
    admin.from('families').select('name,email').eq('school_id', schoolId).eq('status', 'active'),
  ])
  if (formsRes.error) return [] as SchoolForm[]
  return attachResponders((formsRes.data || []) as SchoolForm[], familiesRes.data || [])
}

/**
 * Loads learner profiles for a parent so the /forms page can pre-fill form fields
 * from the child's enrollment application data.
 */
export async function loadParentLearnerProfiles(
  admin: SupabaseClient,
  user: User,
): Promise<ParentLearnerProfile[]> {
  const today = new Date().toISOString().slice(0, 10)

  // Find families for this parent
  const { data: families } = await admin
    .from('families')
    .select('id, school_id')
    .or(`user_id.eq.${user.id},email.ilike.${user.email ?? ''}`)
    .eq('status', 'active')

  if (!families || families.length === 0) return []

  const familyIds = (families as Array<{ id: string; school_id: string }>).map((f) => f.id)
  const schoolIds = [...new Set((families as Array<{ id: string; school_id: string }>).map((f) => f.school_id))]

  // Find enrollment applications for this parent / these families
  const orParts = [
    familyIds.length > 0 ? `family_id.in.(${familyIds.join(',')})` : '',
    user.email ? `parent_email.ilike.${user.email}` : '',
  ].filter(Boolean)

  const { data: applications } = await admin
    .from('enrolment_applications')
    .select('*')
    .or(orParts.join(','))
    .in('school_id', schoolIds)

  if (!applications || applications.length === 0) return []

  const learners: ParentLearnerProfile[] = []

  for (const app of applications as Array<Record<string, unknown>>) {
    const childName =
      [app.child_first_name, app.child_last_name].filter(Boolean).join(' ') || 'Child'

    const guardianEntry =
      app.parent_name
        ? {
            name: app.parent_name as string,
            relationship: 'Parent / Guardian',
            phone: (app.parent_phone as string | null) ?? null,
            email: (app.parent_email as string | null) ?? null,
            address: (app.parent_address as string | null) ?? null,
          }
        : null

    const source = {
      id: app.id as string,
      firstName: (app.child_first_name as string | null) ?? null,
      lastName: (app.child_last_name as string | null) ?? null,
      preferredName: (app.child_preferred_name as string | null) ?? null,
      birthDate: (app.child_dob as string | null) ?? null,
      grade: (app.child_grade as string | null) ?? null,
      guardians: guardianEntry ? [guardianEntry] : [],
      emergencyContacts: Array.isArray(app.emergency_contacts) ? app.emergency_contacts : [],
      pickupPeople: Array.isArray(app.pickup_people) ? app.pickup_people : [],
      allergies: (app.allergies as string | null) ?? null,
      dietaryRestrictions: (app.dietary_restrictions as string | null) ?? null,
      dailyMedications: (app.daily_medications as string | null) ?? null,
      medicalConditions: (app.medical_conditions as string | null) ?? null,
      carriesEpipen: (app.carries_epipen as boolean | null) ?? false,
      epipenLocation: (app.epipen_location as string | null) ?? null,
      pediatricianName: (app.pediatrician_name as string | null) ?? null,
      pediatricianPhone: (app.pediatrician_phone as string | null) ?? null,
      hospitalPreference: (app.hospital_preference as string | null) ?? null,
      consentSignedBy: (app.parent_name as string | null) ?? null,
      consentSignedAt: (app.submitted_at as string | null) ?? null,
      emergencyCareOk: (app.emergency_care_ok as boolean | null) ?? false,
    }

    const extraFields: Record<string, string> = {}
    if (app.subsidy_reference) extraFields.subsidy_reference = app.subsidy_reference as string
    if (app.case_number) extraFields.case_number = app.case_number as string

    const record = buildCentralRecord(source, today, (app.school_id as string | null) ?? null, extraFields)

    learners.push({ id: app.id as string, name: childName, grade: (app.child_grade as string | null) ?? null, record })
  }

  return learners
}
