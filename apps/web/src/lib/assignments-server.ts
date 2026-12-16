import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { TemplateMaterial } from '@/lib/template-doctor'

export type { TemplateMaterial } from '@/lib/template-doctor'

export type AssignmentRow = {
  id: string
  school_id: string
  class_id: string | null
  session_id: string | null
  session_ids?: string[]
  title: string
  subject: string
  instructions: string
  objectives: string[]
  submission_types: string[]
  grading_type: 'mastery' | 'points' | 'complete'
  points: number
  due_date: string | null
  status: 'draft' | 'published' | 'archived'
  quiz_data: unknown[]
  allow_peer_showcase: boolean
  template_materials: TemplateMaterial[]
  created_by: string | null
  created_at: string
  updated_at: string
}

export type AuditChecklist = {
  wheelchair_access: boolean
  tactile_paving: boolean
  sensory_friendly: boolean
  multilingual_signs: boolean
  free_public_access: boolean
  location_name: string
  city_country: string
}

export type CommunityGalleryCard = {
  id: string
  student_id: string
  student_name: string
  location_name: string
  city_country: string
  photos: string[]
  video_url: string | null
  reflection_text: string
  audit_checklist: AuditChecklist | null
  badges: string[]
  submitted_at: string
}

export function extractAuditChecklist(
  quiz_answers: Record<string, unknown> | null | undefined,
): AuditChecklist | null {
  if (!quiz_answers || typeof quiz_answers !== 'object') return null
  const raw = quiz_answers._audit_checklist ?? quiz_answers.audit_checklist ?? quiz_answers
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (typeof r.location_name !== 'string' || typeof r.city_country !== 'string') return null
  return {
    wheelchair_access: r.wheelchair_access === true,
    tactile_paving: r.tactile_paving === true,
    sensory_friendly: r.sensory_friendly === true,
    multilingual_signs: r.multilingual_signs === true,
    free_public_access: r.free_public_access === true,
    location_name: r.location_name.trim(),
    city_country: r.city_country.trim(),
  }
}

export function canAccessPeerShowcase(
  assignment: { allow_peer_showcase?: boolean | null; due_date?: string | null } | null | undefined,
  studentSubmission: { status?: string | null } | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!assignment || assignment.allow_peer_showcase !== true) return false
  const hasSubmitted =
    !!studentSubmission &&
    (studentSubmission.status === 'submitted' || studentSubmission.status === 'reviewed')
  const isPastDue = assignment.due_date ? new Date(assignment.due_date) <= now : false
  return hasSubmitted || isPastDue
}

export function formatGalleryCard(
  submission: {
    id: string
    student_id: string
    response?: string | null
    attachments?: unknown[] | null
    quiz_answers?: Record<string, unknown> | null
    submitted_at?: string | null
  },
  studentName = 'Classmate',
): CommunityGalleryCard {
  const audit = extractAuditChecklist(submission.quiz_answers ?? {})

  const attachments = Array.isArray(submission.attachments) ? submission.attachments : []
  const photos: string[] = []
  let video_url: string | null = null

  for (const a of attachments) {
    if (a && typeof a === 'object') {
      const att = a as Record<string, unknown>
      const url = typeof att.url === 'string' ? att.url : ''
      const type = typeof att.type === 'string' ? att.type : ''
      const name = typeof att.name === 'string' ? att.name : ''
      if (
        type === 'video' ||
        name.toLowerCase().includes('video') ||
        url.includes('loom.com') ||
        url.includes('youtube.com') ||
        url.includes('youtu.be') ||
        url.includes('vimeo.com')
      ) {
        if (!video_url) video_url = url
      } else if (
        url &&
        (type.startsWith('image') ||
          /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(url) ||
          name.toLowerCase().includes('photo') ||
          name.toLowerCase().includes('image'))
      ) {
        photos.push(url)
      } else if (url) {
        photos.push(url)
      }
    }
  }

  let reflectionText = typeof submission.response === 'string' ? submission.response : ''
  try {
    if (reflectionText.startsWith('{') && reflectionText.endsWith('}')) {
      const parsed = JSON.parse(reflectionText)
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.video_url === 'string' && !video_url) {
          video_url = parsed.video_url
        }
        if (typeof parsed.reflection === 'string') {
          reflectionText = parsed.reflection
        } else if (typeof parsed.content === 'string') {
          reflectionText = parsed.content
        }
      }
    }
  } catch {
    // raw text reflection
  }

  const badges: string[] = []
  if (audit) {
    if (audit.wheelchair_access) badges.push('Wheelchair Access')
    if (audit.tactile_paving) badges.push('Tactile Paving')
    if (audit.sensory_friendly) badges.push('Sensory Friendly')
    if (audit.multilingual_signs) badges.push('Multilingual Signs')
    if (audit.free_public_access) badges.push('Free Public Access')
  }

  return {
    id: submission.id,
    student_id: submission.student_id,
    student_name: studentName,
    location_name: audit?.location_name ?? 'Community Site',
    city_country: audit?.city_country ?? 'Global Community',
    photos,
    video_url,
    reflection_text: reflectionText,
    audit_checklist: audit,
    badges,
    submitted_at: submission.submitted_at ?? new Date().toISOString(),
  }
}

