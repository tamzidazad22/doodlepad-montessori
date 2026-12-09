import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  type EnrolmentQuestion,
  type SchoolEnrolmentSettings,
  defaultEnrolmentSettings,
  getInMemoryEnrolmentSettings,
  saveInMemoryEnrolmentSettings,
  validateEnrolmentQuestions,
} from '@/lib/enrolment-custom-questions'
import {
  type EnrolmentFormBuilderSettings,
  mergeFormBuilder,
  normalizeFormBuilder,
  packStoredQuestions,
  unpackStoredQuestions,
} from '@/lib/enrolment-form-builder'

const COLUMNS = 'school_id,custom_questions,auto_packet_templates,auto_assign_packet_on_approval'

/** Questions keep their set only while that set still exists. */
function withKnownSets(questions: EnrolmentQuestion[], builder: EnrolmentFormBuilderSettings) {
  const sets = new Set((builder.question_sets ?? []).map((s) => s.id))
  return questions.map(({ set_id, ...question }) =>
    set_id && sets.has(set_id) ? { ...question, set_id } : question,
  )
}

/** Settings as they are read from memory, with the form builder always filled in. */
function fromMemory(schoolId: string): SchoolEnrolmentSettings {
  const settings = getInMemoryEnrolmentSettings(schoolId)
  return { ...settings, form_builder: normalizeFormBuilder(settings.form_builder) }
}

export async function getSchoolEnrolmentSettings(
  admin: SupabaseClient,
  schoolId: string,
): Promise<SchoolEnrolmentSettings> {
  const { data, error } = await admin
    .from('school_enrolment_settings')
    .select(COLUMNS)
    .eq('school_id', schoolId)
    .maybeSingle()

  if (error || !data) {
    return fromMemory(schoolId)
  }

  const stored = unpackStoredQuestions(data.custom_questions)
  return {
    school_id: schoolId,
    custom_questions: withKnownSets(validateEnrolmentQuestions(stored.questions), stored.formBuilder),
    auto_packet_templates: Array.isArray(data.auto_packet_templates)
      ? data.auto_packet_templates
      : defaultEnrolmentSettings(schoolId).auto_packet_templates,
    auto_assign_packet_on_approval:
      typeof data.auto_assign_packet_on_approval === 'boolean'
        ? data.auto_assign_packet_on_approval
        : true,
    form_builder: stored.formBuilder,
  }
}

export async function updateSchoolEnrolmentSettings(
  admin: SupabaseClient,
  schoolId: string,
  updates: Partial<SchoolEnrolmentSettings>,
): Promise<SchoolEnrolmentSettings> {
  const existing = await getSchoolEnrolmentSettings(admin, schoolId)

  // Only the form-builder keys that were sent change; the rest are kept as saved.
  const formBuilder =
    updates.form_builder !== undefined
      ? mergeFormBuilder(existing.form_builder, updates.form_builder)
      : normalizeFormBuilder(existing.form_builder)

  const sanitizedQuestions = withKnownSets(
    updates.custom_questions !== undefined
      ? validateEnrolmentQuestions(updates.custom_questions)
      : existing.custom_questions,
    formBuilder,
  )

  const autoPacketTemplates = updates.auto_packet_templates !== undefined
    ? [...updates.auto_packet_templates]
    : existing.auto_packet_templates

  const autoAssign =
    typeof updates.auto_assign_packet_on_approval === 'boolean'
      ? updates.auto_assign_packet_on_approval
      : existing.auto_assign_packet_on_approval

  // Always update in-memory store as reliable fallback
  saveInMemoryEnrolmentSettings(schoolId, {
    custom_questions: sanitizedQuestions,
    auto_packet_templates: autoPacketTemplates,
    auto_assign_packet_on_approval: autoAssign,
    form_builder: formBuilder,
  })

  // The form-builder settings are stored inside custom_questions, so no extra column is needed.
  const payload = {
    school_id: schoolId,
    custom_questions: packStoredQuestions(sanitizedQuestions, formBuilder),
    auto_packet_templates: autoPacketTemplates,
    auto_assign_packet_on_approval: autoAssign,
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await admin
    .from('school_enrolment_settings')
    .upsert(payload, { onConflict: 'school_id' })
    .select(COLUMNS)
    .maybeSingle()

  if (error) {
    return fromMemory(schoolId)
  }

  const stored = data ? unpackStoredQuestions(data.custom_questions) : null
  const savedBuilder = stored?.formBuilder ?? formBuilder
  return {
    school_id: schoolId,
    custom_questions: stored
      ? withKnownSets(validateEnrolmentQuestions(stored.questions), savedBuilder)
      : sanitizedQuestions,
    auto_packet_templates: Array.isArray(data?.auto_packet_templates)
      ? data.auto_packet_templates
      : autoPacketTemplates,
    auto_assign_packet_on_approval:
      typeof data?.auto_assign_packet_on_approval === 'boolean'
        ? data.auto_assign_packet_on_approval
        : autoAssign,
    form_builder: savedBuilder,
  }
}
