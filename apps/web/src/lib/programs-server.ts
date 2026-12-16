import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Program } from '@/lib/classes'

export async function getProgramsForSchool(schoolId: string): Promise<Program[]> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('programs')
    .select('id, school_id, name, age_band, description, meeting_location, archived, created_at, updated_at')
    .eq('school_id', schoolId)
    .eq('archived', false)
    .order('name')

  if (error) {
    console.warn('[getProgramsForSchool] error loading programs:', error.message)
    return []
  }
  return (data || []) as Program[]
}

export async function getProgramsForTeacher(schoolId: string, staffId: string): Promise<Program[]> {
  const admin = createAdminClient()
  // Query classes where this teacher is on the roster to find associated program IDs
  const { data: classes, error: classError } = await admin
    .from('school_classes')
    .select('program_id')
    .eq('school_id', schoolId)
    .eq('archived', false)
    .contains('guide_ids', [staffId])

  if (classError) {
    console.warn('[getProgramsForTeacher] error loading teacher classes:', classError.message)
    return getProgramsForSchool(schoolId)
  }

  const programIds = Array.from(
    new Set(
      (classes || [])
        .map((c: { program_id?: string | null }) => c.program_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    )
  )

  if (programIds.length === 0) {
    // If teacher is not yet explicitly tagged to a program's class, return all school programs
    return getProgramsForSchool(schoolId)
  }

  const { data: programs, error } = await admin
    .from('programs')
    .select('id, school_id, name, age_band, description, meeting_location, archived, created_at, updated_at')
    .eq('school_id', schoolId)
    .eq('archived', false)
    .in('id', programIds)
    .order('name')

  if (error) {
    console.warn('[getProgramsForTeacher] error loading programs:', error.message)
    return []
  }

  return (programs || []) as Program[]
}
