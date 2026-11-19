// Pure logic for Massachusetts state licensing report generation.
// Produces structured data packets that the StateLicensingPacket print component renders.
// Dependency-free (no server-only imports) so it can be unit tested directly.
//
// Two agency variants:
//   MA_EEC  — Dept. of Early Education and Care (children under 6)
//   MA_DESE — Dept. of Elementary and Secondary Education (children 6+)

import type { CentralStudentRecord } from '@/lib/central-student-record'
import { emergencySheetAge } from '@/lib/emergency-sheet'

export type LicensingAgency = 'MA_EEC' | 'MA_DESE'

/** Select the correct agency based on the child's age. Under-6 → EEC; 6+ → DESE. */
export function selectAgency(
  birthDateOrAge: string | number | null,
  schoolToday: string,
): LicensingAgency {
  let age: number | null = null
  if (typeof birthDateOrAge === 'number') {
    age = birthDateOrAge
  } else {
    age = emergencySheetAge(birthDateOrAge, schoolToday)
  }
  if (age === null) return 'MA_EEC' // default to stricter if age unknown
  return age < 6 ? 'MA_EEC' : 'MA_DESE'
}

// ─── MA EEC ───────────────────────────────────────────────────────────────────

/**
 * Massachusetts EEC compliance packet (children under 6).
 * References: 606 CMR 7.00 (child care regulations), EEC Form 51A/51B.
 */
export type MaEecPacket = {
  agency: 'MA_EEC'
  generatedAt: string
  student: {
    legalName: string
    preferredName: string | null
    birthDate: string | null
    age: number | null
    grade: string | null
    classroom: string | null
  }
  staffChildRatio: {
    ageGroupLabel: string
    requiredRatio: string
    regulationRef: string
  }
  emergencyMedicalConsent: {
    authorized: boolean
    signedBy: string | null
    signedAt: string | null
    pediatricianName: string | null
    pediatricianPhone: string | null
    hospitalPreference: string | null
  }
  authorizedPickupList: Array<{ name: string; relationship: string; phone: string | null }>
  allergyMedicalAlert: {
    hasAlert: boolean
    allergies: string | null
    dietaryRestrictions: string | null
    dailyMedications: string | null
    medicalConditions: string | null
    carriesEpipen: boolean
    epipenLocation: string | null
  }
  developmentalRecord: {
    enrollmentDate: string | null
    primaryGuardianName: string | null
    primaryGuardianPhone: string | null
    primaryGuardianEmail: string | null
    secondaryGuardianName: string | null
    secondaryGuardianPhone: string | null
    notes: string | null
  }
}

function eecAgeGroup(age: number | null): { label: string; ratio: string; ref: string } {
  if (age === null) return { label: 'Unknown age group', ratio: 'N/A', ref: '606 CMR 7.00' }
  if (age < 2) return { label: 'Infant (under 2)', ratio: '1:3', ref: '606 CMR 7.09(5)(a)' }
  if (age < 3) return { label: 'Toddler (2)', ratio: '1:4', ref: '606 CMR 7.09(5)(b)' }
  if (age < 4) return { label: 'Toddler/Preschool (3)', ratio: '1:7', ref: '606 CMR 7.09(5)(c)' }
  return { label: 'Preschool (4-5)', ratio: '1:10', ref: '606 CMR 7.09(5)(d)' }
}

