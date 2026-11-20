import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { mapMissingInfoAnswersToUpdates } from '@/lib/missing-information'

export type MissingInfoApplyResult = {
  success: boolean
  updatedStudent: Record<string, unknown>
  updatedFamily: Record<string, unknown>
  updatedDetails?: Record<string, unknown>
}

/**
 * Applies submitted form answers to backfill missing information into
 * the students, families, and enrolment_applications tables.
 */
export async function applyMissingInfoSubmission(
  admin: SupabaseClient,
  schoolId: string,
  studentId: string,
  answers: Record<string, unknown>,
): Promise<MissingInfoApplyResult> {
  const { data: student, error: studentError } = await admin
    .from('students')
    .select('*')
    .eq('id', studentId)
    .eq('school_id', schoolId)
    .maybeSingle()

  if (studentError || !student) {
    throw new Error(studentError?.message || `Student ${studentId} not found in school ${schoolId}.`)
  }

  const { studentUpdate, familyUpdate, detailsUpdate } = mapMissingInfoAnswersToUpdates(answers)

  const finalStudentUpdate: Record<string, unknown> = { ...studentUpdate }
  const finalFamilyUpdate: Record<string, unknown> = { ...familyUpdate }

  if (Object.keys(studentUpdate).length > 0) {
    const { error: updateStudentErr } = await admin
      .from('students')
      .update(studentUpdate)
      .eq('id', studentId)

    if (updateStudentErr) {
      throw new Error(`Failed to update student: ${updateStudentErr.message}`)
    }
  }

  if (student.family_id && Object.keys(familyUpdate).length > 0) {
    const { error: updateFamilyErr } = await admin
      .from('families')
      .update(familyUpdate)
      .eq('id', student.family_id)

    if (updateFamilyErr) {
      throw new Error(`Failed to update family: ${updateFamilyErr.message}`)
    }
  }

  if (Object.keys(detailsUpdate).length > 0) {
    let applicationUpdated = false

    if (student.family_id) {
      const { data: apps } = await admin
        .from('enrolment_applications')
        .select('id, details')
        .eq('school_id', schoolId)
        .eq('family_id', student.family_id)
        .order('created_at', { ascending: false })
        .limit(1)

      const app = Array.isArray(apps) ? apps[0] : apps
      if (app) {
        const existingDetails =
          app.details && typeof app.details === 'object' && !Array.isArray(app.details)
            ? (app.details as Record<string, unknown>)
            : {}

        const mergedDetails: Record<string, unknown> = {
          ...existingDetails,
          ...detailsUpdate,
        }

        if (
          Array.isArray(detailsUpdate.emergency_contacts) &&
          Array.isArray(existingDetails.emergency_contacts)
        ) {
          mergedDetails.emergency_contacts = [
            ...existingDetails.emergency_contacts,
            ...detailsUpdate.emergency_contacts,
          ]
        }

        const { error: appUpdateError } = await admin
          .from('enrolment_applications')
          .update({ details: mergedDetails })
          .eq('id', app.id)

        if (!appUpdateError) {
          applicationUpdated = true
        }
      }
    }

    if (!applicationUpdated) {
      const lines: string[] = []
      for (const [key, val] of Object.entries(detailsUpdate)) {
        const label = key.replace(/_/g, ' ')
        const formatted =
          val !== null && typeof val === 'object'
            ? Array.isArray(val)
              ? val
                  .map((item) =>
                    typeof item === 'object' && item !== null ? JSON.stringify(item) : String(item),
                  )
                  .join('; ')
              : Object.entries(val as Record<string, unknown>)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(', ')
            : String(val ?? '')
        lines.push(`${label}: ${formatted}`)
      }

      if (lines.length > 0) {
        const noteAddition = lines.join('\n')
        const currentNotes =
          typeof student.notes === 'string' && student.notes.trim() ? student.notes.trim() : ''
        const newNotes = currentNotes ? `${currentNotes}\n\n${noteAddition}` : noteAddition

        await admin
          .from('students')
          .update({ notes: newNotes })
          .eq('id', studentId)

        finalStudentUpdate.notes = newNotes
      }
    }
  }

  return {
    success: true,
    updatedStudent: finalStudentUpdate,
    updatedFamily: finalFamilyUpdate,
    ...(Object.keys(detailsUpdate).length > 0 ? { updatedDetails: detailsUpdate } : {}),
  }
}
