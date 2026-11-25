// Pure logic for the per-learner State Compliance Emergency Sheet and the class Field Trip
// Emergency Binder. This file is dependency-free (no `server-only`, no imports) so it can be unit
// tested directly, and so the server loader and the print component share one normalized shape.

/** A parent / guardian with the full contact detail the compliance sheet prints. */
export type EmergencySheetGuardian = {
  name: string
  relationship: string
  phone: string | null
  email: string | null
  address: string | null
}

/** A person the school may call or let collect a child (no email/address on the sheet). */
export type EmergencySheetContact = {
  name: string
  relationship: string
  phone: string | null
}

/** Medical and allergy answers the sheet surfaces in its alert section. */
export type EmergencySheetMedical = {
  allergies: string | null
  dietaryRestrictions: string | null
  dailyMedications: string | null
  medicalConditions: string | null
  carriesEpipen: boolean
  epipenLocation: string | null
  pediatricianName: string | null
  pediatricianPhone: string | null
  hospitalPreference: string | null
}

/** The emergency medical care authorization the family signed at enrollment. */
export type EmergencySheetConsent = {
  /** Whether staff may arrange emergency medical care if the family cannot be reached. */
  emergencyCareAuthorized: boolean
  signedBy: string | null
  /** ISO timestamp of when the consent/waiver was signed, or null. */
  signedAt: string | null
}

/** The fully normalized packet the print component renders for one learner. */
export type EmergencySheetData = {
  id: string
  fullName: string
  preferredName: string | null
  birthDate: string | null
  /** Whole years at `schoolToday`, or null when the birth date is missing/invalid. */
  age: number | null
  grade: string | null
  classroom: string | null
  photoUrl: string | null
  primaryGuardian: EmergencySheetGuardian | null
  secondaryGuardian: EmergencySheetGuardian | null
  /** Primary + secondary in order, blanks removed — convenient for mapping. */
  guardians: EmergencySheetGuardian[]
  emergencyContacts: EmergencySheetContact[]
  pickupPeople: EmergencySheetContact[]
  medical: EmergencySheetMedical
  consent: EmergencySheetConsent
}

