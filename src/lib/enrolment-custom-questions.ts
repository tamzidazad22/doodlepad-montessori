// Pure domain logic for custom enrollment questions and auto-packet settings.
// Shared by the question builder, public enrollment form, review screen, and unit tests.
import type { EnrolmentFormBuilderSettings } from '@/lib/enrolment-form-builder'

export type QuestionType = 'text' | 'textarea' | 'select' | 'checkbox'

export type EnrolmentQuestion = {
  id: string
  label: string
  description?: string
  type: QuestionType
  options?: string[]
  required: boolean
  /** The custom question set this question belongs to; absent means the general intake questions. */
  set_id?: string
  /** The assigned core or custom section. Takes precedence over the legacy set. */
  section_id?: string
}

export type SchoolEnrolmentSettings = {
  school_id: string
  custom_questions: EnrolmentQuestion[]
  auto_packet_templates: string[]
  auto_assign_packet_on_approval: boolean
  /** Core question edits, section visibility, and custom sections. */
  form_builder?: EnrolmentFormBuilderSettings
}

export const DEFAULT_AUTO_PACKET_TEMPLATES = [
  'medical-emergency',
  'field-trip-waiver',
  'media-release',
]

/** Standard starter intake questions for microschools to add in one click. */
export const STARTER_INTAKE_QUESTIONS: EnrolmentQuestion[] = [
  {
    id: 'dietary-restrictions',
    label: 'Dietary restrictions or food allergies',
    description: 'Please list any specific dietary needs, allergies, or restrictions.',
    type: 'textarea',
    required: false,
  },
  {
    id: 'previous-schooling',
    label: 'Previous schooling or pod experience',
    description: 'Tell us about your child’s prior learning environment, preschool, or homeschool pod.',
    type: 'textarea',
    required: false,
  },
  {
    id: 'potty-training-status',
    label: 'Potty training status',
    description: 'Is your child independently potty trained?',
    type: 'select',
    options: ['Fully independent', 'Needs occasional reminders', 'In progress / requires assistance'],
    required: true,
  },
  {
    id: 'referral-source',
    label: 'How did you hear about us?',
    description: 'Word of mouth, social media, neighborhood flyer, or community referral.',
    type: 'select',
    options: ['Word of mouth / Friend', 'Social media', 'Community flyer / Event', 'Search engine', 'Other'],
    required: false,
  },
  {
    id: 'emergency-hospital-preference',
    label: 'Emergency hospital preference',
    description: 'Preferred hospital or emergency medical care facility in case of acute emergency.',
    type: 'text',
    required: false,
  },
]

export function defaultEnrolmentSettings(schoolId: string): SchoolEnrolmentSettings {
  return {
    school_id: schoolId,
    custom_questions: [],
    auto_packet_templates: [...DEFAULT_AUTO_PACKET_TEMPLATES],
    auto_assign_packet_on_approval: true,
  }
}

const VALID_TYPES: readonly QuestionType[] = ['text', 'textarea', 'select', 'checkbox']
// Reserved for the form-builder settings stored alongside the questions (see enrolment-form-builder).
const RESERVED_IDS = new Set(['__form_builder'])

export function validateEnrolmentQuestions(data: unknown): EnrolmentQuestion[] {
  if (!Array.isArray(data)) return []

  const questions: EnrolmentQuestion[] = []
  const seenIds = new Set<string>()

  for (const item of data) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    const label = typeof raw.label === 'string' ? raw.label.trim() : ''
    if (!label) continue

    let id = typeof raw.id === 'string' ? raw.id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-') : ''
    if (!id || seenIds.has(id) || RESERVED_IDS.has(id)) {
      const base = label.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 32) || 'q'
      id = `${base}-${Math.random().toString(36).slice(2, 7)}`
    }
    seenIds.add(id)

    const typeStr = typeof raw.type === 'string' ? raw.type.trim().toLowerCase() : 'text'
    const type: QuestionType = VALID_TYPES.includes(typeStr as QuestionType)
      ? (typeStr as QuestionType)
      : 'text'

    const description =
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : undefined

    const required = raw.required === true

    let options: string[] | undefined = undefined
    if (type === 'select') {
      if (Array.isArray(raw.options)) {
        options = raw.options
          .map((opt) => (typeof opt === 'string' ? opt.trim() : ''))
          .filter(Boolean)
      } else if (typeof raw.options === 'string') {
        options = raw.options
          .split('\n')
          .map((opt) => opt.trim())
          .filter(Boolean)
      } else {
        options = []
      }
    }

    const setId =
      typeof raw.set_id === 'string'
        ? raw.set_id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 64)
        : ''
    const sectionId =
      typeof raw.section_id === 'string'
        ? raw.section_id.trim().slice(0, 64).toLowerCase()
          .replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
        : ''

    questions.push({
      id,
      label,
      description,
      type,
      options,
      required,
      ...(setId ? { set_id: setId } : {}),
      ...(sectionId ? { section_id: sectionId } : {}),
    })
  }

  return questions
}

