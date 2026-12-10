import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { isVersionConflictCode } from '@/lib/db-errors'
import {
  MAX_SKILL_NAME_LENGTH,
  skillsFromActivityGoals,
  validateScoreInput,
  type GradebookScore,
  type GradebookSkill,
  type ScoreInput,
} from '@/lib/gradebook'
import { MONTESSORI_ALBUM_CATALOG, MONTESSORI_AREAS } from '@/lib/montessori'

// Tenant-scoped gradebook data access (GB-1). Callers must already have authorized the actor for
// the school (see workflow-access.ts). The admin client bypasses RLS, so every query here filters
// by school_id explicitly.

type Admin = ReturnType<typeof createAdminClient>
const admin = (): Admin => createAdminClient()

export type SaveScoreResult =
  | { ok: true; score: GradebookScore }
  | { ok: false; error: string; status: number }

/** Maps database errors to messages a teacher can act on. */
export function friendlyGradebookError(error: { message?: string; code?: string } | null | undefined): {
  error: string
  status: number
} {
  const code = error?.code
  const message = error?.message || ''
  if (code === '42501') return { error: 'You do not have access to score this class.', status: 403 }
  if (isVersionConflictCode(code)) return { error: 'This score changed. Refresh before saving.', status: 409 }
  if (code === '23505')
    return message.includes('gradebook_skills_name_unique')
      ? { error: 'A skill with that name already exists.', status: 409 }
      : { error: 'This attempt was already recorded. Refresh before saving.', status: 409 }
  if (code === '23514' && message && !/violates check constraint/i.test(message)) return { error: message, status: 422 }
  if (code === '23514') return { error: 'Check the score details and try again.', status: 422 }
  return { error: 'The score could not be saved. Try again.', status: 500 }
}

export async function listSkills(
  schoolId: string,
  options: { classId?: string | null; includeArchived?: boolean } = {},
): Promise<GradebookSkill[]> {
  let query = admin().from('gradebook_skills').select('*').eq('school_id', schoolId)
  if (!options.includeArchived) query = query.eq('archived', false)
  // A class sees its own skills plus school-wide ones.
  if (options.classId) query = query.or(`class_id.eq.${options.classId},class_id.is.null`)
  const { data, error } = await query.order('sort_order').order('name').limit(1000)
  if (error) throw new Error('Skills could not be loaded.')
  return (data ?? []) as GradebookSkill[]
}

export async function createCustomSkill(
  schoolId: string,
  actorId: string,
  input: { name: string; classId?: string | null; subject?: string; description?: string },
): Promise<{ ok: true; skill: GradebookSkill } | { ok: false; error: string; status: number }> {
  const name = input.name.replace(/\s+/g, ' ').trim()
  if (!name || name.length > MAX_SKILL_NAME_LENGTH)
    return { ok: false, error: `Skill names need 1 to ${MAX_SKILL_NAME_LENGTH} characters.`, status: 422 }
  const { data, error } = await admin()
    .from('gradebook_skills')
    .insert({
      school_id: schoolId,
      class_id: input.classId ?? null,
      subject: (input.subject ?? '').trim(),
      name,
      description: (input.description ?? '').trim(),
      source: 'custom',
      created_by: actorId,
    })
    .select('*')
    .single()
  if (error) return { ok: false, ...friendlyGradebookError(error) }
  return { ok: true, skill: data as GradebookSkill }
}

export type SyncSkillsResult = {
  /** Skills created by this sync. */
  created: number
  /** Goals that already exist as active skills (including school-wide ones). */
  alreadyPresent: number
  /** Goals that match an archived skill; these are not recreated. */
  archivedSkipped: number
  /** Distinct goals found in the class's plans. */
  goalsFound: number
  /** Whether the class has any curriculum plan assigned. */
  hasPlans: boolean
}

const normalizeSkillName = (name: string) => name.replace(/\s+/g, ' ').trim().toLowerCase()

const AREA_LABELS: Record<string, string> = {
  practical_life: 'Practical Life',
  sensorial: 'Sensorial',
  language: 'Language',
  mathematics: 'Mathematics',
  cultural: 'Cultural',
}