/** The raw, loosely-typed per-learner record the server loader assembles from enrollment data. */
export type EmergencySheetSource = {
  id: string
  firstName?: string | null
  lastName?: string | null
  preferredName?: string | null
  birthDate?: string | null
  grade?: string | null
  classroom?: string | null
  photoUrl?: string | null
  guardians?: Array<Partial<EmergencySheetGuardian>> | null
  emergencyContacts?: Array<Partial<EmergencySheetContact>> | null
  pickupPeople?: Array<Partial<EmergencySheetContact>> | null
  allergies?: string | null
  dietaryRestrictions?: string | null
  dailyMedications?: string | null
  medicalConditions?: string | null
  carriesEpipen?: boolean | null
  epipenLocation?: string | null
  pediatricianName?: string | null
  pediatricianPhone?: string | null
  hospitalPreference?: string | null
  consentSignedBy?: string | null
  consentSignedAt?: string | null
  emergencyCareOk?: boolean | null
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Trimmed string, or null when empty/absent. */
function clean(value: string | null | undefined): string | null {
  const text = (value ?? '').toString().trim()
  return text || null
}

/**
 * Whole years between a yyyy-mm-dd birth date and `schoolToday`, or null when there is no valid
 * date. Mirrors `ageFromBirthDate` in learner-profile.ts so the sheet and the profile agree.
 */
export function emergencySheetAge(
  birthDate: string | null | undefined,
  schoolToday: string,
): number | null {
  if (!birthDate || !DATE.test(birthDate) || !DATE.test(schoolToday)) return null
  const [by, bm, bd] = birthDate.split('-').map(Number)
  const [ty, tm, td] = schoolToday.split('-').map(Number)
  if (by > ty) return null
  let age = ty - by
  if (tm < bm || (tm === bm && td < bd)) age -= 1
  return age >= 0 && age < 120 ? age : null
}

function fullName(first: string | null | undefined, last: string | null | undefined): string {
  return `${(first || '').trim()} ${(last || '').trim()}`.trim()
}

function normalizeGuardian(
  raw: Partial<EmergencySheetGuardian> | null | undefined,
): EmergencySheetGuardian | null {
  if (!raw) return null
  const name = clean(raw.name)
  const phone = clean(raw.phone)
  const email = clean(raw.email)
  const address = clean(raw.address)
  // A guardian with no identifying detail at all is dropped.
  if (!name && !phone && !email) return null
  return {
    name: name ?? '',
    relationship: clean(raw.relationship) ?? 'Parent / guardian',
    phone,
    email,
    address,
  }
}

/** Drops blank rows, trims fields, and de-duplicates by name+phone. */
function normalizeContacts(
  rows: Array<Partial<EmergencySheetContact>> | null | undefined,
): EmergencySheetContact[] {
  const seen = new Set<string>()
  const out: EmergencySheetContact[] = []
  for (const row of rows ?? []) {
    const name = clean(row?.name)
    const phone = clean(row?.phone)
    if (!name && !phone) continue
    const key = `${(name ?? '').toLowerCase()}|${(phone ?? '').toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ name: name ?? '', relationship: clean(row?.relationship) ?? '', phone })
  }
  return out
}

/**
 * Normalizes one raw enrollment record into the packet the compliance sheet renders. Pure: computes
 * age from `schoolToday`, trims and de-duplicates contacts, and fills every field defensively.
 */
export function buildEmergencySheet(
  source: EmergencySheetSource,
  schoolToday: string,
): EmergencySheetData {
  const primaryGuardian = normalizeGuardian(source.guardians?.[0])
  const secondaryGuardian = normalizeGuardian(source.guardians?.[1])
  const birthDate = clean(source.birthDate)

  return {
    id: source.id,
    fullName: fullName(source.firstName, source.lastName) || 'Learner',
    preferredName: clean(source.preferredName),
    birthDate,
    age: emergencySheetAge(birthDate, schoolToday),
    grade: clean(source.grade),
    classroom: clean(source.classroom),
    photoUrl: clean(source.photoUrl),
    primaryGuardian,
    secondaryGuardian,
    guardians: [primaryGuardian, secondaryGuardian].filter(
      (g): g is EmergencySheetGuardian => g !== null,
    ),
    emergencyContacts: normalizeContacts(source.emergencyContacts),
    pickupPeople: normalizeContacts(source.pickupPeople),
    medical: {
      allergies: clean(source.allergies),
      dietaryRestrictions: clean(source.dietaryRestrictions),
      dailyMedications: clean(source.dailyMedications),
      medicalConditions: clean(source.medicalConditions),
      carriesEpipen: Boolean(source.carriesEpipen),
      epipenLocation: clean(source.epipenLocation),
      pediatricianName: clean(source.pediatricianName),
      pediatricianPhone: clean(source.pediatricianPhone),
      hospitalPreference: clean(source.hospitalPreference),
    },
    consent: {
      emergencyCareAuthorized: Boolean(source.emergencyCareOk),
      signedBy: clean(source.consentSignedBy),
      signedAt: clean(source.consentSignedAt),
    },
  }
}

/** Convenience: build a whole class binder from raw records, keeping input order. */
export function buildEmergencyBinder(
  sources: EmergencySheetSource[],
  schoolToday: string,
): EmergencySheetData[] {
  return sources.map((s) => buildEmergencySheet(s, schoolToday))
}

/**
 * True when the learner has any medical alert worth flagging on the sheet: an allergy, a daily
 * medication, a dietary restriction, a logged medical condition, or a carried EpiPen.
 */
export function hasMedicalAlert(data: EmergencySheetData): boolean {
  const m = data.medical
  return Boolean(
    m.allergies ||
      m.dailyMedications ||
      m.dietaryRestrictions ||
      m.medicalConditions ||
      m.carriesEpipen,
  )
}

/** A human date like "November 18, 2026" from an ISO timestamp, or null when it cannot parse. */
export function formatConsentTimestamp(signedAt: string | null | undefined): string | null {
  const text = clean(signedAt)
  if (!text) return null
  const date = new Date(text)
  if (Number.isNaN(date.getTime())) return text
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}
