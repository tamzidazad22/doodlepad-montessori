/**
 * Attendance Health & Safety Alert Badges
 *
 * Provides instant visual safety alerts for students with severe allergies,
 * medical requirements, rescue medications (EpiPen, inhaler), or special considerations
 * during morning drop-off and afternoon dismissal.
 */

export type StudentHealthData = {
  allergies?: string | null
  medical_notes?: string | null
  medicalNotes?: string | null
  medical_conditions?: string | null
  special_considerations?: string | null
  carries_epipen?: boolean | null
  carriesEpipen?: boolean | null
  epipen_location?: string | null
  epipenLocation?: string | null
  notes?: string | null
}

export type HealthAlertSeverity = 'critical' | 'warning'

export type HealthAlertBadge = {
  id: string
  label: string
  detail: string
  severity: HealthAlertSeverity
  category: 'allergy' | 'epipen' | 'medical' | 'special_consideration'
}

/** Words that elevate an allergy or medical alert to critical (red) severity */
const CRITICAL_KEYWORDS = [
  'severe',
  'anaphylax',
  'epipen',
  'epinephrine',
  'auto-injector',
  'peanut',
  'tree nut',
  'nut allergy',
  'shellfish',
  'bee sting',
  'seizure',
  'insulin',
  'diabetes',
  'cardiac',
  'inhaler',
  'albuterol',
  'rescue',
]

function cleanText(text?: string | null): string {
  if (!text) return ''
  const t = text.trim()
  if (/^(?:none|n\/?a|no known allerg(?:ies|y)|no allerg(?:ies|y)|not applicable|nil|nothing|no|neg|negative|-)$/i.test(t)) {
    return ''
  }
  return t
}

function truncateString(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str
  return `${str.slice(0, maxLength - 1).trim()}…`
}

/** Formats allergy text into a concise badge label e.g. "⚠ Allergy: Peanuts" */
export function formatAllergyBadgeLabel(rawAllergy: string): string {
  let cleaned = rawAllergy.trim()
  // Strip common repetitive prefixes and suffixes
  cleaned = cleaned.replace(/^(?:known\s+)?allerg(?:ies|y)\s*[:\-]\s*/i, '')
  cleaned = cleaned.replace(/^allergic to\s+/i, '')
  cleaned = cleaned.replace(/^severe\s+/i, '')
  cleaned = cleaned.replace(/\s+allerg(?:ies|y)$/i, '')

  // Normalize common item casing/plurals like peanut -> Peanuts
  if (/^peanut$/i.test(cleaned)) cleaned = 'Peanuts'

  // Capitalize first letter
  if (cleaned.length > 0) {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
  }

  const shortLabel = truncateString(cleaned, 22)
  return `⚠ Allergy: ${shortLabel}`
}

/**
 * Inspects a student record and derives all active health & safety alert badges.
 * If no health notes exist, returns an empty array to maintain zero UI clutter.
 */
export function deriveHealthAlerts(student: StudentHealthData | null | undefined): HealthAlertBadge[] {
  if (!student) return []

  const badges: HealthAlertBadge[] = []

  const allergies = cleanText(student.allergies)
  const medicalNotes = cleanText(
    student.medical_notes || student.medicalNotes || student.medical_conditions,
  )
  const specialConsiderations = cleanText(student.special_considerations)
  const generalNotes = cleanText(student.notes)

  const carriesEpipen =
    student.carries_epipen === true ||
    student.carriesEpipen === true ||
    /(?:epipen|auto-?injector|epinephrine)/i.test(allergies) ||
    /(?:epipen|auto-?injector|epinephrine)/i.test(medicalNotes) ||
    /(?:epipen|auto-?injector|epinephrine)/i.test(generalNotes)

  const epipenLocation = cleanText(student.epipen_location || student.epipenLocation)

  // 1. EpiPen badge (highest priority critical alert)
  if (carriesEpipen) {
    badges.push({
      id: 'epipen',
      label: '⚠ EpiPen on file',
      detail: epipenLocation ? `EpiPen on file (${epipenLocation})` : 'Epinephrine auto-injector on file',
      severity: 'critical',
      category: 'epipen',
    })
  }

  // 2. Allergy badge
  if (allergies) {
    const lowerAllergies = allergies.toLowerCase()
    const isCritical =
      carriesEpipen ||
      CRITICAL_KEYWORDS.some((kw) => lowerAllergies.includes(kw))

    badges.push({
      id: 'allergy',
      label: formatAllergyBadgeLabel(allergies),
      detail: allergies,
      severity: isCritical ? 'critical' : 'warning',
      category: 'allergy',
    })
  } else if (generalNotes && /(?:allergy|allergic)/i.test(generalNotes)) {
    // Fallback: extract allergy from notes if not set in dedicated field
    const match = generalNotes.match(/(?:allerg(?:ies|y)|allergic to)\s*[:\-]?\s*([^,.;\n]+)/i)
    if (match && match[1]) {
      const extracted = match[1].trim()
      const isCritical = carriesEpipen || CRITICAL_KEYWORDS.some((kw) => extracted.toLowerCase().includes(kw))
      badges.push({
        id: 'allergy',
        label: formatAllergyBadgeLabel(extracted),
        detail: generalNotes,
        severity: isCritical ? 'critical' : 'warning',
        category: 'allergy',
      })
    }
  }

  // 3. Medical notes / Medical conditions
  if (medicalNotes) {
    const lower = medicalNotes.toLowerCase()
    const isCritical = CRITICAL_KEYWORDS.some((kw) => lower.includes(kw))

    // If specific well-known condition like asthma, provide specific label
    let label = 'Medical note'
    if (lower.includes('asthma')) label = '⚠ Medical: Asthma'
    else if (lower.includes('diabetes')) label = '⚠ Medical: Diabetes'
    else if (lower.includes('seizure')) label = '⚠ Medical: Seizures'
    else if (lower.includes('inhaler')) label = '⚠ Medical: Inhaler'

    badges.push({
      id: 'medical-note',
      label,
      detail: medicalNotes,
      severity: isCritical ? 'critical' : 'warning',
      category: 'medical',
    })
  } else if (
    specialConsiderations &&
    !badges.some((b) => b.category === 'medical')
  ) {
    badges.push({
      id: 'special-consideration',
      label: 'Medical note',
      detail: specialConsiderations,
      severity: 'warning',
      category: 'special_consideration',
    })
  } else if (
    generalNotes &&
    /(?:medical|inhaler|asthma|diabetes|seizure|medication|dietary)/i.test(generalNotes) &&
    !badges.some((b) => b.category === 'allergy')
  ) {
    badges.push({
      id: 'medical-note',
      label: 'Medical note',
      detail: generalNotes,
      severity: 'warning',
      category: 'medical',
    })
  }

  return badges
}

/**
 * Returns true if the student has any health or safety alert on file.
 */
export function hasHealthAlerts(student: StudentHealthData | null | undefined): boolean {
  return deriveHealthAlerts(student).length > 0
}

/**
 * Formats a single plain-text summary line for accessible screen readers or tooltips.
 */
export function formatHealthAlertSummary(student: StudentHealthData | null | undefined): string | null {
  const alerts = deriveHealthAlerts(student)
  if (!alerts.length) return null
  return alerts.map((a) => a.detail || a.label).join(' · ')
}