export function buildMaEecPacket(
  record: CentralStudentRecord,
  generatedAt: string = new Date().toISOString(),
): MaEecPacket {
  const ag = eecAgeGroup(record.age)
  const pickups: MaEecPacket['authorizedPickupList'] = [
    ...record.guardians.map((g) => ({
      name: g.name,
      relationship: g.relationship,
      phone: g.phone,
    })),
    ...record.pickupPeople.map((p) => ({
      name: p.name,
      relationship: p.relationship,
      phone: p.phone,
    })),
  ]

  return {
    agency: 'MA_EEC',
    generatedAt,
    student: {
      legalName: record.legalName,
      preferredName: record.preferredName,
      birthDate: record.birthDate,
      age: record.age,
      grade: record.grade,
      classroom: record.classroom,
    },
    staffChildRatio: {
      ageGroupLabel: ag.label,
      requiredRatio: ag.ratio,
      regulationRef: ag.ref,
    },
    emergencyMedicalConsent: {
      authorized: record.consent.emergencyCareAuthorized,
      signedBy: record.consent.signedBy,
      signedAt: record.consent.signedAt,
      pediatricianName: record.medical.pediatricianName,
      pediatricianPhone: record.medical.pediatricianPhone,
      hospitalPreference: record.medical.hospitalPreference,
    },
    authorizedPickupList: pickups,
    allergyMedicalAlert: {
      hasAlert:
        Boolean(record.medical.allergies) ||
        Boolean(record.medical.dietaryRestrictions) ||
        Boolean(record.medical.dailyMedications) ||
        Boolean(record.medical.medicalConditions) ||
        record.medical.carriesEpipen,
      allergies: record.medical.allergies,
      dietaryRestrictions: record.medical.dietaryRestrictions,
      dailyMedications: record.medical.dailyMedications,
      medicalConditions: record.medical.medicalConditions,
      carriesEpipen: record.medical.carriesEpipen,
      epipenLocation: record.medical.epipenLocation,
    },
    developmentalRecord: {
      enrollmentDate: record.formFields['enrollment_date'] ?? null,
      primaryGuardianName: record.primaryGuardian?.name ?? null,
      primaryGuardianPhone: record.primaryGuardian?.phone ?? null,
      primaryGuardianEmail: record.primaryGuardian?.email ?? null,
      secondaryGuardianName: record.secondaryGuardian?.name ?? null,
      secondaryGuardianPhone: record.secondaryGuardian?.phone ?? null,
      notes: record.formFields['developmental_notes'] ?? null,
    },
  }
}

// ─── MA DESE ──────────────────────────────────────────────────────────────────

/**
 * Massachusetts DESE compliance packet (children 6+).
 * References: 603 CMR 10.00 (attendance), 603 CMR 49.00 (immunizations).
 */
export type MaDesePacket = {
  agency: 'MA_DESE'
  generatedAt: string
  student: {
    legalName: string
    preferredName: string | null
    birthDate: string | null
    age: number | null
    grade: string | null
    classroom: string | null
  }
  attendanceEnrollment: {
    grade: string | null
    enrollmentDate: string | null
    primaryGuardianName: string | null
    primaryGuardianPhone: string | null
    primaryGuardianEmail: string | null
    regulationRef: string
  }
  academicProgressBaseline: {
    grade: string | null
    notes: string | null
    regulationRef: string
  }
  immunizationHealthVerification: {
    hasAlert: boolean
    allergies: string | null
    medicalConditions: string | null
    dailyMedications: string | null
    pediatricianName: string | null
    pediatricianPhone: string | null
    consentAuthorized: boolean
    consentSignedBy: string | null
    regulationRef: string
  }
}

export function buildMaDesePacket(
  record: CentralStudentRecord,
  generatedAt: string = new Date().toISOString(),
): MaDesePacket {
  return {
    agency: 'MA_DESE',
    generatedAt,
    student: {
      legalName: record.legalName,
      preferredName: record.preferredName,
      birthDate: record.birthDate,
      age: record.age,
      grade: record.grade,
      classroom: record.classroom,
    },
    attendanceEnrollment: {
      grade: record.grade,
      enrollmentDate: record.formFields['enrollment_date'] ?? null,
      primaryGuardianName: record.primaryGuardian?.name ?? null,
      primaryGuardianPhone: record.primaryGuardian?.phone ?? null,
      primaryGuardianEmail: record.primaryGuardian?.email ?? null,
      regulationRef: '603 CMR 10.00',
    },
    academicProgressBaseline: {
      grade: record.grade,
      notes: record.formFields['academic_notes'] ?? null,
      regulationRef: '603 CMR 23.00',
    },
    immunizationHealthVerification: {
      hasAlert:
        Boolean(record.medical.allergies) ||
        Boolean(record.medical.medicalConditions) ||
        Boolean(record.medical.dailyMedications),
      allergies: record.medical.allergies,
      medicalConditions: record.medical.medicalConditions,
      dailyMedications: record.medical.dailyMedications,
      pediatricianName: record.medical.pediatricianName,
      pediatricianPhone: record.medical.pediatricianPhone,
      consentAuthorized: record.consent.emergencyCareAuthorized,
      consentSignedBy: record.consent.signedBy,
      regulationRef: '603 CMR 49.00',
    },
  }
}

/** Convenience: build the right packet for a student, auto-selecting the agency by age. */
export function buildLicensingPacket(
  record: CentralStudentRecord,
  schoolToday: string,
  generatedAt?: string,
): MaEecPacket | MaDesePacket {
  const agency = selectAgency(record.birthDate, schoolToday)
  return agency === 'MA_EEC'
    ? buildMaEecPacket(record, generatedAt)
    : buildMaDesePacket(record, generatedAt)
}
