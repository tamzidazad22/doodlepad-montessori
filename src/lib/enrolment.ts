// Pure enrollment logic shared by the public form, the submit API, the review screen and tests.
import type { ResolvedCoreFields } from '@/lib/enrolment-form-builder'
import { EMAIL_PATTERN } from '@/lib/families'

export const MAX_CHILDREN_PER_APPLICATION = 6
export const PAYMENT_METHODS = ['debit', 'credit', 'wire', 'cash', 'cheque'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  debit: 'Debit card',
  credit: 'Credit card',
  wire: 'Wire transfer',
  cash: 'Cash',
  cheque: 'Cheque',
}

/** What the school can edit on its form. Anything left empty falls back to the defaults below. */
export type EnrolmentFormSettings = {
  is_open: boolean
  intro: string | null
  program_details: string | null
  activities: string[]
  waiver_text: string | null
  terms_text: string | null
  sibling_discount_note: string | null
}

export const DEFAULT_PROGRAM_DETAILS =
  'Children bring a packed lunch and a water bottle each day. Please let us know about any allergies below so we can plan safely.'
export const DEFAULT_WAIVER =
  'I understand that learning activities carry some risk of minor injury. I release the school and its guides from liability for injuries that happen during ordinary program activities, except where caused by negligence.'
export const DEFAULT_TERMS =
  'I confirm the information in this application is accurate, and I agree to the school’s tuition, payment and attendance policies.'
export const DEFAULT_ACTIVITIES = [
  'Outdoor play and nature walks',
  'Field trips off school grounds',
  'Photos and videos of my child for school use',
]

export function formContent(form: Partial<EnrolmentFormSettings>) {
  const text = (value: string | null | undefined, fallback: string) =>
    value && value.trim() ? value.trim() : fallback
  const activities = (form.activities ?? []).map((a) => a.trim()).filter(Boolean)
  return {
    intro: form.intro?.trim() || '',
    programDetails: text(form.program_details, DEFAULT_PROGRAM_DETAILS),
    activities: activities.length ? activities : DEFAULT_ACTIVITIES,
    waiver: text(form.waiver_text, DEFAULT_WAIVER),
    terms: text(form.terms_text, DEFAULT_TERMS),
    siblingNote: form.sibling_discount_note?.trim() || '',
  }
}

export type ChildApplication = {
  first_name: string
  last_name: string
  preferred_name: string | null
  date_of_birth: string
  allergies: string | null
  cultural_notes: string | null
  consented_activities: string[]
  /** Path of the uploaded photo in storage; set by the submit API after the upload. */
  photo_path: string | null
  // Fields below arrived later, so applications saved earlier do not have them.
  gender?: string | null
  previous_school?: string | null
  start_date?: string | null
  carries_epipen?: boolean
  epipen_location?: string | null
  medical_conditions?: string | null
  daytime_medication?: string | null
  dietary_needs?: string | null
  /** Whether staff may arrange emergency medical care if the family cannot be reached. */
  emergency_care_ok?: boolean
}

export type Guardian = {
  name: string
  email: string
  phone: string | null
  relationship?: string | null
}

/** Someone the school may call, or let collect a child. */
export type PersonContact = { name: string; relationship: string; phone: string }

/** Family-level answers that do not belong to one child. */
export type ApplicationDetails = {
  parent_relationship: string | null
  languages_at_home: string | null
  emergency_contacts: PersonContact[]
  pickup_people: PersonContact[]
  doctor_name: string | null
  doctor_phone: string | null
  subsidy: boolean
  subsidy_reference: string | null
  siblings_at_school: string | null
}

export const MAX_EMERGENCY_CONTACTS = 3
export const MAX_PICKUP_PEOPLE = 4

