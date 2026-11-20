export type MissingFieldKey =
  | 'date_of_birth'
  | 'grade_level'
  | 'allergies'
  | 'dietary_restrictions'
  | 'medications'
  | 'medical_conditions'
  | 'pediatrician_name'
  | 'pediatrician_phone'
  | 'preferred_hospital'
  | 'emergency_contact_1'
  | 'emergency_contact_2'
  | 'parent_name'
  | 'parent_phone'
  | 'parent_email'
  | 'home_address'
  | 'second_guardian'
  | 'emergency_care_consent'

export type MissingFieldItem = {
  key: MissingFieldKey
  label: string
  type: 'text' | 'textarea' | 'date' | 'select' | 'checkbox'
  required: boolean
  category: 'profile' | 'medical' | 'contacts' | 'guardian'
  targetTable: 'students' | 'families' | 'enrolment_applications'
  targetColumn: string
  currentValue?: string | null
}

type Definition = Omit<MissingFieldItem, 'currentValue'>

const definition = (
  key: MissingFieldKey,
  label: string,
  type: Definition['type'],
  category: Definition['category'],
  targetTable: Definition['targetTable'],
  targetColumn: string,
): Definition => ({ key, label, type, required: true, category, targetTable, targetColumn })

const DEFINITIONS: Record<MissingFieldKey, Definition> = {
  date_of_birth: definition('date_of_birth', 'Student date of birth', 'date', 'profile', 'students', 'date_of_birth'),
  grade_level: definition('grade_level', 'Student grade level', 'select', 'profile', 'students', 'grade_level'),
  allergies: definition(
    'allergies',
    'Known allergies (food, environmental, medication)',
    'textarea',
    'medical',
    'students',
    'allergies',
  ),
  dietary_restrictions: definition(
    'dietary_restrictions',
    'Dietary restrictions or considerations',
    'textarea',
    'medical',
    'enrolment_applications',
    'details',
  ),
  medications: definition(
    'medications',
    'Medications and dosage',
    'textarea',
    'medical',
    'enrolment_applications',
    'details',
  ),
  medical_conditions: definition(
    'medical_conditions',
    'Medical conditions or considerations',
    'textarea',
    'medical',
    'enrolment_applications',
    'details',
  ),
  pediatrician_name: definition(
    'pediatrician_name',
    'Pediatrician name',
    'text',
    'medical',
    'enrolment_applications',
    'details',
  ),
  pediatrician_phone: definition(
    'pediatrician_phone',
    'Pediatrician phone number',
    'text',
    'medical',
    'enrolment_applications',
    'details',
  ),
  preferred_hospital: definition(
    'preferred_hospital',
    'Preferred hospital or urgent care',
    'text',
    'medical',
    'enrolment_applications',
    'details',
  ),
  emergency_contact_1: definition(
    'emergency_contact_1',
    'Emergency contact 1 — name, relationship & phone',
    'textarea',
    'contacts',
    'enrolment_applications',
    'details',
  ),
  emergency_contact_2: definition(
    'emergency_contact_2',
    'Emergency contact 2 — name, relationship & phone',
    'textarea',
    'contacts',
    'enrolment_applications',
    'details',
  ),
  parent_name: definition('parent_name', 'Parent / guardian full name', 'text', 'guardian', 'families', 'name'),
  parent_phone: definition('parent_phone', 'Parent / guardian phone number', 'text', 'guardian', 'families', 'phone'),
  parent_email: definition('parent_email', 'Parent / guardian email address', 'text', 'guardian', 'families', 'email'),
  home_address: definition('home_address', 'Home address', 'textarea', 'guardian', 'families', 'home_address'),
  second_guardian: definition(
    'second_guardian',
    'Secondary parent / guardian name & phone',
    'textarea',
    'guardian',
    'families',
    'second_guardian',
  ),
  emergency_care_consent: definition(
    'emergency_care_consent',
    'I consent to emergency medical treatment if a parent cannot be reached (type "I consent")',
    'checkbox',
    'medical',
    'enrolment_applications',
    'details',
  ),
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

const hasValue = (value: unknown): boolean =>
  value !== null && value !== undefined && (typeof value !== 'string' || value.trim().length > 0)

const firstValue = (...values: unknown[]): unknown => values.find(hasValue)

const usableContact = (value: unknown): boolean => {
  if (!hasValue(value)) return false
  return typeof value !== 'object' || Array.isArray(value) || Object.values(asRecord(value)).some(hasValue)
}

const contactsInNotes = (value: unknown): number => {
  if (typeof value !== 'string' || !/emergency\s*contacts?/i.test(value)) return 0
  const numbered = new Set(
    [...value.matchAll(/emergency\s*contact\s*#?\s*([12])/gi)].map((match) => match[1]),
  )
  if (numbered.size > 0) return numbered.size
  return Math.min((value.match(/(?:\+?\d[\d\s().-]{6,}\d)/g) ?? []).length, 2)
}

/** Returns one form-field description for each value missing from all available records. */
export function detectMissingStudentFamilyFields(
  student: Record<string, unknown>,
  family?: Record<string, unknown> | null,
  app?: Record<string, unknown> | null,
): MissingFieldItem[] {
  const familyRecord = family ?? {}
  const application = app ?? {}
  const details = asRecord(application.details)
  const pediatrician = asRecord(details.pediatrician)
  const pediatricianText = typeof details.pediatrician === 'string' ? details.pediatrician : undefined
  const notes = firstValue(student.notes, student.medical_notes, student.medicalNotes)
  const pediatricianInNotes =
    typeof notes === 'string' && /\b(?:pediatrician|paediatrician|family\s+doctor|physician)\b/i.test(notes)

  const topLevelContacts = Array.isArray(application.emergency_contacts)
    ? application.emergency_contacts.filter(usableContact)
    : []
  const detailContacts = Array.isArray(details.emergency_contacts)
    ? details.emergency_contacts.filter(usableContact)
    : []
  const emergencyContacts = topLevelContacts.length > 0 ? topLevelContacts : detailContacts
  const emergencyContactCount = Math.max(
    emergencyContacts.length,
    contactsInNotes(notes),
  )

  const values: Record<MissingFieldKey, unknown> = {
    date_of_birth: firstValue(student.date_of_birth, student.dateOfBirth, application.date_of_birth),
    grade_level: firstValue(student.grade_level, student.grade, application.grade_level),
    allergies: firstValue(student.allergies, application.allergies, details.allergies),
    dietary_restrictions: firstValue(
      student.dietary_restrictions,
      application.dietary_restrictions,
      details.dietary_restrictions,
      details.dietary_needs,
    ),
    medications: firstValue(
      student.medications,
      student.daily_medications,
      application.medications,
      application.daily_medications,
      details.medications,
      details.daily_medications,
    ),
    medical_conditions: firstValue(
      student.medical_conditions,
      application.medical_conditions,
      details.medical_conditions,
    ),
    pediatrician_name: firstValue(
      student.pediatrician_name,
      application.pediatrician_name,
      pediatrician.name,
      details.doctor_name,
      pediatricianText,
      pediatricianInNotes ? notes : undefined,
    ),
    pediatrician_phone: firstValue(
      student.pediatrician_phone,
      application.pediatrician_phone,
      pediatrician.phone,
      details.doctor_phone,
      pediatricianText,
      pediatricianInNotes ? notes : undefined,
    ),
    preferred_hospital: firstValue(
      student.preferred_hospital,
      application.preferred_hospital,
      application.hospital_preference,
      details.preferred_hospital,
      details.hospital_preference,
    ),
    emergency_contact_1: emergencyContactCount >= 1 ? emergencyContacts[0] ?? notes : undefined,
    emergency_contact_2: emergencyContactCount >= 2 ? emergencyContacts[1] ?? notes : undefined,
    parent_name: firstValue(familyRecord.parent_name, familyRecord.name, student.parent_name, application.parent_name),
    parent_phone: firstValue(familyRecord.phone, student.parent_phone, application.parent_phone),
    parent_email: firstValue(familyRecord.email, student.parent_email, application.parent_email),
    home_address: firstValue(familyRecord.home_address, application.home_address),
    second_guardian: firstValue(
      familyRecord.second_guardian,
      familyRecord.secondary_parent_name,
      familyRecord.secondary_parent_email,
      familyRecord.secondary_parent_phone,
      application.second_guardian,
    ),
    emergency_care_consent: firstValue(
      student.emergency_care_consent,
      application.emergency_care_consent,
      application.emergency_care_ok,
      details.emergency_care_consent,
      details.emergency_care_ok,
      asRecord(application.acknowledgements).emergency_care_consent,
    ),
  }

  return (Object.keys(DEFINITIONS) as MissingFieldKey[])
    .filter((key) => !hasValue(values[key]))
    .map((key) => ({ ...DEFINITIONS[key] }))
}

/** Converts the audit result into the shape persisted in `forms.fields`. */
export function buildMissingInfoFormFields(
  missingFields: MissingFieldItem[],
): Array<{ label: string; type: string; required: boolean }> {
  return missingFields.map(({ label, type, required }) => ({ label, type, required }))
}

const cleanAnswer = (value: unknown): unknown => {
  if (typeof value === 'string') return value.trim() || undefined
  if (Array.isArray(value)) {
    const items = value.map(cleanAnswer).filter((item) => item !== undefined)
    return items.length > 0 ? items : undefined
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value)
      .map(([key, item]) => [key, cleanAnswer(item)] as const)
      .filter(([, item]) => item !== undefined)
    return entries.length > 0 ? Object.fromEntries(entries) : undefined
  }
  return value ?? undefined
}

const normalizeLabel = (label: string): string =>
  label
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const addEmergencyContacts = (target: Record<string, unknown>, value: unknown): void => {
  const existing = Array.isArray(target.emergency_contacts) ? target.emergency_contacts : []
  target.emergency_contacts = [...existing, ...(Array.isArray(value) ? value : [value])]
}

const addPediatrician = (target: Record<string, unknown>, label: string, value: unknown): void => {
  const phoneOnly = /\bphone\b/.test(label) && !/\bname\b/.test(label)
  const nameOnly = /\bname\b/.test(label) && !/\bphone\b/.test(label)
  if (!phoneOnly && !nameOnly) {
    target.pediatrician = value
    return
  }
  const existing = target.pediatrician
  const current = asRecord(existing)
  if (existing === undefined || Object.keys(current).length > 0) {
    target.pediatrician = { ...current, [phoneOnly ? 'phone' : 'name']: value }
  } else {
    target.pediatrician = phoneOnly ? { name: existing, phone: value } : { name: value, phone: existing }
  }
}

/** Creates clean, table-specific update payloads from stable keys or human-readable labels. */
export function mapMissingInfoAnswersToUpdates(answers: Record<string, unknown>): {
  studentUpdate: Record<string, unknown>
  familyUpdate: Record<string, unknown>
  detailsUpdate: Record<string, unknown>
} {
  const studentUpdate: Record<string, unknown> = {}
  const familyUpdate: Record<string, unknown> = {}
  const detailsUpdate: Record<string, unknown> = {}

  for (const [rawLabel, rawValue] of Object.entries(answers)) {
    const value = cleanAnswer(rawValue)
    if (value === undefined) continue
    const label = normalizeLabel(rawLabel)

    if (/emergency.*(?:care|medical).*(?:consent|treatment)|consent.*emergency/.test(label)) {
      detailsUpdate.emergency_care_consent = value
    } else if (/emergency\s*contact/.test(label)) {
      addEmergencyContacts(detailsUpdate, value)
    } else if (/pediatrician|paediatrician|family\s+doctor|physician/.test(label)) {
      addPediatrician(detailsUpdate, label, value)
    } else if (/allergi/.test(label)) {
      studentUpdate.allergies = value
    } else if (/date\s+of\s+birth|birth\s*date|\bdob\b|\bbirthday\b/.test(label)) {
      studentUpdate.date_of_birth = value
    } else if (/\bgrade\b/.test(label)) {
      studentUpdate.grade_level = value
    } else if (/diet|food\s+(?:restriction|consideration)/.test(label)) {
      detailsUpdate.dietary_restrictions = value
    } else if (/\bmedication|\bmedicine|\bprescription/.test(label)) {
      detailsUpdate.medications = value
    } else if (/medical\s+(?:condition|consideration)|health\s+condition/.test(label)) {
      detailsUpdate.medical_conditions = value
    } else if (/hospital|urgent\s+care/.test(label)) {
      detailsUpdate.preferred_hospital = value
    } else if (/second(?:ary)?\s+(?:parent|guardian)|(?:parent|guardian)\s*2/.test(label)) {
      familyUpdate.second_guardian = value
    } else if (/home\s+address|mailing\s+address|\baddress\b/.test(label)) {
      familyUpdate.home_address = value
    } else if (/(?:parent|guardian).*(?:e\s*mail|email)|(?:e\s*mail|email).*(?:parent|guardian)|^email$/.test(label)) {
      familyUpdate.email = value
      studentUpdate.parent_email = value
    } else if (/(?:parent|guardian).*(?:phone|mobile|telephone)|^(?:phone|mobile|telephone)(?:\s+number)?$/.test(label)) {
      familyUpdate.phone = value
      studentUpdate.parent_phone = value
    } else if (/(?:parent|guardian).*(?:name|full\s+name)|^(?:parent|guardian)$/.test(label)) {
      familyUpdate.name = value
      studentUpdate.parent_name = value
    }
  }

  return { studentUpdate, familyUpdate, detailsUpdate }
}
