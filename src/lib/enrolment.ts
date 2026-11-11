// Pure enrolment logic shared by the public form, the submit API, the review screen and tests.
import { EMAIL_PATTERN } from '@/lib/families'

export const MAX_CHILDREN_PER_APPLICATION = 6
export const PAYMENT_METHODS = ['debit', 'credit', 'wire'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  debit: 'Debit card',
  credit: 'Credit card',
  wire: 'Wire transfer',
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
}

export type Guardian = { name: string; email: string; phone: string | null }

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

/** Whole years between a birthday and today, or null when the date is not a real past date. */
export function ageFromBirthday(dob: string, now = new Date()) {
  if (!DATE.test(dob)) return null
  const born = new Date(`${dob}T00:00:00Z`)
  if (Number.isNaN(born.getTime()) || born.toISOString().slice(0, 10) !== dob) return null
  let age = now.getUTCFullYear() - born.getUTCFullYear()
  const beforeBirthday =
    now.getUTCMonth() < born.getUTCMonth() ||
    (now.getUTCMonth() === born.getUTCMonth() && now.getUTCDate() < born.getUTCDate())
  if (beforeBirthday) age -= 1
  return age >= 0 ? age : null
}

function parseGuardian(raw: unknown): { guardian: Guardian | null } | { error: string } {
  if (!raw || typeof raw !== 'object') return { guardian: null }
  const body = raw as Record<string, unknown>
  const name = text(body.name, 120)
  const email = cleanEmail(body.email)
  const phone = optional(body.phone, 40)
  if (!name && !email && !phone) return { guardian: null }
  if (!name) return { error: 'Enter the second parent’s name, or clear their details.' }
  if (!EMAIL_PATTERN.test(email) || email.length > 254)
    return { error: 'Enter a valid email for the second parent, or clear their details.' }
  return { guardian: { name, email, phone } }
}

function parseChild(
  raw: unknown,
  position: number,
  activities: string[],
  now: Date,
): { child: ChildApplication } | { error: string } {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const label = `Child ${position}`
  const first = text(body.first_name, 60)
  const last = text(body.last_name, 60)
  if (!first || !last) return { error: `${label}: enter their first and last name.` }
  const dob = text(body.date_of_birth, 10)
  const age = ageFromBirthday(dob, now)
  if (age === null) return { error: `${label}: enter their birthday as a valid date in the past.` }
  if (age > 18) return { error: `${label}: check the birthday, as this child would be over 18.` }
  const picked = Array.isArray(body.consented_activities) ? body.consented_activities : []
  return {
    child: {
      first_name: first,
      last_name: last,
      preferred_name: optional(body.preferred_name, 60),
      date_of_birth: dob,
      allergies: optional(body.allergies, 500),
      cultural_notes: optional(body.cultural_notes, 500),
      // Only activities the school actually offers can be consented to.
      consented_activities: activities.filter((a) => picked.includes(a)),
      photo_path: null,
    },
  }
}

/** Validates a submitted application. Returns the cleaned fields or a message the parent can act on. */
export function parseApplication(
  raw: unknown,
  offeredActivities: string[],
  now = new Date(),
): { application: ApplicationInput } | { error: string } {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>

  const parentName = text(body.parent_name, 120)
  if (!parentName) return { error: 'Enter the parent or guardian’s name.' }
  const email = cleanEmail(body.parent_email)
  if (!EMAIL_PATTERN.test(email) || email.length > 254) return { error: 'Enter a valid email address.' }
  const phone = optional(body.parent_phone, 40)
  if (!phone) return { error: 'Enter a phone number we can reach you on.' }

  const second = parseGuardian(body.second_guardian)
  if ('error' in second) return second
  if (second.guardian && second.guardian.email === email)
    return { error: 'The second parent needs a different email from yours, or leave them out.' }

  const method = body.payment_method
  if (!PAYMENT_METHODS.includes(method as PaymentMethod))
    return { error: 'Choose a preferred payment method.' }
  const split = body.payment_split === true
  const splitNotes = split ? optional(body.payment_split_notes, 500) : null
  if (split && !second.guardian)
    return { error: 'Add the second parent’s details to split payments between parents.' }

  const rawChildren = Array.isArray(body.children) ? body.children : []
  if (!rawChildren.length) return { error: 'Add at least one child.' }
  if (rawChildren.length > MAX_CHILDREN_PER_APPLICATION)
    return { error: `You can apply for up to ${MAX_CHILDREN_PER_APPLICATION} children at once.` }
  const children: ChildApplication[] = []
  for (const [index, child] of rawChildren.entries()) {
    const parsed = parseChild(child, index + 1, offeredActivities, now)
    if ('error' in parsed) return parsed
    children.push(parsed.child)
  }

  if (body.ack_program_details !== true) return { error: 'Please confirm you have read the program details.' }
  if (body.ack_waiver !== true) return { error: 'Please accept the liability waiver.' }
  if (body.ack_terms !== true) return { error: 'Please accept the terms.' }
  const signedName = text(body.signed_name, 120)
  if (!signedName) return { error: 'Type your full name to sign the waiver and terms.' }

  return {
    application: {
      parent_name: parentName,
      parent_email: email,
      parent_phone: phone,
      home_address: optional(body.home_address, 300),
      work_address: optional(body.work_address, 300),
      second_guardian: second.guardian,
      payment_method: method as PaymentMethod,
      payment_split: split,
      payment_split_notes: splitNotes,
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

export type ApplicationStatus = 'pending' | 'approved' | 'rejected'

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
  children: ChildApplication[]
  acknowledgements: { signed_name?: string }
  review_note: string | null
  reviewed_at: string | null
  family_id: string | null
  created_at: string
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
