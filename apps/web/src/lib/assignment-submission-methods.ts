export type SubmissionMethodType =
  | 'recorded_video'
  | 'photo_evidence'
  | 'document_pdf'
  | 'whiteboard_drawing'
  | 'live_quiz'
  | 'voice_memo'
  | 'project_link'
  | 'text_journal'

export function isSubmissionMethodValid(
  method: SubmissionMethodType,
  data: {
    attachmentUrl?: string
    linkUrl?: string
    textResponse?: string
    quizAnswers?: Record<string, unknown>
  },
): boolean {
  const att = (data.attachmentUrl || '').trim()
  const link = (data.linkUrl || '').trim()
  const text = (data.textResponse || '').trim()
  const hasQuiz = data.quizAnswers ? Object.keys(data.quizAnswers).length > 0 : false

  switch (method) {
    case 'document_pdf':
      return Boolean(att || link || text)
    case 'voice_memo':
      return Boolean(att || link)
    case 'photo_evidence':
      return Boolean(att || link)
    case 'recorded_video':
      return Boolean(att || link)
    case 'project_link':
      return Boolean(link)
    case 'text_journal':
      return Boolean(text)
    case 'whiteboard_drawing':
      return Boolean(att || text || link)
    case 'live_quiz':
      return Boolean(hasQuiz || text)
    default:
      return false
  }
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return ''
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

export function formatAudioSeconds(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

export function autoPrefixUrl(url: string): string {
  const trimmed = url.trim()
  if (trimmed && !/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`
  }
  return trimmed
}
