export const MASTERY_LEVELS = [
  { score: 0, label: 'Beginning', cue: 'Requires foundational guidance' },
  { score: 1, label: 'Developing', cue: 'Basic familiarity' },
  { score: 2, label: 'Approaching', cue: 'Applies with minor gaps' },
  { score: 3, label: 'Meets', cue: 'Solid mastery of objectives' },
  { score: 4, label: 'Exemplary', cue: 'Deep mastery & extension' },
] as const

export type AssignmentReviewDetails = {
  feedback?: string | null
  notes?: string | null
  revision_note?: string | null
  feedback_audio_url?: string | null
  feedback_video_url?: string | null
  student_work_link?: string | null
}

type SubmissionStatus = { status: string; submission_type: string }

export function assignmentWorkStatus(submission: SubmissionStatus | null | undefined) {
  if (!submission || submission.status === 'draft') return 'not_submitted'
  // Older saved slates have the default 'submitted' status but haven't been handed in.
  if (submission.submission_type === 'draft' && submission.status === 'submitted') {
    return 'not_submitted'
  }
  return submission.status
}

export function countAssignmentWork(submissions: SubmissionStatus[]) {
  let submittedCount = 0
  let needsReviewCount = 0
  let approvedCount = 0
  let revisionCount = 0

  for (const submission of submissions) {
    const status = assignmentWorkStatus(submission)
    if (status === 'not_submitted') continue
    submittedCount++
    if (status === 'submitted') needsReviewCount++
    if (status === 'reviewed') approvedCount++
    if (status === 'revision_requested') revisionCount++
  }

  return { submittedCount, needsReviewCount, approvedCount, revisionCount }
}

export function getGradeLabel(submission: { mastery_rating?: number | null; score?: number | null } | null) {
  if (submission?.mastery_rating != null) return `Level ${submission.mastery_rating}`
  if (submission?.score != null) return `${submission.score} pts`
  return null
}

export function getAssignmentFeedback(submission: AssignmentReviewDetails) {
  return submission.feedback?.trim() || submission.notes?.trim() || ''
}
