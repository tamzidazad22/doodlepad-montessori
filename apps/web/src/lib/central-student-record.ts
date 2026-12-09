// Pure logic for the Central Student Record — a single normalized profile that aggregates
// all repeating fields (name, DOB, allergies, guardians, emergency contacts, consent) for one
// learner. Dependency-free so it can be unit tested without a server environment.
//
// The record is built from an EmergencySheetSource (the same raw shape the emergency sheet
// server loader assembles) plus any keyed form-response values the caller wants to merge in.

import type { EmergencySheetData, EmergencySheetSource } from '@/lib/emergency-sheet'
import { buildEmergencySheet } from '@/lib/emergency-sheet'

/**
 * The single source of truth for one learner's profile data.
 * All repeating school forms should derive their pre-filled values from this record.
 */
export type CentralStudentRecord = EmergencySheetData & {
  /** Explicit legal name — identical to fullName but semantically unambiguous on legal forms. */
  legalName: string
  /** School scoping ID; null in test/offline contexts. */
  schoolId: string | null
  /**
   * Arbitrary key-value pairs merged in from form responses: e.g. immunization status,
   * developmental notes, or any school-specific field not in the core profile.
   */
  formFields: Record<string, string>
}

/**
 * Builds a Central Student Record from a raw enrollment source, today's date (YYYY-MM-DD),
 * an optional school ID, and optional key-value pairs from prior form responses.
 *
 * The underlying emergency-sheet normalizer handles trimming, deduplication, and age
 * computation; we layer on the extra fields the central record adds.
 */
export function buildCentralRecord(
  source: EmergencySheetSource,
  schoolToday: string,
  schoolId: string | null = null,
  formFields: Record<string, string> = {},
): CentralStudentRecord {
  const base = buildEmergencySheet(source, schoolToday)
  return {
    ...base,
    legalName: base.fullName,
    schoolId,
    formFields,
  }
}

/**
 * Maps a FormFieldDefinition label to the matching value in a CentralStudentRecord.
 * Returns null when the field is not recognized or the record has no value for it.
 *
 * The matching is case-insensitive keyword-based: "Date of Birth", "dob", and
 * "Child's Date of Birth" all resolve to the student's birthDate.
 */
export function resolveFieldFromRecord(
  fieldLabel: string,
  record: CentralStudentRecord,
): string | null {
  const lower = fieldLabel.toLowerCase()

  // ── Name fields ───────────────────────────────────────────────────────────
  if (/legal name|full name|child.?s name|student name/.test(lower)) return record.legalName || null
  if (/preferred name|goes by|nickname/.test(lower)) return record.preferredName
  if (/first name/.test(lower)) {
    const parts = record.legalName.split(' ')
    return parts[0] || null
  }
  if (/last name|surname/.test(lower)) {
    const parts = record.legalName.split(' ')
    return parts.length > 1 ? parts.slice(1).join(' ') : null
  }

  // ── Demographic fields ─────────────────────────────────────────────────────
  if (/date of birth|dob|birthday/.test(lower)) return record.birthDate
  if (/grade/.test(lower)) return record.grade

  // ── Medical / health ──────────────────────────────────────────────────────
  if (/allerg/.test(lower)) return record.medical.allergies
  if (/dietary|diet/.test(lower)) return record.medical.dietaryRestrictions
  if (/epipen|rescue med/.test(lower)) {
    if (!record.medical.carriesEpipen) return 'No'
    return record.medical.epipenLocation ? `Yes — ${record.medical.epipenLocation}` : 'Yes'
  }
  if (/medication|daily med/.test(lower)) return record.medical.dailyMedications
  if (/medical condition|mobility.*consideration|considerations for outing/.test(lower))
    return record.medical.medicalConditions
  // Combined pediatrician name & phone must be matched before the generic pediatrician check
  if (/pediatrician.*phone|doctor.*phone|pediatrician name & phone/.test(lower)) {
    return [record.medical.pediatricianName, record.medical.pediatricianPhone]
      .filter(Boolean)
      .join(' — ') || null
  }
  if (/pediatrician|doctor/.test(lower)) return record.medical.pediatricianName || null
  if (/hospital/.test(lower)) return record.medical.hospitalPreference

  // ── Emergency contacts ─────────────────────────────────────────────────────
  const contacts = record.emergencyContacts

  const formatContact = (c: { name: string; relationship: string; phone: string | null }) =>
    `${c.name} (${c.relationship})${c.phone ? ` — ${c.phone}` : ''}`

  // Contact 2 (explicit index)
  if (/emergency.*contact.*2|contact.*2/.test(lower)) {
    const c = contacts[1]
    return c ? formatContact(c) : null
  }
  // Contact 1 or trip-reachable contact (includes phone in answer)
  if (/emergency.*contact.*1|contact.*1|emergency.*contact.*phone.*trip|emergency.*reachable/.test(lower)) {
    const c = contacts[0]
    return c ? formatContact(c) : null
  }
  // Generic emergency contact name
  if (/emergency.*contact/.test(lower)) return contacts[0]?.name ?? null
  // Generic emergency phone
  if (/emergency.*phone/.test(lower)) return contacts[0]?.phone ?? null

  // ── Guardian fields ────────────────────────────────────────────────────────
  if (/primary.*guardian|parent.*name|guardian.*name/.test(lower))
    return record.primaryGuardian?.name ?? null
  if (/primary.*phone|guardian.*phone|parent.*phone/.test(lower))
    return record.primaryGuardian?.phone ?? null
  if (/primary.*email|guardian.*email|parent.*email/.test(lower))
    return record.primaryGuardian?.email ?? null
  if (/primary.*address|guardian.*address|parent.*address/.test(lower))
    return record.primaryGuardian?.address ?? null
  if (/secondary.*guardian/.test(lower)) return record.secondaryGuardian?.name ?? null
  if (/secondary.*phone/.test(lower)) return record.secondaryGuardian?.phone ?? null
  if (/secondary.*email/.test(lower)) return record.secondaryGuardian?.email ?? null

  // ── Consent ───────────────────────────────────────────────────────────────
  if (/emergency medical treatment|consent to emergency|emergency treatment/.test(lower)) {
    return record.consent.emergencyCareAuthorized ? 'I consent' : 'No'
  }
  if (/consent|authorize/.test(lower)) {
    return record.consent.emergencyCareAuthorized ? 'Yes' : 'No'
  }

  // ── Signature ─────────────────────────────────────────────────────────────
  if (/signature/.test(lower)) {
    if (!record.consent.signedBy) return null
    const datePart = record.consent.signedAt
      ? new Date(record.consent.signedAt).toLocaleDateString()
      : ''
    return datePart ? `${record.consent.signedBy} — ${datePart}` : record.consent.signedBy
  }

  // ── Subsidy / case number ─────────────────────────────────────────────────
  if (/case or authorization|reference number|voucher.*number/.test(lower)) {
    return record.formFields['subsidy_reference'] ?? record.formFields['case_number'] ?? null
  }

  // ── Passthrough from prior form responses ─────────────────────────────────
  const key = fieldLabel.trim().toLowerCase()
  const matched = Object.entries(record.formFields).find(([k]) => k.toLowerCase() === key)
  return matched ? matched[1] : null
}

/**
 * Builds a full pre-fill map for a list of field labels from a central record.
 * Fields with no matching value are omitted (not set to empty string).
 */
export function autoFillFields(
  fieldLabels: string[],
  record: CentralStudentRecord,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const label of fieldLabels) {
    const value = resolveFieldFromRecord(label, record)
    if (value && value.trim()) out[label] = value
  }
  return out
}
