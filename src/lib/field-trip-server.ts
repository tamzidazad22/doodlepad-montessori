import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ApplicationDetails, ChildApplication, Guardian, PersonContact } from '@/lib/enrolment'

// A one-page emergency roster for off-site trips. It pulls the health and contact answers families
// gave at enrolment (kept on the approved application) and joins them to the current roster, so a
// guide can print a clipboard sheet without an admin back office.
export type FieldTripContact = { name: string; relationship: string; phone: string }

export type FieldTripStudent = {
  id: string
  name: string
  grade: string
  allergies: string | null
  medicalNotes: string | null
  carriesEpipen: boolean
  epipenLocation: string | null
  emergencyContacts: FieldTripContact[]
  pickupPeople: FieldTripContact[]
  waiverSigned: boolean
  waiverSignedBy: string | null
}

type StudentRow = {
  id: string
  first_name: string | null
  last_name: string | null
  grade_level: string | null
  family_id: string | null
  allergies: string | null
}

type ApplicationRow = {
  family_id: string | null
  parent_name: string | null
  parent_phone: string | null
  second_guardian: Guardian | null
  details: ApplicationDetails | null
  children: ChildApplication[] | null
  acknowledgements: { signed_name?: string } | null
}

const fullName = (first?: string | null, last?: string | null) =>
  `${(first || '').trim()} ${(last || '').trim()}`.trim()

const cleanContacts = (people: PersonContact[] | undefined): FieldTripContact[] =>
  (people || [])
    .filter((p) => p && (p.name || p.phone))
    .map((p) => ({ name: p.name || '', relationship: p.relationship || '', phone: p.phone || '' }))

/** The active roster with each child's emergency contacts, medical notes and waiver status. */
export async function loadFieldTripRoster(
  admin: SupabaseClient,
  schoolId: string,
): Promise<FieldTripStudent[]> {
  const { data: studentData } = await admin
    .from('students')
    .select('id,first_name,last_name,grade_level,family_id,allergies')
    .eq('school_id', schoolId)
    .eq('status', 'active')
    .order('last_name')
  const students = (studentData || []) as StudentRow[]
  if (!students.length) return []

  const { data: appData } = await admin
    .from('enrolment_applications')
    .select('family_id,parent_name,parent_phone,second_guardian,details,children,acknowledgements')
    .eq('school_id', schoolId)
    .eq('status', 'approved')
  const apps = (appData || []) as ApplicationRow[]
  // Index the most-informative approved application per family.
  const byFamily = new Map<string, ApplicationRow>()
  for (const app of apps) {
    if (app.family_id) byFamily.set(app.family_id, app)
  }

  return students.map((s) => {
    const app = s.family_id ? byFamily.get(s.family_id) : undefined
    const childMatch = (app?.children || []).find(
      (c) => fullName(c.first_name, c.last_name).toLowerCase() === fullName(s.first_name, s.last_name).toLowerCase(),
    )

    // Parents lead the call list, then the family's named emergency contacts.
    const parents: FieldTripContact[] = []
    if (app?.parent_name)
      parents.push({ name: app.parent_name, relationship: 'Parent / guardian', phone: app.parent_phone || '' })
    if (app?.second_guardian?.name)
      parents.push({
        name: app.second_guardian.name,
        relationship: app.second_guardian.relationship || 'Parent / guardian',
        phone: app.second_guardian.phone || '',
      })
    const emergencyContacts = [...parents, ...cleanContacts(app?.details?.emergency_contacts)].slice(0, 5)

    const medicalParts = [childMatch?.medical_conditions, childMatch?.daytime_medication, childMatch?.dietary_needs]
      .map((x) => (x || '').trim())
      .filter(Boolean)

    return {
      id: s.id,
      name: fullName(s.first_name, s.last_name) || 'Student',
      grade: (s.grade_level || '').trim(),
      allergies: (s.allergies || childMatch?.allergies || '').trim() || null,
      medicalNotes: medicalParts.length ? medicalParts.join(' · ') : null,
      carriesEpipen: Boolean(childMatch?.carries_epipen),
      epipenLocation: (childMatch?.epipen_location || '').trim() || null,
      emergencyContacts,
      pickupPeople: cleanContacts(app?.details?.pickup_people),
      waiverSigned: Boolean(app?.acknowledgements?.signed_name),
      waiverSignedBy: app?.acknowledgements?.signed_name || null,
    }
  })
}