export function groupGalleryCardsByCity(
  cards: CommunityGalleryCard[],
): Record<string, CommunityGalleryCard[]> {
  const groups: Record<string, CommunityGalleryCard[]> = {}
  for (const card of cards) {
    const key = card.city_country || 'Global Community'
    if (!groups[key]) groups[key] = []
    groups[key].push(card)
  }
  return groups
}

export type SubmissionAttempt = {
  attempt_number: number
  submitted_at: string
  response: string
  attachments: unknown[]
  quiz_answers?: Record<string, unknown>
  submission_type: string
  status?: string
  score?: number | null
  mastery_rating?: number | null
  feedback?: string | null
}

export type SubmissionRow = {
  id: string
  assignment_id: string
  student_id: string
  school_id: string
  submission_type: string
  response: string
  attachments: unknown[]
  quiz_answers: Record<string, unknown>
  status: 'submitted' | 'reviewed' | 'revision_requested'
  score: number | null
  mastery_rating: number | null
  feedback: string | null
  revision_note: string | null
  submitted_at: string
  reviewed_at: string | null
  reviewed_by: string | null
  student_work_link?: string | null
  student_canvas_id?: string | null
}

export type CreateAssignmentPayload = {
  school_id: string
  class_id?: string | null
  session_id?: string | null
  session_ids?: string[]
  title: string
  subject?: string
  instructions?: string
  objectives?: string[]
  submission_types?: string[]
  grading_type?: 'mastery' | 'points' | 'complete'
  points?: number
  due_date?: string | null
  status?: 'draft' | 'published' | 'archived'
  quiz_data?: unknown[]
  allow_peer_showcase?: boolean
  template_materials?: TemplateMaterial[]
  created_by?: string | null
}

export type CreateSubmissionPayload = {
  assignment_id: string
  student_id: string
  school_id: string
  submission_type?: string
  response?: string
  attachments?: unknown[]
  quiz_answers?: Record<string, unknown>
  student_work_link?: string | null
  student_canvas_id?: string | null
}

export type GradeSubmissionPayload = {
  status: 'reviewed' | 'revision_requested'
  score?: number | null
  mastery_rating?: number | null
  feedback?: string | null
  revision_note?: string | null
  reviewed_by: string
}

export function extractLinkedSessionIds(
  quiz_data: unknown[] | undefined,
  defaultSessionId?: string | null,
): string[] {
  let session_ids: string[] = []
  if (Array.isArray(quiz_data)) {
    const linked = quiz_data.find(
      (item: any) =>
        item &&
        typeof item === 'object' &&
        item.type === 'linked_sessions' &&
        Array.isArray(item.session_ids),
    ) as { type: string; session_ids: string[] } | undefined
    if (linked) {
      session_ids = linked.session_ids.filter((id) => typeof id === 'string' && id.trim())
    }
  }
  if (session_ids.length === 0 && defaultSessionId) {
    session_ids = [defaultSessionId]
  }
  return session_ids
}

export async function fetchAssignments(
  db: SupabaseClient,
  schoolId: string,
  opts?: { classId?: string | null; sessionId?: string | null; status?: string | null },
): Promise<AssignmentRow[]> {
  let q = db.from('assignments').select('*').eq('school_id', schoolId)
  if (opts?.classId) q = q.eq('class_id', opts.classId)
  if (opts?.status) q = q.eq('status', opts.status)
  const { data, error } = await q.order('created_at', { ascending: false })
  if (error) throw new Error('Assignments could not be loaded.')
  const rows = ((data ?? []) as AssignmentRow[]).map((row) => ({
    ...row,
    session_ids: extractLinkedSessionIds(row.quiz_data, row.session_id),
  }))
  const filterSessionId = opts?.sessionId
  if (filterSessionId) {
    return rows.filter(
      (a) =>
        a.session_id === filterSessionId ||
        (Array.isArray(a.session_ids) && a.session_ids.includes(filterSessionId)),
    )
  }
  return rows
}

export async function fetchAssignment(
  db: SupabaseClient,
  schoolId: string,
  id: string,
): Promise<AssignmentRow | null> {
  const { data, error } = await db
    .from('assignments')
    .select('*')
    .eq('school_id', schoolId)
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error('Assignment could not be loaded.')
  if (!data) return null
  const row = data as AssignmentRow
  row.session_ids = extractLinkedSessionIds(row.quiz_data, row.session_id)
  return row
}

