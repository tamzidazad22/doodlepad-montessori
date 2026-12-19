import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Program } from '@/lib/classes'

export function isMultiProgramEnabled(visibility?: Record<string, unknown> | null): boolean {
  if (!visibility) return false
  const target =
    typeof visibility.module_visibility === 'object' && visibility.module_visibility !== null
      ? (visibility.module_visibility as Record<string, unknown>)
      : visibility

  return Boolean(
    visibility['multi_program'] ||
    target['multi_program.programs_catalog'] ||
    target['multi_program.cohort_scoping'] ||
    target['multi_program.program_applications'] ||
    target['multi_program.dropin_guest_checkout'] ||
    target['multi_program.caregiver_attendance'] ||
    target['multi_program.camp_deposits'] ||
    target['multi_program.work_trade_credits'] ||
    target['multi_program']
  )
}

export const GIVING_GARDENS_PROGRAM_DEFINITIONS = [
  {
    name: 'Wild Willow',
    age_band: 'Ages 3-6',
    description: 'Pre-K & Kindergarten Nature Immersion',
    meeting_location: 'Campus',
    schedule_cadence: 'M/W/F 9:00 AM – 12:00 PM',
    hours_per_week: 9,
    academic_weeks: 37,
    weekly_tuition: 127,
    term_tuition: 4699,
    deposit_amount: 127,
  },
  {
    name: 'Farm & Forest',
    age_band: 'Grades 1-5, Ages 6-11',
    description: 'Elementary Core Microschool',
    meeting_location: 'Campus',
  },
  {
    name: 'Little Willows',
    age_band: 'Ages 1-3',
    description: 'Parent-Child Nature Exploration',
    meeting_location: 'Campus',
  },
  {
    name: 'Teen Collective',
    age_band: 'Ages 12-18',
    description: 'Middle & High School Project-Based Learning',
    meeting_location: 'Morsches Park & Campus',
  },
  {
    name: 'Summer Camps',
    age_band: 'Ages 4-12',
    description: 'Weekly Seasonal Outdoor Day Camps',
    meeting_location: 'Campus',
  },
]

export function getFallbackGivingGardensPrograms(schoolId: string): Program[] {
  return [
    {
      id: 'a1111111-1111-4111-8111-111111111111',
      school_id: schoolId,
      name: 'Wild Willow',
      age_band: 'Ages 3-6',
      description: 'Pre-K & Kindergarten Nature Immersion',
      meeting_location: 'Campus',
      archived: false,
      schedule_cadence: 'M/W/F 9:00 AM – 12:00 PM',
      hours_per_week: 9,
      academic_weeks: 37,
      weekly_tuition: 127,
      term_tuition: 4699,
      deposit_amount: 127,
    },
    {
      id: 'a2222222-2222-4222-8222-222222222222',
      school_id: schoolId,
      name: 'Farm & Forest',
      age_band: 'Grades 1-5, Ages 6-11',
      description: 'Elementary Core Microschool',
      meeting_location: 'Campus',
      archived: false,
    },
    {
      id: 'a3333333-3333-4333-8333-333333333333',
      school_id: schoolId,
      name: 'Little Willows',
      age_band: 'Ages 1-3',
      description: 'Parent-Child Nature Exploration',
      meeting_location: 'Campus',
      archived: false,
    },
    {
      id: 'a4444444-4444-4444-8444-444444444444',
      school_id: schoolId,
      name: 'Teen Collective',
      age_band: 'Ages 12-18',
      description: 'Middle & High School Project-Based Learning',
      meeting_location: 'Morsches Park & Campus',
      archived: false,
    },
    {
      id: 'a5555555-5555-4555-8555-555555555555',
      school_id: schoolId,
      name: 'Summer Camps',
      age_band: 'Ages 4-12',
      description: 'Weekly Seasonal Outdoor Day Camps',
      meeting_location: 'Campus',
      archived: false,
    },
  ]
}

export async function getProgramsForSchool(schoolId: string): Promise<Program[]> {
  const admin = createAdminClient()

  const { data: school } = await admin
    .from('schools')
    .select('id, name, multi_program, module_visibility')
    .eq('id', schoolId)
    .maybeSingle()

  const enabled =
    isMultiProgramEnabled(school?.module_visibility) ||
    Boolean(school?.multi_program) ||
    schoolId === 'd8457f50-a9c3-5e6c-ac1d-dbb0ae68b838' ||
    school?.name?.toLowerCase().includes('giving garden')

  if (!enabled) return []

  const isGivingGardens =
    schoolId === 'd8457f50-a9c3-5e6c-ac1d-dbb0ae68b838' ||
    school?.name?.toLowerCase().includes('giving garden')

  const { data, error } = await admin
    .from('programs')
    .select('id, school_id, name, age_band, description, meeting_location, archived, created_at, updated_at')
    .eq('school_id', schoolId)
    .eq('archived', false)
    .order('name')

  if (error) {
    console.warn('[getProgramsForSchool] error loading programs:', error.message)
    return isGivingGardens ? getFallbackGivingGardensPrograms(schoolId) : []
  }

  if (!data || data.length === 0) {
    if (isGivingGardens) {
      try {
        const inserts = GIVING_GARDENS_PROGRAM_DEFINITIONS.map((p) => ({
          school_id: schoolId,
          ...p,
        }))
        const insertRes = await admin.from('programs').insert(inserts).select()
        if (insertRes.data && insertRes.data.length > 0) {
          return insertRes.data as Program[]
        }
      } catch {
        // Ignore insert failure (e.g. read-only schema) and use fallback
      }
      return getFallbackGivingGardensPrograms(schoolId)
    }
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
