export type { TemplateType, TemplateMaterial } from '@/lib/template-doctor'

export type AuditChecklist = {
  wheelchair_access: boolean
  tactile_paving: boolean
  sensory_friendly: boolean
  multilingual_signs: boolean
  free_public_access: boolean
  location_name: string
  city_country: string
}

export type AssignmentDefinition = {
  id?: string
  school_id?: string
  class_id?: string | null
  session_id?: string | null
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
  allow_peer_showcase: boolean
  template_materials?: import('@/lib/template-doctor').TemplateMaterial[]
  created_by?: string | null
  created_at?: string
  updated_at?: string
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
