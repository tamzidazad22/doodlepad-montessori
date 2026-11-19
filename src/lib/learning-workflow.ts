import { isUuid, safeResourceUrl } from './curriculum'
export type LearningResource = { title: string; url?: string; file_id?: string }
export type LearningActivity = {
  id: string
  school_id: string
  plan_id: string
  unit_index: number
  unit_title: string
  title: string
  instructions: string
  goals: string[]
  materials: string
  resources: LearningResource[]
  archived: boolean
  version: number
  legacy_type?: 'lesson' | 'course' | null
  legacy_id?: string | null
}
export type LearningSession = {
  id: string
  class_id: string
  activity_id: string | null
  activity_snapshot: LearningActivity
  student_ids: string[]
  guide_ids: string[]
  starts_at: string
  ends_at: string
  timezone: string
  status: 'planned' | 'completed' | 'cancelled'
  private_notes: string
  adaptations: Record<string, string>
  version: number
  title?: string
  topic?: string
  custom_topic?: string
  materials?: string
}
export type LearningRecord = {
  id: string
  session_id: string
  student_id: string
  attendance: string
  completion: string
  understanding: string
  goal_refs: string[]
  private_note: string
  student_feedback: string
  family_update: string
  version: number
  updated_at?: string
}
export type LearningWork = {
  id: string
  session_id: string
  student_id: string
  response: string
  resources: LearningResource[]
  version: number
  submitted_at: string
  status?: 'submitted' | 'revision_requested' | 'resubmitted' | 'reviewed'
  revision_note?: string | null
  revision_requested_at?: string | null
  revision_history?: {
    version: number
    response: string
    resources: any[]
    submitted_at: string
    teacher_note?: string
  }[]
  self_reflection?: {
    challenged_by?: string
    proud_of?: string
    next_goal?: string
  }
}
export type FamilyUpdate = {
  id: string
  session_id: string
  student_id: string
  title: string
  body: string
  completion: string
  understanding: string
  goals: string[]
  published_at: string
}
export const ATTENDANCE = ['unknown', 'present', 'absent', 'late', 'excused']
export const COMPLETION = ['not_started', 'in_progress', 'completed']
export const UNDERSTANDING = ['not_observed', 'emerging', 'developing', 'secure']
export const label = (value: string) => value.replaceAll('_', ' ')
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Check the form.')
  return value as Record<string, unknown>
}
export function text(value: unknown, max: number, required = false) {
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim()))
    throw new Error(`Enter ${required ? 'nonempty ' : ''}text under ${max} characters.`)
  return value.trim()
}
export function ids(value: unknown, allowEmpty = false, person = 'person'): string[] {
  if (!Array.isArray(value) || value.length > 500 || !value.every(isUuid))
    throw new Error(`Choose valid ${person}s for this session.`)
  if (!allowEmpty && !value.length)
    throw new Error(`Choose at least one ${person} for this session.`)
  if (new Set(value).size !== value.length)
    throw new Error(`Choose each ${person} only once.`)
  return value
}
export function strings(value: unknown, max = 50): string[] {
  if (!Array.isArray(value) || value.length > max) throw new Error('Check the list.')
  return value.map((v) => text(v, 1000, true))
}
export function resources(value: unknown): LearningResource[] {
  if (!Array.isArray(value) || value.length > 30) throw new Error('Use at most 30 resources.')
  return value.map((v) => {
    const r = object(v)
    const title = text(r.title, 200, true)
    if (r.file_id !== undefined) {
      if (!isUuid(r.file_id) || r.url) throw new Error('Choose a valid file.')
      return { title, file_id: r.file_id }
    }
    return { title, url: safeResourceUrl(r.url, true) }
  })
}
export function version(value: unknown) {
  if (!Number.isSafeInteger(value) || Number(value) < 0) throw new Error('Refresh before saving.')
  return Number(value)
}
export function validateActivity(value: unknown) {
  const b = object(value)
  if (
    !isUuid(b.plan_id) ||
    !Number.isSafeInteger(b.unit_index) ||
    Number(b.unit_index) < 0 ||
    Number(b.unit_index) > 59 ||
    typeof b.archived !== 'boolean'
  )
    throw new Error('Choose a curriculum unit.')
  return {
    plan_id: b.plan_id,
    unit_index: Number(b.unit_index),
    title: text(b.title, 160, true),
    instructions: text(b.instructions, 100000, true),
    goals: strings(b.goals),
    materials: text(b.materials, 5000),
    resources: resources(b.resources),
    archived: b.archived,
  }
}
export function validateSession(value: unknown) {
  const b = object(value)
  const hasActivityId = isUuid(b.activity_id)
  const title = typeof b.title === 'string' ? text(b.title, 200, true) : ''
  const topic = typeof b.topic === 'string' ? text(b.topic, 200, true) : ''
  const custom_topic = typeof b.custom_topic === 'string' ? text(b.custom_topic, 200, true) : ''
  const customTitle = title || topic || custom_topic

  if (!isUuid(b.class_id)) {
    throw new Error('Choose a class.')
  }
  if (!hasActivityId && !customTitle) {
    throw new Error('Choose an activity or enter a class topic.')
  }
  if (!['planned', 'completed', 'cancelled'].includes(String(b.status))) {
    throw new Error('Choose a valid session status.')
  }
  const starts = text(b.starts_at, 50, true),
    ends = text(b.ends_at, 50, true),
    timezone = text(b.timezone, 100, true)
  if (
    !Number.isFinite(Date.parse(starts)) ||
    !Number.isFinite(Date.parse(ends)) ||
    Date.parse(ends) <= Date.parse(starts) ||
    Date.parse(ends) - Date.parse(starts) > 86400000
  )
    throw new Error('Choose a session duration between one minute and 24 hours.')
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone })
  } catch {
    throw new Error('Choose a valid timezone.')
  }
  const adaptations =
    b.adaptations && typeof b.adaptations === 'object' && !Array.isArray(b.adaptations)
      ? (b.adaptations as Record<string, unknown>)
      : {}
  const student_ids = ids(b.student_ids, false, 'student')
  const clean: Record<string, string> = {}
  for (const [id, note] of Object.entries(adaptations)) {
    if (!student_ids.includes(id)) throw new Error('Adaptations must belong to a session learner.')
    clean[id] = text(note, 2000)
  }
  return {
    class_id: b.class_id,
    activity_id: hasActivityId ? b.activity_id : null,
    title: customTitle || undefined,
    topic: topic || customTitle || undefined,
    custom_topic: custom_topic || customTitle || undefined,
    materials: typeof b.materials === 'string' && b.materials.trim() ? text(b.materials, 5000) : undefined,
    student_ids,
    guide_ids: ids(b.guide_ids, false, 'teacher'),
    starts_at: new Date(starts).toISOString(),
    ends_at: new Date(ends).toISOString(),
    timezone,
    status: b.status,
    private_notes: typeof b.private_notes === 'string' ? text(b.private_notes, 5000) : '',
    adaptations: clean,
  }
}
export function validateRecord(value: unknown) {
  const b = object(value)
  if (
    !ATTENDANCE.includes(String(b.attendance)) ||
    !COMPLETION.includes(String(b.completion)) ||
    !UNDERSTANDING.includes(String(b.understanding))
  )
    throw new Error('Choose attendance, completion and understanding separately.')
  return {
    attendance: b.attendance,
    completion: b.completion,
    understanding: b.understanding,
    goal_refs: strings(b.goal_refs),
    private_note: text(b.private_note, 5000),
    student_feedback: text(b.student_feedback, 5000),
    family_update: text(b.family_update, 5000),
  }
}
// Adaptations are teacher-private; students receive only instructions and explicitly selected feedback.
export function safeStudentSession(s: LearningSession) {
  const snap = s.activity_snapshot || {
    title: (s as any).title || (s as any).custom_topic || 'Session',
    instructions: '',
    goals: [],
    materials: '',
    resources: [],
  }
  return {
    id: s.id,
    class_id: s.class_id,
    starts_at: s.starts_at,
    ends_at: s.ends_at,
    timezone: s.timezone,
    status: s.status,
    activity: {
      title: snap.title || (s as any).title || (s as any).custom_topic || 'Session',
      instructions: snap.instructions || '',
      goals: snap.goals || [],
      materials: snap.materials || '',
      resources: snap.resources || [],
    },
  }
}
export function studentRecord(r: LearningRecord) {
  return {
    session_id: r.session_id,
    completion: r.completion,
    understanding: r.understanding,
    goal_refs: r.goal_refs,
    student_feedback: r.student_feedback,
  }
}
export function safeFamilyUpdate(r: FamilyUpdate) {
  return {
    id: r.id,
    session_id: r.session_id,
    student_id: r.student_id,
    title: r.title,
    body: r.body,
    completion: r.completion,
    understanding: r.understanding,
    goals: r.goals,
    published_at: r.published_at,
  }
}
export function zonedInput(iso: string, zone: string) {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const get = (k: string) => p.find((x) => x.type === k)?.value
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}
export function zonedIso(input: string, zone: string) {
  let guess = Date.parse(input + 'Z')
  if (!Number.isFinite(guess)) throw new Error('Choose a valid date and time.')
  for (let i = 0; i < 3; i++) {
    const rendered = zonedInput(new Date(guess).toISOString(), zone)
    const delta = Date.parse(input + 'Z') - Date.parse(rendered + 'Z')
    if (!delta) return new Date(guess).toISOString()
    guess += delta
  }
  throw new Error('This local time does not exist because the clocks change. Choose another time.')
}
