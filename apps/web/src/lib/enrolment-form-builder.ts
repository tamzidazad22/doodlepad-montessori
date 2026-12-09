// Pure form-builder logic for the public enrollment form: the catalog of core questions every
// application asks, the school's edits to them, and custom question sets.
// Shared by the builder, the public form, the submit API, the settings server and unit tests.
import type { ApplicationInput } from '@/lib/enrolment'

export type CoreQuestionType =
  | 'text'
  | 'textarea'
  | 'email'
  | 'phone'
  | 'date'
  | 'photo'
  | 'yes_no'
  | 'choice'
  | 'checkbox'
  | 'people'
  | 'activities'
  | 'signature'

export type CoreQuestion = {
  id: string
  label: string
  description?: string
  type: CoreQuestionType
  required: boolean
  /** Whether a school may change the field's required or included state. */
  locked?: boolean
}

export type CoreQuestionSection = {
  id: 'guardian' | 'child' | 'health' | 'contacts' | 'activities' | 'agreements'
  title: string
  questions: CoreQuestion[]
}

export type CoreFieldOverride = { label?: string; description?: string; required?: boolean; enabled?: boolean }

export type QuestionSet = { id: string; title: string }

export type CustomSection = { id: string; title: string; description?: string; enabled?: boolean }

export type EnrolmentFormBuilderSettings = {
  core_fields?: Record<string, CoreFieldOverride>
  second_guardian_enabled?: boolean
  question_sets?: QuestionSet[]
  excluded_sections?: string[]
  custom_sections?: CustomSection[]
}

/**
 * The questions built into every application, in the order the public form asks them. Locked
 * questions keep the invariants the submit API and approval rely on (who to invite, who the child
 * is, emergency care when collected, someone to call when collected, payment preference, and
 * the signed agreements).
 */
