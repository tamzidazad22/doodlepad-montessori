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
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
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

export const EXTENSION_MIME_FALLBACKS: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  webm: 'audio/webm',
  mp3: 'audio/mpeg',
  m4a: 'audio/x-m4a',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  aac: 'audio/aac',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
}

export function inferMimeTypeFromFilename(fileName: string | null | undefined): string | null {
  if (!fileName) return null
  const ext = fileName.split('.').pop()?.toLowerCase().trim()
  if (!ext) return null
  return EXTENSION_MIME_FALLBACKS[ext] || null
}

export function resolveLearningFileType(
  fileType: string | null | undefined,
  fileName: string | null | undefined,
): string | null {
  if (isAllowedLearningFileType(fileType)) {
    return fileType!
  }
  const inferred = inferMimeTypeFromFilename(fileName)
  if (inferred && isAllowedLearningFileType(inferred)) {
    return inferred
  }
  return null
}

export const LEARNING_FILE_TYPE_ERROR =
  'Upload a PDF, image, audio clip, video file, text file, Word document, spreadsheet or slide deck.'

/** Value for <input accept>: every allowed type, never a wildcard like image/*. */
export const acceptAttribute = [
  ...ALLOWED_LEARNING_FILE_TYPES,
  ...AUDIO_ACCEPT_TYPES,
  ...VIDEO_ACCEPT_TYPES,
].join(',')
