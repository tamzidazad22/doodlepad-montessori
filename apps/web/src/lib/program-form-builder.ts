import { z } from 'zod'

const optionalText = z.string().trim().transform((text) => text || undefined).optional()

const customQuestionSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(1),
  description: optionalText,
  type: z.enum(['text', 'textarea', 'select', 'checkbox']),
  required: z.boolean(),
  options: z.array(z.string().trim())
    .transform((options) => [...new Set(options.filter(Boolean))])
    .optional(),
}).refine((question) => question.type !== 'select' || Boolean(question.options?.length), {
  message: 'Add at least one option to each dropdown question.',
})

export type ProgramCustomQuestion = z.infer<typeof customQuestionSchema>

export type ProgramFormConfig = {
  child: { birthdate: boolean; grade: boolean; photo: boolean }
  caregiver: {
    phone: boolean
    relationship: boolean
    secondary_guardian: boolean
    emergency_contact: boolean
  }
  health: { allergies: boolean; medications: boolean; medical_consent: boolean }
  waiver: { enabled: boolean; custom_text?: string }
  deposit: { enabled: boolean; amount: number; description?: string; required: boolean }
  custom_questions: ProgramCustomQuestion[]
}

export const DEFAULT_PROGRAM_FORM_CONFIG: ProgramFormConfig = {
  child: { birthdate: false, grade: false, photo: false },
  caregiver: {
    phone: true,
    relationship: false,
    secondary_guardian: false,
    emergency_contact: false,
  },
  health: { allergies: false, medications: false, medical_consent: false },
  waiver: { enabled: false },
  deposit: { enabled: false, amount: 0, required: false },
  custom_questions: [],
}

export const programFormConfigUpdateSchema = z.object({
  child: z.object({ birthdate: z.boolean(), grade: z.boolean(), photo: z.boolean() }).partial(),
  caregiver: z.object({
    phone: z.boolean(),
    relationship: z.boolean(),
    secondary_guardian: z.boolean(),
    emergency_contact: z.boolean(),
  }).partial(),
  health: z.object({
    allergies: z.boolean(),
    medications: z.boolean(),
    medical_consent: z.boolean(),
  }).partial(),
  waiver: z.object({ enabled: z.boolean(), custom_text: optionalText }).partial(),
  deposit: z.object({
    enabled: z.boolean(),
    amount: z.number().int().min(0).max(2_147_483_647),
    description: optionalText,
    required: z.boolean(),
  }).partial(),
  custom_questions: z.array(customQuestionSchema).refine(
    (questions) => new Set(questions.map((question) => question.id)).size === questions.length,
    { message: 'Custom question IDs must be unique.' },
  ),
}).partial()

export function mergeProgramFormConfig(
  current: ProgramFormConfig,
  update: z.infer<typeof programFormConfigUpdateSchema>,
): ProgramFormConfig {
  return {
    child: { ...current.child, ...update.child },
    caregiver: { ...current.caregiver, ...update.caregiver },
    health: { ...current.health, ...update.health },
    waiver: { ...current.waiver, ...update.waiver },
    deposit: { ...current.deposit, ...update.deposit },
    custom_questions: update.custom_questions ?? current.custom_questions,
  }
}

export function normalizeProgramFormConfig(value: unknown): ProgramFormConfig {
  const result = programFormConfigUpdateSchema.safeParse(value)
  return mergeProgramFormConfig(DEFAULT_PROGRAM_FORM_CONFIG, result.success ? result.data : {})
}