export function validateCustomAnswers(
  questions: EnrolmentQuestion[],
  answers: Record<string, unknown> = {},
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {}

  for (const q of questions) {
    const value = answers ? answers[q.id] : undefined

    if (q.required) {
      if (q.type === 'checkbox') {
        const isTrue = value === true || value === 'true' || value === 'yes'
        if (!isTrue) {
          errors[q.id] = `${q.label} is required.`
        }
      } else if (q.type === 'select') {
        if (value == null || (typeof value === 'string' && !value.trim())) {
          errors[q.id] = `Please select an option for ${q.label}.`
        } else if (
          typeof value === 'string' &&
          q.options &&
          q.options.length > 0 &&
          !q.options.includes(value.trim())
        ) {
          errors[q.id] = `Please select a valid option for ${q.label}.`
        }
      } else {
        if (value == null || (typeof value === 'string' && !value.trim())) {
          errors[q.id] = `${q.label} is required.`
        }
      }
    } else {
      if (
        q.type === 'select' &&
        typeof value === 'string' &&
        value.trim() &&
        q.options &&
        q.options.length > 0
      ) {
        if (!q.options.includes(value.trim())) {
          errors[q.id] = `Please select a valid option for ${q.label}.`
        }
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  }
}

export function formatCustomAnswersSummary(
  questions: EnrolmentQuestion[],
  answers: Record<string, unknown> = {},
): Array<{ label: string; answer: string }> {
  return questions.map((q) => {
    const value = answers ? answers[q.id] : undefined
    let answer = 'Not answered'

    if (q.type === 'checkbox') {
      if (value === true || value === 'true' || value === 'yes') {
        answer = 'Yes'
      } else if (value === false || value === 'false' || value === 'no') {
        answer = 'No'
      } else {
        answer = 'No'
      }
    } else if (typeof value === 'boolean') {
      answer = value ? 'Yes' : 'No'
    } else if (Array.isArray(value)) {
      answer = value.join(', ') || 'Not answered'
    } else if (typeof value === 'string') {
      answer = value.trim() || 'Not answered'
    } else if (value != null) {
      answer = String(value)
    }

    return {
      label: q.label,
      answer,
    }
  })
}

// ---------------------------------------------------------------------------
// In-Memory Fallback Stores for Offline / Testing / Schema-unmigrated DBs
// ---------------------------------------------------------------------------

const inMemorySettings = new Map<string, SchoolEnrolmentSettings>()
const inMemoryAnswers = new Map<string, Record<string, unknown>>()

export function getInMemoryEnrolmentSettings(schoolId: string): SchoolEnrolmentSettings {
  if (inMemorySettings.has(schoolId)) {
    return JSON.parse(JSON.stringify(inMemorySettings.get(schoolId)!))
  }
  return defaultEnrolmentSettings(schoolId)
}

export function saveInMemoryEnrolmentSettings(
  schoolId: string,
  settings: Partial<SchoolEnrolmentSettings>,
): SchoolEnrolmentSettings {
  const current = getInMemoryEnrolmentSettings(schoolId)
  const updated: SchoolEnrolmentSettings = {
    ...current,
    ...settings,
    school_id: schoolId,
    custom_questions: settings.custom_questions
      ? validateEnrolmentQuestions(settings.custom_questions)
      : current.custom_questions,
    auto_packet_templates: settings.auto_packet_templates
      ? [...settings.auto_packet_templates]
      : current.auto_packet_templates,
    auto_assign_packet_on_approval:
      typeof settings.auto_assign_packet_on_approval === 'boolean'
        ? settings.auto_assign_packet_on_approval
        : current.auto_assign_packet_on_approval,
  }
  inMemorySettings.set(schoolId, updated)
  return JSON.parse(JSON.stringify(updated))
}

export function getInMemoryCustomAnswers(applicationId: string): Record<string, unknown> {
  return inMemoryAnswers.get(applicationId) ? { ...inMemoryAnswers.get(applicationId)! } : {}
}

export function saveInMemoryCustomAnswers(
  applicationId: string,
  answers: Record<string, unknown>,
): Record<string, unknown> {
  const existing = inMemoryAnswers.get(applicationId) || {}
  const merged = { ...existing, ...answers }
  inMemoryAnswers.set(applicationId, merged)
  return { ...merged }
}

export function resetInMemoryEnrolmentStore(): void {
  inMemorySettings.clear()
  inMemoryAnswers.clear()
}
