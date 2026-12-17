import { isUuid, safeResourceUrl } from './curriculum'
export type LearningResource = { title: string; url?: string; file_id?: string; kind?: string; type?: string }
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
  activity_snapshot: LearningActivity & { meeting_url?: string | null }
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
    if (r.file_id !== undefined && r.file_id !== null) {
      if (!isUuid(r.file_id)) throw new Error('Choose a valid file.')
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
  const title = typeof b.title === 'string' && b.title.trim() ? text(b.title, 200, false) : ''
  const topic = typeof b.topic === 'string' && b.topic.trim() ? text(b.topic, 200, false) : ''
  const custom_topic = typeof b.custom_topic === 'string' && b.custom_topic.trim() ? text(b.custom_topic, 200, false) : ''
  const customTitle = title || topic || custom_topic

  if (!isUuid(b.class_id)) {
    throw new Error('Choose a class.')
  }
  if (!hasActivityId && !customTitle) {
    throw new Error('Choose a curriculum activity or enter a session topic/title (topic or activity required).')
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
    resources: Array.isArray(b.resources) ? resources(b.resources) : [],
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
export function normalizeTimeZone(zone?: string | null): string {
  if (!zone || typeof zone !== 'string') return 'America/New_York'
  const trimmed = zone.trim()
  if (!trimmed) return 'America/New_York'

  const upper = trimmed.toUpperCase()
  const map: Record<string, string> = {
    CST: 'America/Chicago',
    CDT: 'America/Chicago',
    CT: 'America/Chicago',
    EST: 'America/New_York',
    EDT: 'America/New_York',
    ET: 'America/New_York',
    PST: 'America/Los_Angeles',
    PDT: 'America/Los_Angeles',
    PT: 'America/Los_Angeles',
    MST: 'America/Denver',
    MDT: 'America/Denver',
    MT: 'America/Denver',
    AKST: 'America/Anchorage',
    AKDT: 'America/Anchorage',
    HST: 'Pacific/Honolulu',
    HDT: 'Pacific/Honolulu',
  }
  if (map[upper]) return map[upper]

  try {
    new Intl.DateTimeFormat('en', { timeZone: trimmed })
    return trimmed
  } catch {
    return 'America/New_York'
  }
}
export function zonedInput(iso: string, zone: string) {
  const normalizedZone = normalizeTimeZone(zone)
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: normalizedZone,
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
  const normalizedZone = normalizeTimeZone(zone)
  let guess = Date.parse(input + 'Z')
  if (!Number.isFinite(guess)) throw new Error('Choose a valid date and time.')
  for (let i = 0; i < 3; i++) {
    const rendered = zonedInput(new Date(guess).toISOString(), normalizedZone)
    const delta = Date.parse(input + 'Z') - Date.parse(rendered + 'Z')
    if (!delta) return new Date(guess).toISOString()
    guess += delta
  }
  throw new Error('This local time does not exist because the clocks change. Choose another time.')
}

const toMs = (date: string) => {
  const d = typeof date === 'string' && date.includes('T') ? date.slice(0, 10) : date
  return Date.parse(`${d}T00:00:00Z`)
}
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function addDays(date: string, days: number) {
  const d = typeof date === 'string' && date.includes('T') ? date.slice(0, 10) : date
  return fromMs(toMs(d) + days * 86400000)
}

export function mondayOf(date: string) {
  const d = typeof date === 'string' && date.includes('T') ? date.slice(0, 10) : date
  const sinceMonday = (new Date(toMs(d)).getUTCDay() + 6) % 7
  return addDays(d, -sinceMonday)
}

export type SubjectCadenceConfig = {
  id?: string
  name: string
  preferred_days?: string[]
  default_time?: string
  duration_minutes?: number
  guide_id?: string
  notes?: string
}

export type ClassForScheduleGeneration = {
  id: string
  name?: string
  student_ids: string[]
  guide_ids: string[]
  custom_subjects?: SubjectCadenceConfig[]
}

export type GeneratedSessionDraft = {
  class_id: string
  activity_id: null
  title: string
  topic: string
  custom_topic: string
  student_ids: string[]
  guide_ids: string[]
  starts_at: string
  ends_at: string
  timezone: string
  status: 'planned'
  private_notes: string
  adaptations: Record<string, string>
  activity_snapshot: {
    id: string
    school_id: string | null
    plan_id: null
    unit_index: null
    unit_title: null
    title: string
    instructions: string
    goals: string[]
    materials: string
    resources: LearningResource[]
    archived: boolean
    version: number
  }
}

const DAY_INDEX: Record<string, number> = {
  monday: 0,
  tuesday: 1,
  wednesday: 2,
  thursday: 3,
  friday: 4,
  saturday: 5,
  sunday: 6,
}

// getUTCDay(): 0 = Sunday .. 6 = Saturday
const WEEKDAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

export function generateSubjectSeriesDrafts(opts: {
  cls: ClassForScheduleGeneration
  title: string
  startDate: string
  daysOfWeek: string[]
  time: string
  durationMinutes?: number
  totalSessions?: number
  endDate?: string
  timeZone: string
  schoolId?: string | null
}): GeneratedSessionDraft[] {
  const {
    cls,
    title,
    startDate,
    daysOfWeek,
    time,
    durationMinutes,
    totalSessions,
    endDate,
    timeZone,
    schoolId = null,
  } = opts || ({} as typeof opts)

  if (!cls || !Array.isArray(cls.student_ids) || cls.student_ids.length === 0) {
    throw new Error('Class must have at least one enrolled student to generate calendar sessions.')
  }
  if (!Array.isArray(cls.guide_ids) || cls.guide_ids.length === 0) {
    throw new Error('Class must have at least one educator assigned to generate calendar sessions.')
  }

  const seriesTitle = typeof title === 'string' ? title.trim() : ''
  if (!seriesTitle) {
    throw new Error('Enter a subject or topic title for this series.')
  }

  const zone = typeof timeZone === 'string' && timeZone.trim() ? timeZone.trim() : 'America/Toronto'

  const rawStart = typeof startDate === 'string' && startDate.includes('T') ? startDate.slice(0, 10) : startDate
  if (typeof rawStart !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(rawStart)) {
    throw new Error('Choose a valid start date for this series.')
  }

  const timeStrRaw = typeof time === 'string' ? time.trim() : ''
  const timeMatch = timeStrRaw.match(/^(\d{1,2}):([0-5][0-9])$/)
  if (!timeMatch || Number(timeMatch[1]) > 23) {
    throw new Error('Choose a valid start time in HH:MM format.')
  }
  const timeStr = `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`

  const duration =
    typeof durationMinutes === 'number' && durationMinutes > 0 ? durationMinutes : 60

  const wantedDays = new Set(
    (Array.isArray(daysOfWeek) ? daysOfWeek : [])
      .map((d) => (typeof d === 'string' ? d.toLowerCase().trim() : ''))
      .filter((d) => d in DAY_INDEX),
  )
  if (wantedDays.size === 0) {
    throw new Error('Choose at least one day of the week for this series.')
  }

  const useCount = typeof totalSessions === 'number' && Number.isFinite(totalSessions) && totalSessions >= 1
  const targetCount = useCount ? Math.floor(totalSessions as number) : 0
  const rawEnd =
    typeof endDate === 'string' && endDate.includes('T') ? endDate.slice(0, 10) : endDate
  const hasEnd = !useCount && typeof rawEnd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawEnd)
  if (!useCount && !hasEnd) {
    throw new Error('Choose a number of sessions or an end date for this series.')
  }

  const drafts: GeneratedSessionDraft[] = []
  let cursor = rawStart
  for (let i = 0; i < 1000; i++) {
    if (useCount && drafts.length >= targetCount) break
    if (hasEnd && cursor > (rawEnd as string)) break

    const weekdayName = WEEKDAY_NAMES[new Date(Date.parse(`${cursor}T00:00:00Z`)).getUTCDay()]
    if (wantedDays.has(weekdayName)) {
      const localInput = `${cursor}T${timeStr}`
      let starts_at: string | null = null
      try {
        starts_at = zonedIso(localInput, zone)
      } catch {
        starts_at = null
      }
      if (starts_at) {
        const ends_at = new Date(Date.parse(starts_at) + duration * 60000).toISOString()
        drafts.push({
          class_id: cls.id,
          activity_id: null,
          title: seriesTitle,
          topic: seriesTitle,
          custom_topic: seriesTitle,
          student_ids: cls.student_ids,
          guide_ids: cls.guide_ids,
          starts_at,
          ends_at,
          timezone: zone,
          status: 'planned',
          private_notes: `Subject: ${seriesTitle}`,
          adaptations: {},
          activity_snapshot: {
            id: globalThis.crypto?.randomUUID
              ? globalThis.crypto.randomUUID()
              : `standalone-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            school_id: schoolId,
            plan_id: null,
            unit_index: null,
            unit_title: null,
            title: seriesTitle,
            instructions: '',
            goals: [],
            materials: '',
            resources: [],
            archived: false,
            version: 1,
          },
        })
      }
    }
    cursor = addDays(cursor, 1)
  }

  return drafts
}

export function generateClassScheduleDrafts(
  first:
    | {
        classItem?: ClassForScheduleGeneration
        cls?: ClassForScheduleGeneration
        school_class?: ClassForScheduleGeneration
        weekOf?: string
        weekDate?: string
        week_start?: string
        week_monday?: string
        target_date?: string
        targetDate?: string
        timeZone?: string
        timezone?: string
        time_zone?: string
        existingSessions?: Array<{
          id?: string
          class_id: string
          starts_at: string
          title?: string
          custom_topic?: string
          topic?: string
          activity_snapshot?: { title?: string } | null
        }>
        existing_sessions?: Array<{
          id?: string
          class_id: string
          starts_at: string
          title?: string
          custom_topic?: string
          topic?: string
          activity_snapshot?: { title?: string } | null
        }>
      }
    | ClassForScheduleGeneration
    | undefined
    | null,
  weekMondayArg?: string,
  zoneArg?: string,
  existingArg?: Array<{
    id?: string
    class_id: string
    starts_at: string
    title?: string
    custom_topic?: string
    topic?: string
    activity_snapshot?: { title?: string } | null
  }>,
): GeneratedSessionDraft[] {
  let classItem: ClassForScheduleGeneration | undefined
  let weekOf = '2026-10-05'
  let timeZone = 'America/Toronto'
  let existingSessions: Array<{
    id?: string
    class_id: string
    starts_at: string
    title?: string
    custom_topic?: string
    topic?: string
    activity_snapshot?: { title?: string } | null
  }> = []

  if (first && typeof first === 'object') {
    if ('classItem' in first || 'cls' in first || 'school_class' in first) {
      const p = first as Record<string, any>
      classItem = p.classItem || p.cls || p.school_class
      weekOf = p.weekOf || p.weekDate || p.week_start || p.week_monday || p.target_date || p.targetDate || weekOf
      timeZone = p.timeZone || p.timezone || p.time_zone || timeZone
      existingSessions = p.existingSessions || p.existing_sessions || []
    } else if (
      'weekOf' in first ||
      'weekDate' in first ||
      'week_start' in first ||
      'week_monday' in first ||
      'target_date' in first ||
      'targetDate' in first ||
      'existingSessions' in first ||
      'existing_sessions' in first
    ) {
      const p = first as Record<string, any>
      classItem = undefined
      weekOf = p.weekOf || p.weekDate || p.week_start || p.week_monday || p.target_date || p.targetDate || weekOf
      timeZone = p.timeZone || p.timezone || p.time_zone || timeZone
      existingSessions = p.existingSessions || p.existing_sessions || []
    } else {
      classItem = first as ClassForScheduleGeneration
      if (weekMondayArg) weekOf = weekMondayArg
      if (zoneArg) timeZone = zoneArg
      if (existingArg) existingSessions = existingArg
    }
  } else {
    classItem = undefined
    if (weekMondayArg) weekOf = weekMondayArg
    if (zoneArg) timeZone = zoneArg
    if (existingArg) existingSessions = existingArg
  }

  if (!classItem || !Array.isArray(classItem.student_ids) || classItem.student_ids.length === 0) {
    throw new Error('Class must have at least one enrolled student to generate calendar sessions.')
  }
  if (!Array.isArray(classItem.guide_ids) || classItem.guide_ids.length === 0) {
    throw new Error('Class must have at least one educator assigned to generate calendar sessions.')
  }

  const rawWeek = weekOf
  const weekParam = typeof rawWeek === 'string' && rawWeek.includes('T') ? rawWeek.slice(0, 10) : rawWeek
  const weekMonday = mondayOf(weekParam)
  const drafts: GeneratedSessionDraft[] = []

  const subjects = classItem.custom_subjects || []
  for (const subject of subjects) {
    const name = subject.name?.trim()
    if (!name || !subject.preferred_days?.length || !subject.default_time?.trim()) {
      continue
    }

    let timeStr = subject.default_time.trim()
    const m = timeStr.match(/^(\d{1,2}):([0-5][0-9])$/)
    if (m) {
      timeStr = `${m[1].padStart(2, '0')}:${m[2]}`
    } else {
      continue
    }

    const duration =
      typeof subject.duration_minutes === 'number' && subject.duration_minutes > 0
        ? subject.duration_minutes
        : 45

    const guide_ids = subject.guide_id ? [subject.guide_id] : classItem.guide_ids

    for (const day of subject.preferred_days) {
      const dayKey = day.toLowerCase().trim()
      const offset = DAY_INDEX[dayKey]
      if (offset === undefined) continue

      const dateStr = addDays(weekMonday, offset)
      const localInput = `${dateStr}T${timeStr}`
      let starts_at: string
      try {
        starts_at = zonedIso(localInput, timeZone)
      } catch {
        continue
      }
      const ends_at = new Date(Date.parse(starts_at) + duration * 60000).toISOString()

      const isDuplicate = existingSessions.some((s) => {
        if (s.class_id !== classItem.id) return false
        if (s.starts_at !== starts_at) return false
        const t = (s.title || s.custom_topic || (s as any).topic || s.activity_snapshot?.title || '').trim().toLowerCase()
        return t === name.toLowerCase()
      })

      const inBatch = drafts.some((d) => {
        return (
          d.class_id === classItem.id &&
          d.starts_at === starts_at &&
          d.title.toLowerCase() === name.toLowerCase()
        )
      })

      if (isDuplicate || inBatch) continue

      drafts.push({
        class_id: classItem.id,
        activity_id: null,
        title: name,
        topic: name,
        custom_topic: name,
        student_ids: classItem.student_ids,
        guide_ids,
        starts_at,
        ends_at,
        timezone: timeZone,
        status: 'planned',
        private_notes: subject.notes ? `Subject: ${name}\n${subject.notes}` : `Subject: ${name}`,
        adaptations: {},
        activity_snapshot: {
          id: globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `standalone-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          school_id: null,
          plan_id: null,
          unit_index: null,
          unit_title: null,
          title: name,
          instructions: '',
          goals: [],
          materials: '',
          resources: [],
          archived: false,
          version: 1,
        },
      })
    }
  }

  return drafts
}
