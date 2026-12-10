import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  type MontessoriArea,
  type MontessoriStatus,
  type MontessoriEngagement,
  type MontessoriLessonRecord,
  type MontessoriChildPlan,
  type MontessoriStudentSummary,
  MONTESSORI_ALBUM_CATALOG,
} from '@/lib/montessori'

const admin = () => createAdminClient()

export async function getMontessoriStudentsSummary(schoolId: string): Promise<MontessoriStudentSummary[]> {
  const db = admin()
  const { data: students, error: studentErr } = await db
    .from('students')
    .select('id, first_name, last_name, date_of_birth, status')
    .eq('school_id', schoolId)
    .order('first_name', { ascending: true })

  if (studentErr || !students) {
    console.error('Error fetching students for montessori summary:', studentErr)
    return []
  }

  // Fetch plans
  const { data: plans } = await db
    .from('montessori_child_plans')
    .select('student_id, focus_area, notes')
    .eq('school_id', schoolId)

  const planMap = new Map<string, { focus_area: MontessoriArea; notes: string }>()
  for (const p of plans || []) {
    planMap.set(p.student_id, { focus_area: p.focus_area as MontessoriArea, notes: p.notes || '' })
  }

  // Fetch lesson records count
  const { data: records } = await db
    .from('montessori_lesson_records')
    .select('student_id, status')
    .eq('school_id', schoolId)

  const statsMap = new Map<string, { total: number; mastered: number; practicing: number; presented: number; planned: number }>()
  for (const s of students) {
    statsMap.set(s.id, { total: 0, mastered: 0, practicing: 0, presented: 0, planned: 0 })
  }

  for (const r of records || []) {
    const stats = statsMap.get(r.student_id)
    if (stats) {
      stats.total += 1
      if (r.status === 'mastered') stats.mastered += 1
      else if (r.status === 'practicing') stats.practicing += 1
      else if (r.status === 'presented') stats.presented += 1
      else if (r.status === 'planned') stats.planned += 1
    }
  }

  return students.map((s) => {
    const plan = planMap.get(s.id)
    const stats = statsMap.get(s.id) || { total: 0, mastered: 0, practicing: 0, presented: 0, planned: 0 }
    return {
      student_id: s.id,
      first_name: s.first_name,
      last_name: s.last_name,
      birth_date: s.date_of_birth,
      focus_area: plan?.focus_area || 'practical_life',
      notes: plan?.notes || '',
      total_lessons: stats.total,
      mastered_count: stats.mastered,
      practicing_count: stats.practicing,
      presented_count: stats.presented,
      planned_count: stats.planned,
    }
  })
}