const montessoriAreaLabel = (area: string) =>
  AREA_LABELS[area] || MONTESSORI_AREAS.find((entry) => entry.key === area)?.label || area

/** Plan ids from a class's `assignments` column. */
export function planIdsFromAssignments(assignments: unknown): string[] {
  return ((assignments as { plan_id?: string }[] | null) ?? [])
    .map((a) => a?.plan_id)
    .filter((id): id is string => typeof id === 'string')
}

/** Distinct goal candidates from the non-archived activities of these plans (read only, school scoped). */
export async function listGoalCandidates(schoolId: string, planIds: string[]) {
  if (!planIds.length) return []
  const { data: activities, error } = await admin()
    .from('learning_activities')
    .select('id,goals')
    .eq('school_id', schoolId)
    .in('plan_id', planIds)
    .eq('archived', false)
    .order('plan_id')
    .order('unit_index')
    .limit(2000)
  if (error) throw new Error('Activities could not be loaded.')
  return skillsFromActivityGoals(activities ?? [])
}

/** Unit-title candidates from curriculum plans assigned to a class (read only, school scoped). */
export async function listCurriculumTopicCandidates(schoolId: string, planIds: string[]) {
  if (!planIds.length) return []
  const { data: plans, error } = await admin()
    .from('curriculum_plans')
    .select('id,title,subject_id,units')
    .eq('school_id', schoolId)
    .in('id', planIds)
  if (error) throw new Error('Curriculum plans could not be loaded.')
  const subjectIds = [...new Set((plans ?? []).map((p: { subject_id?: string }) => p.subject_id).filter(Boolean))] as string[]
  const subjectMap = new Map<string, string>()
  if (subjectIds.length) {
    const { data: subjects } = await admin()
      .from('curriculum_subjects')
      .select('id,name')
      .eq('school_id', schoolId)
      .in('id', subjectIds)
    for (const s of subjects ?? []) subjectMap.set(s.id as string, s.name as string)
  }
  const candidates: { name: string; subject: string; description: string; source_goal: string }[] = []
  for (const plan of plans ?? []) {
    const p = plan as { id: string; title: string; subject_id?: string; units?: unknown }
    const subject = (p.subject_id ? subjectMap.get(p.subject_id) : null) ?? p.title ?? ''
    const units: { title?: string; goals?: string[] }[] = Array.isArray(p.units) ? p.units : []
    for (const unit of units) {
      const name = (unit.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 160)
      if (!name) continue
      const description = Array.isArray(unit.goals) ? unit.goals.join(' ').slice(0, 2000) : ''
      candidates.push({ name, subject: subject.slice(0, 120), description, source_goal: name })
    }
  }
  const seen = new Set<string>()
  return candidates.filter((c) => {
    const key = c.name.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Weekly-theme candidates for a class (school-wide plus class-specific, read only). */
export async function listWeeklyThemeCandidates(schoolId: string, classId: string) {
  const { data: themes, error } = await admin()
    .from('weekly_themes')
    .select('*')
    .eq('school_id', schoolId)
    .or(`class_id.is.null,class_id.eq.${classId}`)
    .order('created_at')
    .limit(500)
  if (error) throw new Error('Weekly themes could not be loaded.')
  const candidates: { name: string; subject: string; description: string; source_goal: string }[] = []
  const seen = new Set<string>()
  for (const t of themes ?? []) {
    const th = t as {
      theme?: string
      title?: string
      question?: string
      description?: string
      summary?: string
      subject_focus?: Array<{
        subject?: string
        focus?: string
        skills?: string[]
        lessons?: Array<{ title?: string; skills?: string[] }>
      }>
    }
    const question = th.question ?? ''
    const sfEntries = Array.isArray(th.subject_focus) ? th.subject_focus : []
    let skillsFromFocus = 0
    for (const f of sfEntries) {
      const fSubject = (f.subject ?? '').trim() || 'Weekly Theme'
      const fDescription = f.focus
        ? `${f.subject ?? ''}: ${f.focus}`.trim()
        : question
          ? `Theme Question: ${question}`
          : ''
      const sourceGoal = question || f.focus || f.subject || ''
      if (Array.isArray(f.skills) && f.skills.length > 0) {
        for (const rawSkill of f.skills) {
          const name = rawSkill.trim().slice(0, 160)
          if (!name) continue
          const key = name.toLowerCase()
          if (seen.has(key)) continue
          seen.add(key)
          candidates.push({ name, subject: fSubject, description: fDescription.slice(0, 2000), source_goal: sourceGoal })
          skillsFromFocus++
        }
      } else if (f.focus && f.focus.trim()) {
        const name = f.focus.trim().slice(0, 160)
        const key = name.toLowerCase()
        if (!seen.has(key)) {
          seen.add(key)
          candidates.push({ name, subject: fSubject, description: fDescription.slice(0, 2000), source_goal: sourceGoal })
          skillsFromFocus++
        }
      }
      if (Array.isArray(f.lessons)) {
        for (const l of f.lessons) {
          if (Array.isArray(l.skills)) {
            for (const rawSkill of l.skills) {
              const name = rawSkill.trim().slice(0, 160)
              if (!name) continue
              const key = name.toLowerCase()
              if (seen.has(key)) continue
              seen.add(key)
              candidates.push({ name, subject: fSubject, description: fDescription.slice(0, 2000), source_goal: sourceGoal })
              skillsFromFocus++
            }
          }
        }
      }
    }
    if (skillsFromFocus === 0) {
      const raw = ((th.question ?? th.summary ?? th.theme ?? th.title ?? '') as string).replace(/\s+/g, ' ').trim()
      const name = raw.slice(0, 160)
      if (name) {
        const key = name.toLowerCase()
        if (!seen.has(key)) {
          seen.add(key)
          const description = (question ? `Theme Question: ${question}` : (th.summary ?? th.description ?? '')).slice(0, 2000)
          candidates.push({ name, subject: 'Weekly Theme', description, source_goal: name })
        }
      }
    }
  }
  return candidates
}

/** Syncs skills from curriculum plan unit titles (never duplicates, never deletes). */
export async function syncSkillsFromCurriculumTopics(
  schoolId: string,
  classId: string,
  actorId: string,
): Promise<SyncSkillsResult & { source: 'curriculum_topics' }> {
  const db = admin()
  const empty = { created: 0, alreadyPresent: 0, archivedSkipped: 0, goalsFound: 0, hasPlans: false, source: 'curriculum_topics' as const }
  const { data: klass, error: classError } = await db
    .from('school_classes')
    .select('id,assignments')
    .eq('school_id', schoolId)
    .eq('id', classId)
    .maybeSingle()
  if (classError) throw new Error('Class could not be loaded.')
  if (!klass) return empty
  const planIds = planIdsFromAssignments(klass.assignments)
  if (!planIds.length) return empty

  const candidates = await listCurriculumTopicCandidates(schoolId, planIds)
  const existing = await listSkills(schoolId, { classId, includeArchived: true })
  const scoped = existing.filter((s) => s.class_id === classId || s.class_id === null)
  const activeNames = new Set(scoped.filter((s) => !s.archived).map((s) => normalizeSkillName(s.name)))
  const archivedNames = new Set(scoped.filter((s) => s.archived).map((s) => normalizeSkillName(s.name)))
  const fresh = candidates.filter((c) => !activeNames.has(c.name.toLowerCase()) && !archivedNames.has(c.name.toLowerCase()))
  const archivedSkipped = candidates.filter((c) => !activeNames.has(c.name.toLowerCase()) && archivedNames.has(c.name.toLowerCase())).length
  const base = { goalsFound: candidates.length, archivedSkipped, hasPlans: true }
  if (!fresh.length) return { ...base, created: 0, alreadyPresent: candidates.length - archivedSkipped, source: 'curriculum_topics' as const }

  let created = 0
  for (const [i, c] of fresh.entries()) {
    const { error } = await db.from('gradebook_skills').insert({
      school_id: schoolId,
      class_id: classId,
      subject: c.subject,
      name: c.name,
      description: c.description,
      source: 'custom',
      source_goal: c.source_goal,
      sort_order: existing.length + i,
      created_by: actorId,
    })
    if (!error) created += 1
    else if (error.code !== '23505') throw new Error('Skills could not be created from curriculum topics.')
  }
  return { ...base, created, alreadyPresent: candidates.length - archivedSkipped - created, source: 'curriculum_topics' as const }
}

/** Syncs skills from weekly themes (never duplicates, never deletes). */
export async function syncSkillsFromWeeklyThemes(
  schoolId: string,
  classId: string,
  actorId: string,
): Promise<SyncSkillsResult & { source: 'weekly_themes' }> {
  const db = admin()
  const candidates = await listWeeklyThemeCandidates(schoolId, classId)
  const existing = await listSkills(schoolId, { classId, includeArchived: true })
  const scoped = existing.filter((s) => s.class_id === classId || s.class_id === null)
  const activeNames = new Set(scoped.filter((s) => !s.archived).map((s) => normalizeSkillName(s.name)))
  const archivedNames = new Set(scoped.filter((s) => s.archived).map((s) => normalizeSkillName(s.name)))
  const fresh = candidates.filter((c) => !activeNames.has(c.name.toLowerCase()) && !archivedNames.has(c.name.toLowerCase()))
  const archivedSkipped = candidates.filter((c) => !activeNames.has(c.name.toLowerCase()) && archivedNames.has(c.name.toLowerCase())).length
  const base = { goalsFound: candidates.length, archivedSkipped, hasPlans: true }
  if (!fresh.length) return { ...base, created: 0, alreadyPresent: candidates.length - archivedSkipped, source: 'weekly_themes' as const }

  let created = 0
  for (const [i, c] of fresh.entries()) {
    const { error } = await db.from('gradebook_skills').insert({
      school_id: schoolId,
      class_id: classId,
      subject: c.subject,
      name: c.name,
      description: c.description,
      source: 'custom',
      source_goal: c.source_goal,
      sort_order: existing.length + i,
      created_by: actorId,
    })
    if (!error) created += 1
    else if (error.code !== '23505') throw new Error('Skills could not be created from weekly themes.')
  }
  return { ...base, created, alreadyPresent: candidates.length - archivedSkipped - created, source: 'weekly_themes' as const }
}

/** Syncs skills from built-in and recorded Montessori album works (never duplicates, never deletes). */
export async function syncSkillsFromMontessoriAlbums(
  schoolId: string,
  classId: string,
  actorId: string,
): Promise<SyncSkillsResult & { source: 'montessori_albums' }> {
  const db = admin()
  const { data: recordedWorks } = await db
    .from('montessori_lesson_records')
    .select('area, sub_area, activity_name')
    .eq('school_id', schoolId)

  const candidates: { name: string; subject: string; description: string; source_goal: string }[] = []
  const seen = new Set<string>()
  for (const work of [...MONTESSORI_ALBUM_CATALOG, ...(recordedWorks ?? [])] as {
    area: string
    sub_area?: string | null
    activity_name?: string | null
  }[]) {
    const name = (work.activity_name ?? '').trim().slice(0, 160)
    if (!name) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const area = work.area ?? ''
    const areaLabel = montessoriAreaLabel(area)
    candidates.push({
      name,
      subject: areaLabel,
      description: work.sub_area ? `${work.sub_area}` : '',
      source_goal: `Montessori Album: ${areaLabel}`,
    })
  }

  const existing = await listSkills(schoolId, { classId, includeArchived: true })
  const scoped = existing.filter((s) => s.class_id === classId || s.class_id === null)
  const activeNames = new Set(scoped.filter((s) => !s.archived).map((s) => normalizeSkillName(s.name)))
  const archivedNames = new Set(scoped.filter((s) => s.archived).map((s) => normalizeSkillName(s.name)))
  const fresh = candidates.filter((c) => !activeNames.has(c.name.toLowerCase()) && !archivedNames.has(c.name.toLowerCase()))
  const archivedSkipped = candidates.filter((c) => !activeNames.has(c.name.toLowerCase()) && archivedNames.has(c.name.toLowerCase())).length
  const base = { goalsFound: candidates.length, archivedSkipped, hasPlans: true }
  if (!fresh.length) return { ...base, created: 0, alreadyPresent: candidates.length - archivedSkipped, source: 'montessori_albums' as const }

  let created = 0
  for (const [i, c] of fresh.entries()) {
    const { error } = await db.from('gradebook_skills').insert({
      school_id: schoolId,
      class_id: classId,
      subject: c.subject,
      name: c.name,
      description: c.description,
      source: 'custom',
      source_goal: c.source_goal,
      sort_order: existing.length + i,
      created_by: actorId,
    })
    if (!error) created += 1
    else if (error.code !== '23505') throw new Error('Skills could not be created from Montessori albums.')
  }
  return { ...base, created, alreadyPresent: candidates.length - archivedSkipped - created, source: 'montessori_albums' as const }
}

/**
 * Inserts a goal-sourced skill for every distinct goal of the activities in the class's assigned
 * plans that does not already exist (active or archived, case-insensitive). Never deletes, and
 * never duplicates, so it is safe to call repeatedly. The counts explain the outcome to the teacher.
 */
export async function syncSkillsFromGoals(
  schoolId: string,
  classId: string,
  actorId: string,
): Promise<SyncSkillsResult> {
  const db = admin()
  const empty: SyncSkillsResult = { created: 0, alreadyPresent: 0, archivedSkipped: 0, goalsFound: 0, hasPlans: false }
  const { data: klass, error: classError } = await db
    .from('school_classes')
    .select('id,assignments')
    .eq('school_id', schoolId)
    .eq('id', classId)
    .maybeSingle()
  if (classError) throw new Error('Class could not be loaded.')
  if (!klass) return empty
  const planIds = planIdsFromAssignments(klass.assignments)
  if (!planIds.length) return empty

  const candidates = await listGoalCandidates(schoolId, planIds)
  const existing = await listSkills(schoolId, { classId, includeArchived: true })
  const scoped = existing.filter((s) => s.class_id === classId || s.class_id === null)
  const activeNames = new Set(scoped.filter((s) => !s.archived).map((s) => normalizeSkillName(s.name)))
  const archivedNames = new Set(scoped.filter((s) => s.archived).map((s) => normalizeSkillName(s.name)))
  const fresh = candidates.filter((c) => !activeNames.has(c.name.toLowerCase()) && !archivedNames.has(c.name.toLowerCase()))
  const archivedSkipped = candidates.filter((c) => !activeNames.has(c.name.toLowerCase()) && archivedNames.has(c.name.toLowerCase())).length
  const base = {
    goalsFound: candidates.length,
    archivedSkipped,
    hasPlans: true,
  }
  if (!fresh.length) return { ...base, created: 0, alreadyPresent: candidates.length - archivedSkipped }

  // Row by row: the unique name index is an expression index PostgREST cannot target with
  // upsert, so a concurrent sync that wins the race surfaces as 23505, which we skip.
  let created = 0
  for (const [i, c] of fresh.entries()) {
    const { error } = await db.from('gradebook_skills').insert({
      school_id: schoolId,
      class_id: classId,
      subject: c.subject,
      name: c.name,
      source: 'goal',
      source_activity_id: c.source_activity_id,
      source_goal: c.source_goal,
      sort_order: existing.length + i,
      created_by: actorId,
    })
    if (!error) created += 1
    else if (error.code !== '23505') throw new Error('Skills could not be created from goals.')
  }
  return { ...base, created, alreadyPresent: candidates.length - archivedSkipped - created }
}

/** Inserts skills from a weekly theme's subject_focus into gradebook_skills (never duplicates, never deletes). */
export async function upsertSkillsFromTheme(params: {
  schoolId: string
  actorId: string
  classId: string | null
  subjectFocus: Array<{ subject: string; skills?: string[] }>
  question: string
}): Promise<void> {
  const db = admin()
  for (const sf of params.subjectFocus) {
    if (!sf.skills?.length) continue
    for (const rawName of sf.skills) {
      const name = rawName.trim().slice(0, 160)
      if (!name) continue
      const { error } = await db.from('gradebook_skills').insert({
        school_id: params.schoolId,
        class_id: params.classId,
        subject: sf.subject,
        name,
        description: '',
        source: 'goal',
        source_goal: params.question,
        sort_order: 0,
        created_by: params.actorId,
      })
      if (error && error.code !== '23505') throw new Error(`Skill '${name}' could not be saved.`)
    }
  }
}

export async function archiveSkill(schoolId: string, skillId: string, archived = true): Promise<boolean> {
  const { data, error } = await admin()
    .from('gradebook_skills')
    .update({ archived, updated_at: new Date().toISOString() })
    .eq('school_id', schoolId)
    .eq('id', skillId)
    .select('id')
  if (error) throw new Error('The skill could not be updated.')
  return (data?.length ?? 0) > 0
}

export async function listScoresForClass(schoolId: string, classId: string): Promise<GradebookScore[]> {
  const { data, error } = await admin()
    .from('gradebook_scores')
    .select('*')
    .eq('school_id', schoolId)
    .eq('class_id', classId)
    .order('skill_id')
    .order('attempt')
    .limit(10000)
  if (error) throw new Error('Scores could not be loaded.')
  return (data ?? []) as GradebookScore[]
}

export async function listScoresForStudent(
  schoolId: string,
  studentId: string,
  options: { classId?: string | null } = {},
): Promise<GradebookScore[]> {
  let query = admin().from('gradebook_scores').select('*').eq('school_id', schoolId).eq('student_id', studentId)
  if (options.classId) query = query.eq('class_id', options.classId)
  const { data, error } = await query.order('skill_id').order('attempt').limit(5000)
  if (error) throw new Error('Scores could not be loaded.')
  return (data ?? []) as GradebookScore[]
}

/**
 * Saves a new attempt (version 0, attempt omitted) or edits an existing attempt (send its attempt
 * and current version). Validation runs here and again inside the database function.
 */
export async function saveScore(params: {
  schoolId: string
  actorId: string
  studentId: string
  skillId: string
  input: ScoreInput & { assessedOn?: string; sessionId?: string | null; classId?: string | null }
  version?: number
}): Promise<SaveScoreResult> {
  const checked = validateScoreInput(params.input)
  if (!checked.ok) return { ok: false, error: checked.errors[0], status: 422 }
  const { level, note, evidence, attempt } = checked.value
  const data: Record<string, unknown> = { level, note, evidence }
  if (attempt !== undefined) data.attempt = attempt
  if (params.input.assessedOn) data.assessed_on = params.input.assessedOn
  if (params.input.sessionId) data.session_id = params.input.sessionId
  if (params.input.classId) data.class_id = params.input.classId
  const { data: row, error } = await admin().rpc('save_gradebook_score', {
    p_actor: params.actorId,
    p_school: params.schoolId,
    p_student: params.studentId,
    p_skill: params.skillId,
    p_data: data,
    p_version: params.version ?? 0,
  })
  if (error) return { ok: false, ...friendlyGradebookError(error) }
  return { ok: true, score: row as GradebookScore }
}

/** Ids from `fileIds` that do not exist in learning_files for this school (GB-4). */
export async function findMissingEvidenceFiles(schoolId: string, fileIds: string[]): Promise<string[]> {
  const ids = [...new Set(fileIds)]
  if (!ids.length) return []
  const { data, error } = await admin().from('learning_files').select('id').eq('school_id', schoolId).in('id', ids)
  if (error) throw new Error('Evidence files could not be checked.')
  const found = new Set((data ?? []).map((f) => f.id as string))
  return ids.filter((id) => !found.has(id))
}

/** Score rows in this school that carry the file as evidence, for file access decisions (GB-4). */
export async function listScoresWithEvidenceFile(
  schoolId: string,
  fileId: string,
): Promise<{ school_id: string; student_id: string; class_id: string; evidence: unknown }[]> {
  const { data, error } = await admin()
    .from('gradebook_scores')
    .select('school_id,student_id,class_id,evidence')
    .eq('school_id', schoolId)
    .contains('evidence', [{ file_id: fileId }])
    .limit(500)
  if (error) return [] // gradebook not installed or unavailable: grant nothing extra
  return (data ?? []) as { school_id: string; student_id: string; class_id: string; evidence: unknown }[]
}