export const CORE_QUESTION_SECTIONS: CoreQuestionSection[] = [
  {
    id: 'guardian',
    title: 'About you',
    questions: [
      { id: 'parent_name', label: 'Full name', type: 'text', required: true, locked: true },
      { id: 'parent_relationship', label: 'Relationship to your child', type: 'text', required: false },
      {
        id: 'parent_email',
        label: 'Email',
        description: 'We will send your invitation to join here once you are approved.',
        type: 'email',
        required: true,
        locked: true,
      },
      { id: 'parent_phone', label: 'Mobile phone', type: 'phone', required: true },
      { id: 'home_address', label: 'Home address', type: 'text', required: false },
      { id: 'work_address', label: 'Work address', type: 'text', required: false },
      { id: 'languages_at_home', label: 'Languages spoken at home', type: 'text', required: false },
      // Asked only when the family adds a second guardian, and only if the school allows one.
      { id: 'second_guardian_name', label: 'Second guardian full name', type: 'text', required: true, locked: true },
      { id: 'second_guardian_relationship', label: 'Second guardian relationship to your child', type: 'text', required: false },
      { id: 'second_guardian_email', label: 'Second guardian email', type: 'email', required: true, locked: true },
      { id: 'second_guardian_phone', label: 'Second guardian mobile phone', type: 'phone', required: false },
    ],
  },
  {
    id: 'child',
    title: 'Your child',
    questions: [
      { id: 'child_first_name', label: 'First name', type: 'text', required: true, locked: true },
      { id: 'child_last_name', label: 'Last name', type: 'text', required: true, locked: true },
      { id: 'child_preferred_name', label: 'Name they like to be called', type: 'text', required: false },
      { id: 'child_date_of_birth', label: 'Birthday', type: 'date', required: true, locked: true },
      { id: 'child_gender', label: 'Gender', type: 'text', required: false },
      { id: 'child_start_date', label: 'Hoped-for start date', type: 'date', required: false },
      { id: 'child_previous_school', label: 'Previous school or care', type: 'text', required: false },
      { id: 'child_photo', label: 'Picture', type: 'photo', required: false },
    ],
  },
  {
    id: 'health',
    title: 'Health and care',
    questions: [
      {
        id: 'child_allergies',
        label: 'Allergies',
        description: 'Food, medication or environmental allergies, and what staff should do.',
        type: 'textarea',
        required: false,
      },
      // Always answered: the form starts on "No".
      {
        id: 'child_carries_epipen',
        label: 'Does your child carry an epinephrine auto-injector?',
        type: 'yes_no',
        required: true,
        locked: true,
      },
      { id: 'child_epipen_location', label: 'Where is it kept?', type: 'text', required: false },
      { id: 'child_medical_conditions', label: 'Ongoing medical conditions', type: 'textarea', required: false },
      {
        id: 'child_daytime_medication',
        label: 'Medication needed during the school day',
        description: 'Name, dose and time of day.',
        type: 'textarea',
        required: false,
      },
      { id: 'child_dietary_needs', label: 'Dietary needs', type: 'textarea', required: false },
      {
        id: 'child_cultural_notes',
        label: 'Religious or cultural needs',
        description: 'For example prayer times or holidays.',
        type: 'textarea',
        required: false,
      },
      {
        id: 'child_emergency_care_ok',
        label: 'If we cannot reach you, may staff arrange emergency medical care?',
        type: 'yes_no',
        required: true,
        locked: true,
      },
    ],
  },
  {
    id: 'contacts',
    title: 'People we can call',
    questions: [
      {
        id: 'emergency_contacts',
        label: 'Emergency contacts',
        description: 'Someone other than the guardians above who can be reached during the day.',
        type: 'people',
        required: true,
        locked: true,
      },
      {
        id: 'pickup_people',
        label: 'Who can collect your child',
        description:
          'Anyone besides you and your second guardian. Staff will only hand your child to the people listed.',
        type: 'people',
        required: false,
      },
      { id: 'doctor_name', label: 'Doctor or clinic', type: 'text', required: false },
      { id: 'doctor_phone', label: 'Doctor phone', type: 'phone', required: false },
    ],
  },
  {
    id: 'activities',
    title: 'Activities',
    questions: [
      // Consent is a choice per activity, so it is never required.
      {
        id: 'child_consented_activities',
        label: 'I am happy for my child to take part in',
        type: 'activities',
        required: false,
        locked: true,
      },
    ],
  },
  {
    id: 'agreements',
    title: 'Fees, agreements and signature',
    questions: [
      { id: 'payment_method', label: 'Preferred payment method', type: 'choice', required: true, locked: true },
      { id: 'payment_split', label: 'Split payments between both guardians', type: 'checkbox', required: false, locked: true },
      { id: 'payment_split_notes', label: 'How should it be split?', type: 'textarea', required: false },
      // Always answered: the form starts on "No".
      { id: 'subsidy', label: 'Does a government subsidy or assistance apply?', type: 'yes_no', required: true, locked: true },
      { id: 'subsidy_reference', label: 'Reference number', type: 'text', required: false },
      { id: 'siblings_at_school', label: 'Brothers or sisters already at the school', type: 'text', required: false },
      { id: 'ack_program_details', label: 'I have read the program details.', type: 'checkbox', required: true, locked: true },
      { id: 'ack_waiver', label: 'I accept the liability waiver.', type: 'checkbox', required: true, locked: true },
      { id: 'ack_terms', label: 'I accept the terms.', type: 'checkbox', required: true, locked: true },
      { id: 'ack_handbook', label: 'I have read the school handbook.', type: 'checkbox', required: true, locked: true },
      {
        id: 'signed_name',
        label: 'Type your full name to sign',
        description: 'I confirm this information is accurate and I will tell the school if it changes.',
        type: 'signature',
        required: true,
        locked: true,
      },
    ],
  },
]

export const EXCLUDABLE_CORE_SECTION_IDS: ReadonlySet<string> = new Set(['health', 'contacts', 'activities'])

const CORE_SECTION_IDS = new Set<string>(CORE_QUESTION_SECTIONS.map(({ id }) => id))
const CORE_QUESTIONS = new Map(
  CORE_QUESTION_SECTIONS.flatMap((section) =>
    section.questions.map((question) => [question.id, { question, sectionId: section.id }] as const),
  ),
)

