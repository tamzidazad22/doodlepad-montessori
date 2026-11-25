import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ApplicationDetails, ChildApplication, Guardian, PersonContact } from '@/lib/enrolment'
import { PHOTO_BUCKET } from '@/lib/enrolment-server'
import type { EmergencySheetSource } from '@/lib/emergency-sheet'

// A one-page emergency roster for off-site trips. It pulls the health and contact answers families
// gave at enrollment (kept on the approved application) and joins them to the current roster, so a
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

// --- State Compliance Emergency Sheet -------------------------------------------------------------
// The richer, per-learner packet printed on a full page (vs. the lightweight clipboard roster
// above). It surfaces the extra enrollment answers the compliance sheet needs: date of birth, photo,
// guardian emails/addresses, dietary needs, daily medication, pediatrician and signed-consent
// timestamp. Everything is defensive: columns missing on older rows fall back to null.

type EmergencyStudentRow = StudentRow & {
  date_of_birth: string | null
}

type EmergencyAppRow = ApplicationRow & {
  parent_email: string | null
  home_address: string | null
  created_at: string | null
  reviewed_at: string | null
}

const asPeople = (people: PersonContact[] | undefined) =>
  (people || [])
    .filter((p) => p && (p.name || p.phone))
    .map((p) => ({ name: p.name || '', relationship: p.relationship || '', phone: p.phone || '' }))

/**
 * Per-learner compliance records for the active roster, ready for `buildEmergencySheet`. Reuses the
 * same approved-application join as the field-trip roster, then signs each child's enrollment photo.
 */
export async function loadEmergencySheetRoster(
  admin: SupabaseClient,
  schoolId: string,
): Promise<EmergencySheetSource[]> {
  const { data: studentData } = await admin
    .from('students')
    .select('id,first_name,last_name,grade_level,family_id,allergies,date_of_birth')
    .eq('school_id', schoolId)
    .eq('status', 'active')
    .order('last_name')
  const students = (studentData || []) as EmergencyStudentRow[]
  if (!students.length) return []

  const { data: appData } = await admin
    .from('enrolment_applications')
    .select(
      'family_id,parent_name,parent_email,parent_phone,home_address,second_guardian,details,children,acknowledgements,created_at,reviewed_at',
    )
    .eq('school_id', schoolId)
    .eq('status', 'approved')
  const apps = (appData || []) as EmergencyAppRow[]
  const byFamily = new Map<string, EmergencyAppRow>()
  for (const app of apps) {
    if (app.family_id) byFamily.set(app.family_id, app)
  }

  // Match each roster student to their enrollment child record so we can read per-child medical.
  const matches = students.map((s) => {
    const app = s.family_id ? byFamily.get(s.family_id) : undefined
    const childMatch = (app?.children || []).find(
      (c) =>
        fullName(c.first_name, c.last_name).toLowerCase() ===
        fullName(s.first_name, s.last_name).toLowerCase(),
    )
    return { s, app, childMatch }
  })

  // Sign the child photos in one batch; private bucket, so plain paths would not render.
  const paths = matches
    .map((m) => m.childMatch?.photo_path)
    .filter((p): p is string => Boolean(p))
  const signed = new Map<string, string>()
  if (paths.length) {
    const { data: urls } = await admin.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 3600)
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl)
  }

  return matches.map(({ s, app, childMatch }): EmergencySheetSource => {
    const primary = app?.parent_name
      ? {
          name: app.parent_name,
          relationship: app.details?.parent_relationship || 'Parent / guardian',
          phone: app.parent_phone || null,
          email: app.parent_email || null,
          address: app.home_address || null,
        }
      : null
    const secondary = app?.second_guardian?.name
      ? {
          name: app.second_guardian.name,
          relationship: app.second_guardian.relationship || 'Parent / guardian',
          phone: app.second_guardian.phone || null,
          email: app.second_guardian.email || null,
          address: app.home_address || null,
        }
      : null

    return {
      id: s.id,
      firstName: s.first_name,
      lastName: s.last_name,
      preferredName: childMatch?.preferred_name ?? null,
      birthDate: s.date_of_birth || childMatch?.date_of_birth || null,
      grade: s.grade_level,
      classroom: null,
      photoUrl: childMatch?.photo_path ? signed.get(childMatch.photo_path) ?? null : null,
      guardians: [primary, secondary].filter((g): g is NonNullable<typeof g> => g !== null),
      emergencyContacts: asPeople(app?.details?.emergency_contacts),
      pickupPeople: asPeople(app?.details?.pickup_people),
      allergies: s.allergies || childMatch?.allergies || null,
      dietaryRestrictions: childMatch?.dietary_needs ?? null,
      dailyMedications: childMatch?.daytime_medication ?? null,
      medicalConditions: childMatch?.medical_conditions ?? null,
      carriesEpipen: Boolean(childMatch?.carries_epipen),
      epipenLocation: childMatch?.epipen_location ?? null,
      pediatricianName: app?.details?.doctor_name ?? null,
      pediatricianPhone: app?.details?.doctor_phone ?? null,
      // No dedicated hospital column in enrollment yet; defensively null until one exists.
      hospitalPreference: null,
      consentSignedBy: app?.acknowledgements?.signed_name || null,
      // Consent was signed when the application was submitted; approval time is the fallback.
      consentSignedAt: app?.created_at || app?.reviewed_at || null,
      emergencyCareOk: Boolean(childMatch?.emergency_care_ok),
    }
  })
}