export type ApplicationInput = {
  parent_name: string
  parent_email: string
  parent_phone: string | null
  home_address: string | null
  work_address: string | null
  second_guardian: Guardian | null
  payment_method: PaymentMethod
  payment_split: boolean
  payment_split_notes: string | null
  details: ApplicationDetails
  children: ChildApplication[]
  acknowledgements: {
    program_details: true
    waiver: true
    terms: true
    signed_name: string
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

const text = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''
const optional = (value: unknown, max: number) => text(value, max) || null

export function cleanEmail(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function parseCalendarDate(value: string): Date | null {
  if (!DATE.test(value) || value.startsWith('0000-')) return null
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null
  return date
}

/** Whole years between a birthday and today, or null when the date is not a real past date. */
export function ageFromBirthday(dob: string, now = new Date()) {
  const born = parseCalendarDate(dob)
  if (!born) return null
  let age = now.getUTCFullYear() - born.getUTCFullYear()
  const beforeBirthday =
    now.getUTCMonth() < born.getUTCMonth() ||
    (now.getUTCMonth() === born.getUTCMonth() && now.getUTCDate() < born.getUTCDate())
  if (beforeBirthday) age -= 1
  return age >= 0 ? age : null
}

function parseGuardian(raw: unknown, enabled: FieldEnabled): { guardian: Guardian | null } | { error: string } {
  if (!raw || typeof raw !== 'object') return { guardian: null }
  const body = raw as Record<string, unknown>
  const name = text(body.name, 120)
  const email = cleanEmail(body.email)
  const phone = optional(enabled('second_guardian_phone') ? body.phone : undefined, 40)
  const relationship = optional(enabled('second_guardian_relationship') ? body.relationship : undefined, 60)
  if (!name && !email && !phone) return { guardian: null }
  if (!name) return { error: 'Enter the second parent’s name, or clear their details.' }
  if (!EMAIL_PATTERN.test(email) || email.length > 254)
    return { error: 'Enter a valid email for the second parent, or clear their details.' }
  return { guardian: { name, email, phone, relationship } }
}

/**
 * Reads a list of people the school may call or let collect a child. Blank rows are dropped; a
 * row with only some of its fields filled in is an error the parent can fix.
 */
function parsePeople(
  raw: unknown,
  max: number,
  what: string,
): { people: PersonContact[] } | { error: string } {
  const rows = Array.isArray(raw) ? raw : []
  if (rows.length > max) return { error: `List up to ${max} ${what}.` }
  const people: PersonContact[] = []
  for (const row of rows) {
    const body = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>
    const name = text(body.name, 120)
    const relationship = text(body.relationship, 60)
    const phone = text(body.phone, 40)
    if (!name && !relationship && !phone) continue
    if (!name || !phone || !relationship)
      return { error: `Add a name, relationship and phone number for each person in ${what}, or remove the row.` }
    people.push({ name, relationship, phone })
  }
  return { people }
}

function parseDetails(body: Record<string, unknown>, enabled: FieldEnabled): { details: ApplicationDetails } | { error: string } {
  const answer = (key: string) => enabled(key) ? body[key] : undefined
  const emergency = parsePeople(answer('emergency_contacts'), MAX_EMERGENCY_CONTACTS, 'emergency contacts')
  if ('error' in emergency) return emergency
  if (enabled('emergency_contacts') && !emergency.people.length)
    return { error: 'Add at least one emergency contact who is not you, so we have someone to call.' }
  const pickup = parsePeople(answer('pickup_people'), MAX_PICKUP_PEOPLE, 'people who can collect your child')
  if ('error' in pickup) return pickup
  const subsidy = body.subsidy === true
  return {
    details: {
      parent_relationship: optional(answer('parent_relationship'), 60),
      languages_at_home: optional(answer('languages_at_home'), 120),
      emergency_contacts: emergency.people,
      pickup_people: pickup.people,
      doctor_name: optional(answer('doctor_name'), 120),
      doctor_phone: optional(answer('doctor_phone'), 40),
      subsidy,
      subsidy_reference: subsidy ? optional(answer('subsidy_reference'), 120) : null,
      siblings_at_school: optional(answer('siblings_at_school'), 200),
    },
  }
}

function parseChild(
  raw: unknown,
  position: number,
  activities: string[],
  now: Date,
  enabled: FieldEnabled,
): { child: ChildApplication } | { error: string } {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const answer = (key: string) => enabled(`child_${key}`) ? body[key] : undefined
  const label = `Child ${position}`
  const first = text(body.first_name, 60)
  const last = text(body.last_name, 60)
  if (!first || !last) return { error: `${label}: enter their first and last name.` }
  const dob = text(body.date_of_birth, 10)
  const age = ageFromBirthday(dob, now)
  if (age === null) return { error: `${label}: enter their birthday as a valid date in the past.` }
  if (age > 18) return { error: `${label}: check the birthday, as this child would be over 18.` }
  const start = text(answer('start_date'), 10)
  if (start && !DATE.test(start)) return { error: `${label}: enter the start date as a valid date.` }
  const emergencyCare = answer('emergency_care_ok')
  if (enabled('child_emergency_care_ok') && typeof emergencyCare !== 'boolean')
    return { error: `${label}: say whether staff may arrange emergency medical care if we cannot reach you.` }
  const carriesEpipen = answer('carries_epipen') === true
  const consented = answer('consented_activities')
  const picked = Array.isArray(consented) ? consented : []
  return {
    child: {
      first_name: first,
      last_name: last,
      preferred_name: optional(answer('preferred_name'), 60),
      date_of_birth: dob,
      gender: optional(answer('gender'), 60),
      previous_school: optional(answer('previous_school'), 120),
      start_date: start || null,
      allergies: optional(answer('allergies'), 500),
      ...(enabled('child_carries_epipen') ? { carries_epipen: carriesEpipen } : {}),
      epipen_location: carriesEpipen ? optional(answer('epipen_location'), 120) : null,
      medical_conditions: optional(answer('medical_conditions'), 500),
      daytime_medication: optional(answer('daytime_medication'), 500),
      dietary_needs: optional(answer('dietary_needs'), 500),
      cultural_notes: optional(answer('cultural_notes'), 500),
      ...(typeof emergencyCare === 'boolean' ? { emergency_care_ok: emergencyCare } : {}),
      // Only activities the school actually offers can be consented to.
      consented_activities: activities.filter((a) => picked.includes(a)),
      photo_path: null,
    },
  }
}

type FieldEnabled = (id: string) => boolean

/** How a school has set up its form, where that changes what an application must contain. */
export type ApplicationRules = {
  /** Defaults to true. Schools may let families leave their phone number out. */
  phoneRequired?: boolean
  coreFields?: ResolvedCoreFields
  /** Defaults to true. When false, any second guardian or payment split sent is ignored. */
  secondGuardianEnabled?: boolean
}

/** Validates a submitted application. Returns the cleaned fields or a message the parent can act on. */
export function parseApplication(
  raw: unknown,
  offeredActivities: string[],
  now = new Date(),
  rules: ApplicationRules = {},
): { application: ApplicationInput } | { error: string } {
  const sent = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const body =
    rules.secondGuardianEnabled === false
      ? { ...sent, second_guardian: null, payment_split: false, payment_split_notes: null }
      : sent

  const enabled: FieldEnabled = (id) => rules.coreFields?.[id]?.enabled !== false
  const answer = (key: string) => enabled(key) ? body[key] : undefined
  const parentName = text(body.parent_name, 120)
  if (!parentName) return { error: 'Enter the parent or guardian’s name.' }
  const email = cleanEmail(body.parent_email)
  if (!EMAIL_PATTERN.test(email) || email.length > 254) return { error: 'Enter a valid email address.' }
  const phone = optional(answer('parent_phone'), 40)
  const phoneRequired = rules.coreFields?.parent_phone?.required ?? rules.phoneRequired ?? true
  if (!phone && enabled('parent_phone') && phoneRequired)
    return { error: 'Enter a phone number we can reach you on.' }

  const second = parseGuardian(body.second_guardian, enabled)
  if ('error' in second) return second
  if (second.guardian && second.guardian.email === email)
    return { error: 'The second parent needs a different email from yours, or leave them out.' }

  let method = body.payment_method
  if (method === 'check') method = 'cheque'
  if (!PAYMENT_METHODS.includes(method as PaymentMethod))
    return { error: 'Please choose a valid payment method.' }
  const split = body.payment_split === true
  const splitNotes = split ? optional(answer('payment_split_notes'), 500) : null
  if (split && !second.guardian)
    return { error: 'Add the second parent’s details to split payments between parents.' }

  const parsedDetails = parseDetails(body, enabled)
  if ('error' in parsedDetails) return parsedDetails

  const rawChildren = Array.isArray(body.children) ? body.children : []
  if (!rawChildren.length) return { error: 'Add at least one child.' }
  if (rawChildren.length > MAX_CHILDREN_PER_APPLICATION)
    return { error: `You can apply for up to ${MAX_CHILDREN_PER_APPLICATION} children at once.` }
  const children: ChildApplication[] = []
  for (const [index, child] of rawChildren.entries()) {
    const parsed = parseChild(child, index + 1, offeredActivities, now, enabled)
    if ('error' in parsed) return parsed
    children.push(parsed.child)
  }

  if (body.ack_program_details !== true) return { error: 'Please confirm you have read the program details.' }
  if (body.ack_waiver !== true) return { error: 'Please accept the liability waiver.' }
  if (body.ack_terms !== true) return { error: 'Please accept the terms.' }
  if (body.ack_handbook !== true) return { error: 'Please confirm you have read the school handbook.' }
  const signedName = text(body.signed_name, 120)
  if (!signedName) return { error: 'Type your full name to sign the waiver and terms.' }

  return {
    application: {
      parent_name: parentName,
      parent_email: email,
      parent_phone: phone,
      home_address: optional(answer('home_address'), 300),
      work_address: optional(answer('work_address'), 300),
      second_guardian: second.guardian,
      payment_method: method as PaymentMethod,
      payment_split: split,
      payment_split_notes: splitNotes,
      details: parsedDetails.details,
      children,
      acknowledgements: {
        program_details: true,
        waiver: true,
        terms: true,
        signed_name: signedName,
      },
    },
  }
}

/** The fields an Expression of Interest asks for, shown on the public form and the clone button. */
export const EOI_CORE_FIELDS = [
  'Child first name',
  'Child last name',
  'Child date of birth',
  'Parent/guardian full name',
  'Email',
  'Phone',
  'Target start date',
  'Notes / questions',
] as const

export type EoiInquiry = {
  guardian_name: string
  email: string
  phone: string | null
  child_first_name: string
  child_last_name: string
  child_date_of_birth: string // 'YYYY-MM-DD'
  target_start_date: string | null // 'YYYY-MM-DD' or null
  notes: string | null
}

/** Validates a public EOI submission. Returns the cleaned inquiry or a message the parent can act on. */
export function parseEoiInquiry(raw: unknown, now = new Date()): { inquiry: EoiInquiry } | { error: string } {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>

  const guardianName = text(body.guardian_name, 120)
  if (!guardianName) return { error: 'Enter the parent or guardian’s name.' }
  const email = cleanEmail(body.email)
  if (!EMAIL_PATTERN.test(email) || email.length > 254) return { error: 'Enter a valid email address.' }
  const phone = optional(body.phone, 40)

  const firstName = text(body.child_first_name, 60)
  const lastName = text(body.child_last_name, 60)
  if (!firstName || !lastName) return { error: 'Enter the child’s first and last name.' }

  const dob = typeof body.child_date_of_birth === 'string' ? body.child_date_of_birth.trim() : ''
  const age = ageFromBirthday(dob, now)
  if (age === null || age > 18) return { error: 'Enter the child’s birthday as a valid date in the past.' }

  const start = typeof body.target_start_date === 'string' ? body.target_start_date.trim() : ''
  if (start && !parseCalendarDate(start)) return { error: 'Enter the target start date as a valid date.' }

  return {
    inquiry: {
      guardian_name: guardianName,
      email,
      phone,
      child_first_name: firstName,
      child_last_name: lastName,
      child_date_of_birth: dob,
      target_start_date: start || null,
      notes: optional(body.notes, 1000),
    },
  }
}

/** Turns a cleaned EOI into the column values for an enrolment_applications INSERT. */
export function buildEoiApplicationRow(inquiry: EoiInquiry): {
  status: 'inquiry'
  parent_name: string
  parent_email: string
  parent_phone: string | null
  children: ChildApplication[]
  acknowledgements: { signed_name: string }
  custom_answers: Record<string, unknown>
} {
  return {
    status: 'inquiry',
    parent_name: inquiry.guardian_name,
    parent_email: inquiry.email,
    parent_phone: inquiry.phone,
    children: [
      {
        first_name: inquiry.child_first_name,
        last_name: inquiry.child_last_name,
        preferred_name: null,
        date_of_birth: inquiry.child_date_of_birth,
        allergies: null,
        cultural_notes: null,
        consented_activities: [],
        photo_path: null,
        start_date: inquiry.target_start_date,
        emergency_care_ok: false,
      },
    ],
    acknowledgements: { signed_name: '' },
    custom_answers: { eoi: true, target_start_date: inquiry.target_start_date, notes: inquiry.notes },
  }
}

export type ApplicationStatus = 'pending' | 'approved' | 'rejected' | 'inquiry' | 'offer_sent'

export type ApplicationRow = {
  id: string
  status: ApplicationStatus
  parent_name: string
  parent_email: string
  parent_phone: string | null
  home_address: string | null
  work_address: string | null
  second_guardian: Guardian | null
  payment_method: PaymentMethod | null
  payment_split: boolean
  payment_split_notes: string | null
  /** Missing on applications sent before the form asked for these answers. */
  details?: ApplicationDetails | null
  children: ChildApplication[]
  acknowledgements: { signed_name?: string }
  review_note: string | null
  reviewed_at: string | null
  family_id: string | null
  created_at: string
  custom_answers?: Record<string, unknown> | null
}

/**
 * A short note for the operator about how this application relates to families already at the
 * school, matched by email. Nothing is merged automatically; the operator decides on approval.
 */
export function describeExistingFamily(
  family: { name: string; childCount: number } | null,
  pendingSameEmail: number,
) {
  const notes: string[] = []
  if (family)
    notes.push(
      `Existing family: ${family.name}, ${family.childCount} ${family.childCount === 1 ? 'child' : 'children'}. Approving adds these children to it.`,
    )
  if (pendingSameEmail > 0)
    notes.push(
      `${pendingSameEmail} other pending ${pendingSameEmail === 1 ? 'application uses' : 'applications use'} this email.`,
    )
  return notes
}

const SETTING_LIMITS = {
  intro: 2000,
  program_details: 4000,
  waiver_text: 8000,
  terms_text: 8000,
  sibling_discount_note: 500,
} as const
export const MAX_ACTIVITIES = 12
export const ACTIVITY_MAX = 120

/**
 * Cleans an edit to the form's settings. Only the fields sent are changed, so switching the form
 * open or closed never wipes its wording. Blank wording is saved as empty, which brings back the
 * default text.
 */
export function settingsFromBody(
  raw: unknown,
): { settings: Partial<EnrolmentFormSettings> } | { error: string } {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const settings: Partial<EnrolmentFormSettings> = {}
  if ('is_open' in body) {
    if (typeof body.is_open !== 'boolean') return { error: 'Choose whether the form is open.' }
    settings.is_open = body.is_open
  }
  for (const [key, max] of Object.entries(SETTING_LIMITS) as [keyof typeof SETTING_LIMITS, number][]) {
    if (!(key in body)) continue
    const value = body[key]
    if (value !== null && typeof value !== 'string') return { error: 'Some of the wording is not valid text.' }
    const trimmed = (value ?? '').trim()
    if (trimmed.length > max) return { error: `That text is too long. Keep it under ${max} characters.` }
    settings[key] = trimmed || null
  }
  if ('activities' in body) {
    if (!Array.isArray(body.activities) || body.activities.some((a) => typeof a !== 'string'))
      return { error: 'The activities must be a list.' }
    const list = [...new Set((body.activities as string[]).map((a) => a.trim()).filter(Boolean))]
    if (list.length > MAX_ACTIVITIES) return { error: `List up to ${MAX_ACTIVITIES} activities.` }
    if (list.some((a) => a.length > ACTIVITY_MAX))
      return { error: `Keep each activity under ${ACTIVITY_MAX} characters.` }
    settings.activities = list
  }
  return { settings }
}
