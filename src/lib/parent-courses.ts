export type ParentCourse = {
  id: string
  school_id: string
  title: string
  description: string | null
  montessori_topics: string[]
  status: 'draft' | 'published'
  created_by: string | null
  created_at: string
  updated_at: string | null
}

export type ParentModule = {
  id: string
  course_id: string
  school_id: string
  title: string
  description: string | null
  sort_order: number
  created_at: string
}

export type MaterialType = 'article' | 'video' | 'quiz'

export type ParentMaterial = {
  id: string
  module_id: string
  school_id: string
  type: MaterialType
  title: string
  content: string | null
  video_url: string | null
  sort_order: number
  created_at: string
}

export type ParentQuizQuestion = {
  id: string
  material_id: string
  question: string
  options: string[]
  correct_index: number
  sort_order: number
}

export type ParentProgress = {
  id: string
  parent_email: string
  module_id: string
  school_id: string
  completed_at: string | null
}

export type QuizAttempt = {
  id: string
  material_id: string
  parent_email: string
  answers: number[]
  score: number
  total: number
  passed: boolean
  attempted_at: string
}

export const MONTESSORI_TOPICS = [
  'Philosophy & Principles',
  'Prepared Environment',
  'Three-Period Lesson',
  'Sensitive Periods',
  'Practical Life',
  'Sensorial',
  'Language & Literacy',
  'Mathematics',
  'Cultural Studies',
  'Social-Emotional Development',
  'Parent Partnership',
  'Observation',
  'Other',
] as const

export function scoreQuizAttempt(
  questions: ParentQuizQuestion[],
  answers: number[],
): { score: number; total: number; passed: boolean } {
  const total = questions.length
  if (total === 0) return { score: 0, total: 0, passed: false }
  const score = questions.filter((q, i) => answers[i] === q.correct_index).length
  return { score, total, passed: score / total >= 0.6 }
}

export function isMicroschool(schoolModel: string | undefined): boolean {
  return schoolModel === 'microschool'
}

export function validateVideoUrl(url: string): boolean {
  if (!url) return false
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '')
    return (
      host === 'youtube.com' ||
      host === 'youtu.be' ||
      host === 'vimeo.com' ||
      host === 'loom.com' ||
      u.pathname.match(/\.(mp4|webm|ogg)$/) !== null
    )
  } catch {
    return false
  }
}