export const CORE_LABEL_MAX = 160
export const CORE_DESCRIPTION_MAX = 400
export const MAX_QUESTION_SETS = 12
export const QUESTION_SET_TITLE_MAX = 80
export const CUSTOM_SECTION_TITLE_MAX = 80
export const CUSTOM_SECTION_DESCRIPTION_MAX = 400

/** A core question as the public form should show it, after the school's edits. */
export type ResolvedCoreField = {
  label: string
  description?: string
  required: boolean
  locked: boolean
  enabled: boolean
}

export type ResolvedCoreFields = Record<string, ResolvedCoreField>

const trimmed = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

const slug = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')

/**
 * Cleans a form-builder edit. Only the keys that were sent come back, so a partial save never
 * wipes other settings. Unknown questions are dropped, and locked questions keep their required
 * state whatever the edit says.
 */
export function validateFormBuilder(raw: unknown): EnrolmentFormBuilderSettings {
  const body = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>
  const result: EnrolmentFormBuilderSettings = {}

  if ('core_fields' in body) {
    const core: Record<string, CoreFieldOverride> = {}
    const fields = body.core_fields
    if (fields && typeof fields === 'object' && !Array.isArray(fields)) {
      for (const [id, value] of Object.entries(fields as Record<string, unknown>)) {
        const question = CORE_QUESTIONS.get(id)?.question
        if (!question || !value || typeof value !== 'object') continue
        const edit = value as Record<string, unknown>
        const override: CoreFieldOverride = {}
        const label = trimmed(edit.label, CORE_LABEL_MAX)
        if (label && label !== question.label) override.label = label
        const description = trimmed(edit.description, CORE_DESCRIPTION_MAX)
        if (description && description !== question.description) override.description = description
        if (!question.locked && typeof edit.required === 'boolean' && edit.required !== question.required)
          override.required = edit.required
        if (!question.locked && edit.enabled === false) override.enabled = false
        if (Object.keys(override).length) core[id] = override
      }
    }
    result.core_fields = core
  }

  if (typeof body.second_guardian_enabled === 'boolean')
    result.second_guardian_enabled = body.second_guardian_enabled

  if ('excluded_sections' in body) {
    const ids: unknown[] = Array.isArray(body.excluded_sections) ? body.excluded_sections : []
    result.excluded_sections = [...new Set(ids.filter((id): id is string =>
      typeof id === 'string' && EXCLUDABLE_CORE_SECTION_IDS.has(id),
    ))]
  }

  if ('custom_sections' in body) {
    const sections: CustomSection[] = []
    const seen = new Set(CORE_SECTION_IDS)
    for (const item of Array.isArray(body.custom_sections) ? body.custom_sections : []) {
      if (!item || typeof item !== 'object') continue
      const section = item as Record<string, unknown>
      const id = slug(trimmed(section.id, 64))
      const title = trimmed(section.title, CUSTOM_SECTION_TITLE_MAX)
      if (!id || !title || seen.has(id)) continue
      seen.add(id)
      const description = trimmed(section.description, CUSTOM_SECTION_DESCRIPTION_MAX)
      sections.push({
        id,
        title,
        ...(description ? { description } : {}),
        ...(section.enabled === false ? { enabled: false } : {}),
      })
    }
    result.custom_sections = sections
  }

  if ('question_sets' in body) {
    const sets: QuestionSet[] = []
    const seen = new Set<string>()
    for (const item of Array.isArray(body.question_sets) ? body.question_sets : []) {
      if (!item || typeof item !== 'object') continue
      const set = item as Record<string, unknown>
      const title = trimmed(set.title, QUESTION_SET_TITLE_MAX)
      if (!title) continue
      let id = slug(trimmed(set.id, 64)) || slug(title).slice(0, 40) || 'set'
      if (seen.has(id)) {
        let n = 2
        while (seen.has(`${id}-${n}`)) n += 1
        id = `${id}-${n}`
      }
      seen.add(id)
      sets.push({ id, title })
      if (sets.length >= MAX_QUESTION_SETS) break
    }
    result.question_sets = sets
  }

  return result
}