export async function createAssignment(
  db: SupabaseClient,
  payload: CreateAssignmentPayload,
): Promise<AssignmentRow> {
  const sessionIds = Array.isArray(payload.session_ids) ? payload.session_ids : undefined
  let quizData = Array.isArray(payload.quiz_data) ? [...payload.quiz_data] : []
  if (sessionIds && sessionIds.length > 0) {
    quizData = quizData.filter(
      (item: any) => !(item && typeof item === 'object' && item.type === 'linked_sessions'),
    )
    quizData.push({ type: 'linked_sessions', session_ids: sessionIds })
  }
  const firstSessionId = sessionIds && sessionIds.length > 0 ? sessionIds[0] : payload.session_id

  const { session_ids: _omittedSessionIds, ...cleanPayload } = payload
  const sanitized = {
    ...cleanPayload,
    session_id: firstSessionId ?? null,
    quiz_data: quizData,
    subject:
      typeof payload.subject === 'string' && payload.subject.trim()
        ? payload.subject.trim()
        : 'General',
    instructions: typeof payload.instructions === 'string' ? payload.instructions : '',
    template_materials: Array.isArray(payload.template_materials) ? payload.template_materials : [],
  }
  let { data, error } = await db
    .from('assignments')
    .insert(sanitized)
    .select()
    .single()

  if (error && error.code === '42703' && error.message?.includes('template_materials')) {
    const { template_materials: _omitted, ...fallbackPayload } = sanitized
    const retry = await db
      .from('assignments')
      .insert(fallbackPayload)
      .select()
      .single()
    data = retry.data
    error = retry.error
  }

  if (error) throw new Error(error.message || 'Assignment could not be saved.')
  const row = data as AssignmentRow
  if (!row.template_materials) {
    row.template_materials = []
  }
  row.session_ids = extractLinkedSessionIds(row.quiz_data, row.session_id)
  return row
}

export async function updateAssignment(
  db: SupabaseClient,
  schoolId: string,
  id: string,
  patch: Partial<CreateAssignmentPayload>,
): Promise<AssignmentRow> {
  const { session_ids: patchSessionIds, ...restPatch } = patch
  const patchCopy = { ...restPatch }

  if (Array.isArray(patchSessionIds)) {
    let existingQuizData: unknown[] = []
    if (Array.isArray(patchCopy.quiz_data)) {
      existingQuizData = [...patchCopy.quiz_data]
    } else {
      const existing = await fetchAssignment(db, schoolId, id)
      existingQuizData = Array.isArray(existing?.quiz_data) ? [...existing.quiz_data] : []
    }
    const cleanQuizData = existingQuizData.filter(
      (item: any) => !(item && typeof item === 'object' && item.type === 'linked_sessions'),
    )
    if (patchSessionIds.length > 0) {
      cleanQuizData.push({ type: 'linked_sessions', session_ids: patchSessionIds })
    }
    patchCopy.quiz_data = cleanQuizData
    if (patchCopy.session_id === undefined) {
      patchCopy.session_id = patchSessionIds[0] ?? null
    }
  }

  if (patchCopy.subject !== undefined) {
    patchCopy.subject =
      typeof patchCopy.subject === 'string' && patchCopy.subject.trim()
        ? patchCopy.subject.trim()
        : 'General'
  }
  if (patchCopy.instructions !== undefined) {
    patchCopy.instructions = typeof patchCopy.instructions === 'string' ? patchCopy.instructions : ''
  }
  let { data, error } = await db
    .from('assignments')
    .update({ ...patchCopy, updated_at: new Date().toISOString() })
    .eq('school_id', schoolId)
    .eq('id', id)
    .select()
    .single()

  if (error && error.code === '42703' && error.message?.includes('template_materials')) {
    const { template_materials: _omitted, ...fallbackPatch } = patchCopy
    const retry = await db
      .from('assignments')
      .update({ ...fallbackPatch, updated_at: new Date().toISOString() })
      .eq('school_id', schoolId)
      .eq('id', id)
      .select()
      .single()
    data = retry.data
    error = retry.error
  }

  if (error) throw new Error(error.message || 'Assignment could not be updated.')
  const row = data as AssignmentRow
  if (!row.template_materials) {
    row.template_materials = []
  }
  row.session_ids = extractLinkedSessionIds(row.quiz_data, row.session_id)
  return row
}

