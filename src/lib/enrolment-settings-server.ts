import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  type SchoolEnrolmentSettings,
  defaultEnrolmentSettings,
  getInMemoryEnrolmentSettings,
  saveInMemoryEnrolmentSettings,
  validateEnrolmentQuestions,
} from '@/lib/enrolment-custom-questions'

const MISSING_TABLE = new Set(['42P01', 'PGRST205'])

export async function getSchoolEnrolmentSettings(
  admin: SupabaseClient,
  schoolId: string,
): Promise<SchoolEnrolmentSettings> {
  const { data, error } = await admin
    .from('school_enrolment_settings')
    .select('school_id,custom_questions,auto_packet_templates,auto_assign_packet_on_approval')
    .eq('school_id', schoolId)
    .maybeSingle()

  if (error) {
    return getInMemoryEnrolmentSettings(schoolId)
  }

  if (!data) {
    return getInMemoryEnrolmentSettings(schoolId)
  }

  return {
    school_id: schoolId,
    custom_questions: validateEnrolmentQuestions(data.custom_questions),
    auto_packet_templates: Array.isArray(data.auto_packet_templates)
      ? data.auto_packet_templates
      : defaultEnrolmentSettings(schoolId).auto_packet_templates,
    auto_assign_packet_on_approval:
      typeof data.auto_assign_packet_on_approval === 'boolean'
        ? data.auto_assign_packet_on_approval
        : true,
  }
}

export async function updateSchoolEnrolmentSettings(
  admin: SupabaseClient,
  schoolId: string,
  updates: Partial<SchoolEnrolmentSettings>,
): Promise<SchoolEnrolmentSettings> {
  const existing = await getSchoolEnrolmentSettings(admin, schoolId)

  const sanitizedQuestions = updates.custom_questions !== undefined
    ? validateEnrolmentQuestions(updates.custom_questions)
    : existing.custom_questions

  const autoPacketTemplates = updates.auto_packet_templates !== undefined
    ? [...updates.auto_packet_templates]
    : existing.auto_packet_templates

  const autoAssign =
    typeof updates.auto_assign_packet_on_approval === 'boolean'
      ? updates.auto_assign_packet_on_approval
      : existing.auto_assign_packet_on_approval

  const payload = {
    school_id: schoolId,
    custom_questions: sanitizedQuestions,
    auto_packet_templates: autoPacketTemplates,
    auto_assign_packet_on_approval: autoAssign,
    updated_at: new Date().toISOString(),
  }

  // Always update in-memory store as reliable fallback
  saveInMemoryEnrolmentSettings(schoolId, payload)

  const { data, error } = await admin
    .from('school_enrolment_settings')
    .upsert(payload, { onConflict: 'school_id' })
    .select('school_id,custom_questions,auto_packet_templates,auto_assign_packet_on_approval')
    .maybeSingle()

  if (error) {
    return getInMemoryEnrolmentSettings(schoolId)
  }

  return {
    school_id: schoolId,
    custom_questions: validateEnrolmentQuestions(data?.custom_questions ?? sanitizedQuestions),
    auto_packet_templates: Array.isArray(data?.auto_packet_templates)
      ? data.auto_packet_templates
      : autoPacketTemplates,
    auto_assign_packet_on_approval:
      typeof data?.auto_assign_packet_on_approval === 'boolean'
        ? data.auto_assign_packet_on_approval
        : autoAssign,
  }
}
