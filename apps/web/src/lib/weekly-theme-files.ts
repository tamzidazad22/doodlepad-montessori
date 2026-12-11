// Pure rules for weekly theme thumbnails and attachments. No server-only or Supabase imports.

export const THEME_FILE_BUCKET = 'learning-resources'
export const THEME_FILE_PREFIX = 'weekly-themes'
export const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
export const MAX_ATTACHMENTS = 10

export const THUMBNAIL_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const
export const ATTACHMENT_TYPES = [
  ...THUMBNAIL_TYPES,
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const

/** `url` is a short-lived signed link added when a theme is read; it is never stored. */
export type ThemeAttachment = { name: string; path: string; size: number; type: string; url?: string }
export type ThemeFileKind = 'thumbnail' | 'attachment'

const CONTROL_OR_SLASH = new RegExp('[\u0000-\u001f/\\\\]', 'g')

export const cleanFileName = (name: unknown) =>
  (typeof name === 'string' ? name : '')
    .normalize('NFKD')
    .replace(/[ -⁯ ]/g, ' ')
    .replace(CONTROL_OR_SLASH, '')
    .trim()
    .slice(0, 200) || 'Attachment'

/** The storage folder every file of a school lives under. Paths outside it are refused. */
export const themeFileFolder = (schoolId: string) => `${THEME_FILE_PREFIX}/${schoolId}/`

export function pathBelongsToSchool(path: unknown, schoolId: string): path is string {
  return (
    typeof path === 'string' &&
    path.startsWith(themeFileFolder(schoolId)) &&
    !path.includes('..') &&
    path.length <= 400
  )
}

export type FileCheck = { ok: true } | { ok: false; status: number; error: string }

export function checkThemeUpload(kind: unknown, file: { size: number; type: string }): FileCheck {
  if (kind !== 'thumbnail' && kind !== 'attachment') return { ok: false, status: 400, error: 'Choose what to upload.' }
  if (!file.size || file.size <= 0) return { ok: false, status: 400, error: 'Choose a file to upload.' }
  if (kind === 'thumbnail') {
    if (!(THUMBNAIL_TYPES as readonly string[]).includes(file.type))
      return { ok: false, status: 415, error: 'The thumbnail must be a JPG, PNG, WebP or GIF image.' }
    if (file.size > MAX_THUMBNAIL_BYTES) return { ok: false, status: 413, error: 'The thumbnail must be under 5 MB.' }
    return { ok: true }
  }
  if (!(ATTACHMENT_TYPES as readonly string[]).includes(file.type))
    return { ok: false, status: 415, error: 'Attach an image, PDF, text, Word, PowerPoint or Excel file.' }
  if (file.size > MAX_ATTACHMENT_BYTES) return { ok: false, status: 413, error: 'Each attachment must be under 10 MB.' }
  return { ok: true }
}

/**
 * Cleans a list of attachments from a request. Anything that is not a well-formed
 * {name, path, size, type} is an error; the list is capped at MAX_ATTACHMENTS.
 */
export function normalizeAttachments(
  raw: unknown,
): { ok: true; value: ThemeAttachment[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, value: [] }
  if (!Array.isArray(raw)) return { ok: false, error: 'Attachments must be a list.' }
  if (raw.length > MAX_ATTACHMENTS) return { ok: false, error: `Attach up to ${MAX_ATTACHMENTS} files.` }
  const out: ThemeAttachment[] = []
  for (const item of raw) {
    const it = item && typeof item === 'object' && !Array.isArray(item) ? (item as Record<string, unknown>) : null
    if (
      !it ||
      typeof it.path !== 'string' ||
      !it.path ||
      typeof it.name !== 'string' ||
      typeof it.size !== 'number' ||
      !Number.isFinite(it.size) ||
      it.size < 0 ||
      typeof it.type !== 'string'
    )
      return { ok: false, error: 'An attachment is missing its details.' }
    out.push({ name: cleanFileName(it.name), path: it.path, size: Math.round(it.size), type: it.type.slice(0, 120) })
  }
  return { ok: true, value: out }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