/** The settings every school starts with: the built-in wording, and a second guardian allowed. */
export function normalizeFormBuilder(raw: unknown): Required<EnrolmentFormBuilderSettings> {
  const clean = validateFormBuilder(raw)
  return {
    core_fields: clean.core_fields ?? {},
    second_guardian_enabled: clean.second_guardian_enabled ?? true,
    question_sets: clean.question_sets ?? [],
    excluded_sections: clean.excluded_sections ?? [],
    custom_sections: clean.custom_sections ?? [],
  }
}

/** Applies a partial edit on top of saved settings. Keys left out of the edit are kept. */
export function mergeFormBuilder(
  existing: EnrolmentFormBuilderSettings | undefined,
  edit: unknown,
): Required<EnrolmentFormBuilderSettings> {
  return normalizeFormBuilder({ ...normalizeFormBuilder(existing), ...validateFormBuilder(edit) })
}

/** Whether the public form offers a second guardian. Schools that never chose keep offering it. */
export function isSecondGuardianEnabled(builder: EnrolmentFormBuilderSettings | undefined | null) {
  return builder?.second_guardian_enabled !== false
}

/** Unknown section assignments fall back to the general intake or their legacy question set. */
export function isFormSectionEnabled(
  builder: EnrolmentFormBuilderSettings | undefined | null,
  sectionId: string,
): boolean {
  if (CORE_SECTION_IDS.has(sectionId)) {
    return !EXCLUDABLE_CORE_SECTION_IDS.has(sectionId) || !builder?.excluded_sections?.includes(sectionId)
  }
  return builder?.custom_sections?.find(({ id }) => id === sectionId)?.enabled !== false
}

export function getVisibleCustomQuestions<Q extends { section_id?: string }>(
  questions: Q[],
  builder: EnrolmentFormBuilderSettings | undefined | null,
): Q[] {
  return questions.filter(({ section_id }) => !section_id || isFormSectionEnabled(builder, section_id))
}

/** Every core question with the school's label, helper text and required edits applied. */
export function resolveCoreFields(builder: EnrolmentFormBuilderSettings | undefined | null): ResolvedCoreFields {
  const settings = normalizeFormBuilder(builder)
  const resolved: ResolvedCoreFields = {}
  for (const [id, { question, sectionId }] of CORE_QUESTIONS) {
    const edit = settings.core_fields[id] ?? {}
    resolved[id] = {
      label: edit.label ?? question.label,
      description: edit.description ?? question.description,
      required: question.locked ? question.required : (edit.required ?? question.required),
      locked: question.locked === true,
      enabled: isFormSectionEnabled(settings, sectionId) && edit.enabled !== false,
    }
  }
  return resolved
}

export type QuestionGroup<Q> = { id: string | null; title: string | null; questions: Q[] }

/**
 * Custom questions grouped for the public form: questions without a known set first (shown as the
 * school's intake questions), then each set in the school's order. Empty groups are left out.
 */
export function groupQuestionsBySet<Q extends { set_id?: string }>(
  questions: Q[],
  sets: QuestionSet[] = [],
): QuestionGroup<Q>[] {
  const known = new Set(sets.map((s) => s.id))
  const groups: QuestionGroup<Q>[] = [
    { id: null, title: null, questions: questions.filter((q) => !q.set_id || !known.has(q.set_id)) },
    ...sets.map((set) => ({
      id: set.id,
      title: set.title,
      questions: questions.filter((q) => q.set_id === set.id),
    })),
  ]
  return groups.filter((g) => g.questions.length > 0)
}

// ---------------------------------------------------------------------------
// Storage: the form-builder settings live inside school_enrolment_settings.custom_questions (JSONB)
// as one reserved entry with no label, so no new column is needed and older readers, which drop
// entries without a label, simply ignore it.
// ---------------------------------------------------------------------------

export const FORM_BUILDER_STORAGE_ID = '__form_builder'