export async function getMontessoriChildPlan(schoolId: string, studentId: string): Promise<MontessoriChildPlan> {
  const db = admin()
  const { data, error } = await db
    .from('montessori_child_plans')
    .select('*')
    .eq('school_id', schoolId)
    .eq('student_id', studentId)
    .maybeSingle()

  if (error) {
    console.error('Error fetching child plan:', error)
  }

  if (data) {
    return data as MontessoriChildPlan
  }

  return {
    id: '',
    school_id: schoolId,
    student_id: studentId,
    focus_area: 'practical_life',
    notes: '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
}

export async function saveMontessoriChildPlan(
  schoolId: string,
  studentId: string,
  focusArea: MontessoriArea,
  notes: string,
): Promise<MontessoriChildPlan> {
  const db = admin()
  const now = new Date().toISOString()
  const { data, error } = await db
    .from('montessori_child_plans')
    .upsert(
      {
        school_id: schoolId,
        student_id: studentId,
        focus_area: focusArea,
        notes: notes || '',
        updated_at: now,
      },
      { onConflict: 'school_id,student_id' },
    )
    .select('*')
    .single()

  if (error) {
    throw new Error(`Failed to save child plan: ${error.message}`)
  }

  return data as MontessoriChildPlan
}

export async function getMontessoriLessonRecords(
  schoolId: string,
  studentId: string,
  area?: MontessoriArea,
): Promise<MontessoriLessonRecord[]> {
  const db = admin()
  let query = db
    .from('montessori_lesson_records')
    .select('*')
    .eq('school_id', schoolId)
    .eq('student_id', studentId)

  if (area) {
    query = query.eq('area', area)
  }

  const { data, error } = await query.order('sub_area', { ascending: true }).order('activity_name', { ascending: true })

  if (error) {
    console.error('Error fetching lesson records:', error)
    return []
  }

  return (data || []) as MontessoriLessonRecord[]
}

export async function upsertMontessoriLessonRecord(
  schoolId: string,
  input: {
    id?: string
    studentId: string
    area: MontessoriArea
    subArea?: string
    activityName: string
    status: MontessoriStatus
    repetitionCount?: number
    engagementLevel?: MontessoriEngagement
    observationNotes?: string
  },
): Promise<MontessoriLessonRecord> {
  const db = admin()
  const now = new Date().toISOString()

  let presentedAt: string | null = null
  let masteredAt: string | null = null

  if (input.status === 'presented') {
    presentedAt = now
  } else if (input.status === 'mastered') {
    masteredAt = now
    presentedAt = now
  }

  if (input.id) {
    // Existing record update
    const updatePayload: Record<string, unknown> = {
      status: input.status,
      updated_at: now,
    }
    if (input.repetitionCount !== undefined) updatePayload.repetition_count = input.repetitionCount
    if (input.engagementLevel !== undefined) updatePayload.engagement_level = input.engagementLevel
    if (input.observationNotes !== undefined) updatePayload.observation_notes = input.observationNotes
    if (input.subArea !== undefined) updatePayload.sub_area = input.subArea
    if (input.activityName !== undefined) updatePayload.activity_name = input.activityName
    if (input.status === 'presented' || input.status === 'practicing' || input.status === 'mastered') {
      // If presented_at was not yet recorded, set it
      updatePayload.presented_at = presentedAt
    }
    if (input.status === 'mastered') {
      updatePayload.mastered_at = masteredAt
    }

    const { data, error } = await db
      .from('montessori_lesson_records')
      .update(updatePayload)
      .eq('id', input.id)
      .eq('school_id', schoolId)
      .select('*')
      .single()

    if (error) throw new Error(`Failed to update lesson record: ${error.message}`)
    return data as MontessoriLessonRecord
  }

  // Insert new record
  const { data, error } = await db
    .from('montessori_lesson_records')
    .insert({
      school_id: schoolId,
      student_id: input.studentId,
      area: input.area,
      sub_area: input.subArea || '',
      activity_name: input.activityName,
      status: input.status || 'planned',
      presented_at: presentedAt,
      mastered_at: masteredAt,
      repetition_count: input.repetitionCount || 0,
      engagement_level: input.engagementLevel || 'moderate',
      observation_notes: input.observationNotes || '',
      created_at: now,
      updated_at: now,
    })
    .select('*')
    .single()

  if (error) throw new Error(`Failed to create lesson record: ${error.message}`)
  return data as MontessoriLessonRecord
}

export async function deleteMontessoriLessonRecord(schoolId: string, recordId: string): Promise<boolean> {
  const db = admin()
  const { error } = await db
    .from('montessori_lesson_records')
    .delete()
    .eq('id', recordId)
    .eq('school_id', schoolId)

  if (error) {
    console.error('Failed to delete lesson record:', error)
    return false
  }
  return true
}

export async function populateDefaultAlbumForStudent(
  schoolId: string,
  studentId: string,
  area?: MontessoriArea,
): Promise<{ added: number }> {
  const db = admin()
  const existing = await getMontessoriLessonRecords(schoolId, studentId, area)
  const existingNames = new Set(existing.map((r) => `${r.area}::${r.activity_name.toLowerCase()}`))

  const itemsToInsert = MONTESSORI_ALBUM_CATALOG.filter((item) => {
    if (area && item.area !== area) return false
    return !existingNames.has(`${item.area}::${item.activity_name.toLowerCase()}`)
  })

  if (itemsToInsert.length === 0) {
    return { added: 0 }
  }

  const rows = itemsToInsert.map((item) => ({
    school_id: schoolId,
    student_id: studentId,
    area: item.area,
    sub_area: item.sub_area,
    activity_name: item.activity_name,
    status: 'planned',
    repetition_count: 0,
    engagement_level: 'moderate',
    observation_notes: '',
  }))

  const { error } = await db.from('montessori_lesson_records').insert(rows)
  if (error) {
    console.error('Error populating default album:', error)
    throw new Error(`Failed to populate default album: ${error.message}`)
  }

  return { added: rows.length }
}

export async function batchAssignMontessoriActivity(params: {
  schoolId: string
  studentIds: string[]
  area: MontessoriArea
  subArea?: string
  activityName: string
  action?: 'plan' | 'present'
  status?: MontessoriStatus
}): Promise<{ count: number; studentIds: string[] }> {
  const db = admin()
  const now = new Date().toISOString()

  const { data: existing } = await db
    .from('montessori_lesson_records')
    .select('id, student_id, status')
    .eq('school_id', params.schoolId)
    .eq('activity_name', params.activityName)
    .in('student_id', params.studentIds)

  const existingStudentIds = new Set((existing || []).map((r: { student_id: string }) => r.student_id))

  const toUpdate = params.studentIds.filter((id) => existingStudentIds.has(id))
  const toInsert = params.studentIds.filter((id) => !existingStudentIds.has(id))

  if (toUpdate.length > 0) {
    const updatePayload: Record<string, unknown> = { updated_at: now }
    if (params.action === 'present') {
      updatePayload.status = 'presented'
      updatePayload.presented_at = now
    } else {
      updatePayload.status = params.status || 'planned'
    }
    const { error } = await db
      .from('montessori_lesson_records')
      .update(updatePayload)
      .eq('school_id', params.schoolId)
      .eq('activity_name', params.activityName)
      .in('student_id', toUpdate)
    if (error) throw new Error(`Failed to batch update lesson records: ${error.message}`)
  }

  if (toInsert.length > 0) {
    const insertStatus: MontessoriStatus = params.action === 'present' ? 'presented' : (params.status || 'planned')
    const presentedAt = params.action === 'present' ? now : null
    const rows = toInsert.map((studentId) => ({
      school_id: params.schoolId,
      student_id: studentId,
      area: params.area,
      sub_area: params.subArea || '',
      activity_name: params.activityName,
      status: insertStatus,
      presented_at: presentedAt,
      mastered_at: null,
      repetition_count: 0,
      engagement_level: 'moderate',
      observation_notes: '',
      created_at: now,
      updated_at: now,
    }))
    const { error } = await db.from('montessori_lesson_records').insert(rows)
    if (error) throw new Error(`Failed to batch insert lesson records: ${error.message}`)
  }

  return { count: params.studentIds.length, studentIds: params.studentIds }
}

export interface PeerCohortMatch {
  student_id: string
  first_name: string
  last_name: string
  status: MontessoriStatus
  engagement_level: MontessoriEngagement
  repetition_count: number
}

export async function getMontessoriCohortPeers(
  schoolId: string,
  currentStudentId: string,
  activityName: string,
): Promise<PeerCohortMatch[]> {
  const db = admin()
  const { data: records, error } = await db
    .from('montessori_lesson_records')
    .select('student_id, status, engagement_level, repetition_count')
    .eq('school_id', schoolId)
    .ilike('activity_name', activityName)
    .neq('student_id', currentStudentId)

  if (error || !records || records.length === 0) {
    return []
  }

  const peerStudentIds = records.map((r) => r.student_id)
  const { data: students } = await db
    .from('students')
    .select('id, first_name, last_name')
    .in('id', peerStudentIds)

  const studentMap = new Map(students?.map((s) => [s.id, s]) || [])

  return records
    .filter((r) => studentMap.has(r.student_id))
    .map((r) => {
      const student = studentMap.get(r.student_id)!
      return {
        student_id: r.student_id,
        first_name: student.first_name,
        last_name: student.last_name,
        status: r.status as MontessoriStatus,
        engagement_level: r.engagement_level as MontessoriEngagement,
        repetition_count: r.repetition_count || 0,
      }
    })
}