export async function fetchSubmissions(
  db: SupabaseClient,
  schoolId: string,
  assignmentId: string,
): Promise<SubmissionRow[]> {
  const { data, error } = await db
    .from('assignment_submissions')
    .select('*')
    .eq('school_id', schoolId)
    .eq('assignment_id', assignmentId)
    .order('submitted_at', { ascending: false })
  if (error) throw new Error('Submissions could not be loaded.')
  return (data ?? []) as SubmissionRow[]
}

export async function fetchStudentSubmission(
  db: SupabaseClient,
  schoolId: string,
  assignmentId: string,
  studentId: string,
): Promise<SubmissionRow | null> {
  const { data, error } = await db
    .from('assignment_submissions')
    .select('*')
    .eq('school_id', schoolId)
    .eq('assignment_id', assignmentId)
    .eq('student_id', studentId)
    .maybeSingle()
  if (error) throw new Error('Submission could not be loaded.')
  return data as SubmissionRow | null
}

export async function createSubmission(
  db: SupabaseClient,
  payload: CreateSubmissionPayload,
): Promise<SubmissionRow> {
  const { data: existing } = await db
    .from('assignment_submissions')
    .select('*')
    .eq('assignment_id', payload.assignment_id)
    .eq('student_id', payload.student_id)
    .maybeSingle()

  const nowIso = new Date().toISOString()
  let previousAttempts: SubmissionAttempt[] = []

  if (existing) {
    const existingAnswers = (existing.quiz_answers && typeof existing.quiz_answers === 'object')
      ? (existing.quiz_answers as Record<string, unknown>)
      : null

    if (existingAnswers && Array.isArray(existingAnswers._attempts) && existingAnswers._attempts.length > 0) {
      previousAttempts = [...(existingAnswers._attempts as SubmissionAttempt[])]
    } else {
      const cleanExistingQuizAnswers = existingAnswers ? { ...existingAnswers } : {}
      delete cleanExistingQuizAnswers._attempts

      previousAttempts = [
        {
          attempt_number: 1,
          submitted_at: existing.submitted_at || nowIso,
          response: existing.response || '',
          attachments: Array.isArray(existing.attachments) ? existing.attachments : [],
          quiz_answers: cleanExistingQuizAnswers,
          submission_type: existing.submission_type || 'text',
          status: existing.status,
          score: existing.score,
          mastery_rating: existing.mastery_rating,
          feedback: existing.feedback,
        },
      ]
    }

    const nextAttemptNumber = previousAttempts.length + 1
    const cleanPayloadQuizAnswers = payload.quiz_answers ? { ...payload.quiz_answers } : {}
    delete cleanPayloadQuizAnswers._attempts

    const currentAttempt: SubmissionAttempt = {
      attempt_number: nextAttemptNumber,
      submitted_at: nowIso,
      response: payload.response || '',
      attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
      quiz_answers: cleanPayloadQuizAnswers,
      submission_type: payload.submission_type || 'text',
    }
    const allAttempts = [...previousAttempts, currentAttempt]

    const updatedPayload = {
      ...payload,
      submitted_at: nowIso,
      status: 'submitted',
      quiz_answers: {
        ...(payload.quiz_answers || {}),
        _attempts: allAttempts,
      },
    }

    const { data, error } = await db
      .from('assignment_submissions')
      .upsert(updatedPayload, { onConflict: 'assignment_id,student_id' })
      .select()
      .single()
    if (error) throw new Error(error.message || 'Submission could not be saved.')
    return data as SubmissionRow
  } else {
    const cleanPayloadQuizAnswers = payload.quiz_answers ? { ...payload.quiz_answers } : {}
    delete cleanPayloadQuizAnswers._attempts

    const firstAttempt: SubmissionAttempt = {
      attempt_number: 1,
      submitted_at: nowIso,
      response: payload.response || '',
      attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
      quiz_answers: cleanPayloadQuizAnswers,
      submission_type: payload.submission_type || 'text',
    }

    const updatedPayload = {
      ...payload,
      submitted_at: nowIso,
      status: 'submitted',
      quiz_answers: {
        ...(payload.quiz_answers || {}),
        _attempts: [firstAttempt],
      },
    }

    const { data, error } = await db
      .from('assignment_submissions')
      .upsert(updatedPayload, { onConflict: 'assignment_id,student_id' })
      .select()
      .single()
    if (error) throw new Error(error.message || 'Submission could not be saved.')
    return data as SubmissionRow
  }
}

export async function gradeSubmission(
  db: SupabaseClient,
  schoolId: string,
  submissionId: string,
  grade: GradeSubmissionPayload,
): Promise<SubmissionRow> {
  const { data, error } = await db
    .from('assignment_submissions')
    .update({ ...grade, reviewed_at: new Date().toISOString() })
    .eq('school_id', schoolId)
    .eq('id', submissionId)
    .select()
    .single()
  if (error) throw new Error('Submission could not be graded.')
  return data as SubmissionRow
}