const isStorageEntry = (item: unknown): item is { id: string; form_builder: unknown } =>
  !!item &&
  typeof item === 'object' &&
  (item as Record<string, unknown>).id === FORM_BUILDER_STORAGE_ID &&
  'form_builder' in (item as Record<string, unknown>)

/** Splits a stored custom_questions value into the questions and the form-builder settings. */
export function unpackStoredQuestions(stored: unknown): {
  questions: unknown[]
  formBuilder: Required<EnrolmentFormBuilderSettings>
} {
  const list = Array.isArray(stored) ? stored : []
  const entry = list.find(isStorageEntry)
  return {
    questions: list.filter((item) => !isStorageEntry(item)),
    formBuilder: normalizeFormBuilder(entry?.form_builder),
  }
}

/** Joins questions and form-builder settings back into one custom_questions value for storage. */
export function packStoredQuestions(
  questions: unknown[],
  formBuilder: EnrolmentFormBuilderSettings,
): unknown[] {
  return [
    ...questions.filter((item) => !isStorageEntry(item)),
    { id: FORM_BUILDER_STORAGE_ID, form_builder: normalizeFormBuilder(formBuilder) },
  ]
}

// ---------------------------------------------------------------------------
// Submission checks for questions a school has made required.
// ---------------------------------------------------------------------------

const blank = (value: string | null | undefined) => !value || !value.trim()

/**
 * Checks a cleaned application against the questions the school has made required. Locked
 * questions are already enforced by parseApplication. `childPhotos[i]` says whether child i
 * came with a photo. Returns a message the parent can act on, or null.
 */
export function checkRequiredCoreFields(
  application: ApplicationInput,
  fields: ResolvedCoreFields,
  childPhotos: boolean[] = [],
): string | null {
  const needs = (id: string) =>
    fields[id]?.required === true && fields[id]?.locked === false && fields[id]?.enabled !== false
  const missing = (id: string) => `Please answer “${fields[id].label}”.`

  const family: [string, string | null | undefined][] = [
    ['parent_relationship', application.details.parent_relationship],
    ['parent_phone', application.parent_phone],
    ['home_address', application.home_address],
    ['work_address', application.work_address],
    ['languages_at_home', application.details.languages_at_home],
    ['doctor_name', application.details.doctor_name],
    ['doctor_phone', application.details.doctor_phone],
    ['siblings_at_school', application.details.siblings_at_school],
  ]
  for (const [id, value] of family) if (needs(id) && blank(value)) return missing(id)

  const second = application.second_guardian
  if (second) {
    if (needs('second_guardian_relationship') && blank(second.relationship))
      return missing('second_guardian_relationship')
    if (needs('second_guardian_phone') && blank(second.phone)) return missing('second_guardian_phone')
  }

  if (needs('pickup_people') && !application.details.pickup_people.length) return missing('pickup_people')
  if (application.payment_split && needs('payment_split_notes') && blank(application.payment_split_notes))
    return missing('payment_split_notes')
  if (application.details.subsidy && needs('subsidy_reference') && blank(application.details.subsidy_reference))
    return missing('subsidy_reference')

  for (const [index, child] of application.children.entries()) {
    const forChild = (id: string) => `Child ${index + 1}: please answer “${fields[id].label}”.`
    const answers: [string, string | null | undefined][] = [
      ['child_preferred_name', child.preferred_name],
      ['child_gender', child.gender],
      ['child_start_date', child.start_date],
      ['child_previous_school', child.previous_school],
      ['child_allergies', child.allergies],
      ['child_medical_conditions', child.medical_conditions],
      ['child_daytime_medication', child.daytime_medication],
      ['child_dietary_needs', child.dietary_needs],
      ['child_cultural_notes', child.cultural_notes],
    ]
    for (const [id, value] of answers) if (needs(id) && blank(value)) return forChild(id)
    if (child.carries_epipen && needs('child_epipen_location') && blank(child.epipen_location))
      return forChild('child_epipen_location')
    if (needs('child_photo') && !childPhotos[index]) return forChild('child_photo')
  }

  return null
}
