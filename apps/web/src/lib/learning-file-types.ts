// Single source of truth for what /api/learning-files accepts. Dependency-free so both the
// upload route and client pickers can import it.

export const ALLOWED_LEARNING_FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const

// Voice reflections: match only the base type, since browsers append codec parameters
// (e.g. "audio/webm;codecs=opus").
export const AUDIO_TYPE_PATTERN = /^audio\/(webm|ogg|mp4|mpeg|wav|x-m4a|aac)(;|$)/

export const AUDIO_ACCEPT_TYPES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/x-m4a',
  'audio/aac',
] as const

export const isAudioLearningFileType = (mime: string | null | undefined): boolean =>
  typeof mime === 'string' && AUDIO_TYPE_PATTERN.test(mime)

// Recorded video: match mp4, webm, quicktime (mov) with optional codec parameters
export const VIDEO_TYPE_PATTERN = /^video\/(mp4|webm|quicktime)(;|$)/

export const VIDEO_ACCEPT_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
] as const

export const isVideoLearningFileType = (mime: string | null | undefined): boolean =>
  typeof mime === 'string' && VIDEO_TYPE_PATTERN.test(mime)

export const isAllowedLearningFileType = (mime: string | null | undefined): boolean =>
  typeof mime === 'string' &&
  ((ALLOWED_LEARNING_FILE_TYPES as readonly string[]).includes(mime) ||
    isAudioLearningFileType(mime) ||
    isVideoLearningFileType(mime))

export const LEARNING_FILE_TYPE_ERROR =
  'Upload a PDF, image, audio clip, video file, text file, Word document, spreadsheet or slide deck.'

/** Value for <input accept>: every allowed type, never a wildcard like image/*. */
export const acceptAttribute = [
  ...ALLOWED_LEARNING_FILE_TYPES,
  ...AUDIO_ACCEPT_TYPES,
  ...VIDEO_ACCEPT_TYPES,
].join(',')
