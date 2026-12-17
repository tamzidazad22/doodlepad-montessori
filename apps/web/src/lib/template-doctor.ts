export type TemplateType =
  | 'google_slides'
  | 'google_docs'
  | 'google_sheets'
  | 'google_drawings'
  | 'pdf'
  | 'image'
  | 'generic'

export type TemplateMaterial = {
  id: string
  title: string
  url: string
  type: TemplateType
  doctored_url: string
  preview_url?: string
  allow_copy: boolean
  allow_whiteboard_annotation: boolean
}

export function extractGoogleDriveFileId(url: string): string | null {
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/)
  return match ? match[1] : null
}

export function detectTemplateType(url: string, title?: string): TemplateType {
  const target = `${url} ${title || ''}`
  try {
    const u = new URL(url, 'http://localhost')
    if (u.hostname === 'docs.google.com') {
      if (u.pathname.startsWith('/presentation/')) return 'google_slides'
      if (u.pathname.startsWith('/document/')) return 'google_docs'
      if (u.pathname.startsWith('/spreadsheets/')) return 'google_sheets'
      if (u.pathname.startsWith('/drawings/')) return 'google_drawings'
    }
  } catch {}
  if (/\.pdf(\b|\?|$)/i.test(target)) return 'pdf'
  if (/\.(jpg|jpeg|png|gif|webp|svg|bmp)(\b|\?|$)/i.test(target)) return 'image'
  return 'generic'
}

export function doctorTemplateUrl(
  url: string,
  mode: 'copy' | 'template_preview' = 'copy',
  title?: string,
): { doctoredUrl: string; previewUrl: string; type: TemplateType } {
  const type = detectTemplateType(url, title)
  const googleTypes: TemplateType[] = [
    'google_docs',
    'google_slides',
    'google_sheets',
    'google_drawings',
  ]

  if (!googleTypes.includes(type)) {
    return { doctoredUrl: url, previewUrl: url, type }
  }

  const fileId = extractGoogleDriveFileId(url)
  if (!fileId) return { doctoredUrl: url, previewUrl: url, type }

  let basePath: string
  if (type === 'google_docs') basePath = `/document/d/${fileId}`
  else if (type === 'google_slides') basePath = `/presentation/d/${fileId}`
  else if (type === 'google_sheets') basePath = `/spreadsheets/d/${fileId}`
  else basePath = `/drawings/d/${fileId}`

  const doctoredUrl = `https://docs.google.com${basePath}/copy`
  const previewUrl = `https://docs.google.com${basePath}/template/preview`

  // mode param controls which URL is the primary doctored URL, but we always expose both
  return {
    doctoredUrl: mode === 'template_preview' ? previewUrl : doctoredUrl,
    previewUrl,
    type,
  }
}

export function createTemplateMaterial(input: {
  title?: string
  url: string
  type?: TemplateType
  allowCopy?: boolean
  allowWhiteboardAnnotation?: boolean
}): TemplateMaterial {
  const { doctoredUrl, previewUrl, type } = doctorTemplateUrl(input.url, 'copy', input.title)
  const resolvedType = input.type || type
  return {
    id: crypto.randomUUID(),
    title: input.title?.trim() || 'Untitled',
    url: input.url,
    type: resolvedType,
    doctored_url: doctoredUrl,
    preview_url: previewUrl !== input.url ? previewUrl : undefined,
    allow_copy: input.allowCopy ?? true,
    allow_whiteboard_annotation: input.allowWhiteboardAnnotation ?? false,
  }
}

export function getMaterialPdfUrl(url: string, title?: string): string | null {
  const type = detectTemplateType(url, title)
  if (type === 'pdf') {
    return url
  }
  if (
    type === 'google_slides' ||
    type === 'google_docs' ||
    type === 'google_sheets' ||
    type === 'google_drawings'
  ) {
    return `/api/materials/convert-to-pdf?url=${encodeURIComponent(url)}`
  }
  return null
}

export function isConvertibleToSlate(url: string, title?: string): boolean {
  return getMaterialPdfUrl(url, title) !== null
}

export function getTemplateBadgeInfo(type: TemplateType): {

  label: string
  icon: string
  color: string
  description: string
} {
  switch (type) {
    case 'google_docs':
      return {
        label: 'Google Doc',
        icon: 'file-text',
        color: '#4285F4',
        description: 'Google Docs document',
      }
    case 'google_slides':
      return {
        label: 'Slides',
        icon: 'presentation',
        color: '#FBBC05',
        description: 'Google Slides presentation',
      }
    case 'google_sheets':
      return {
        label: 'Sheets',
        icon: 'table',
        color: '#34A853',
        description: 'Google Sheets spreadsheet',
      }
    case 'google_drawings':
      return {
        label: 'Drawing',
        icon: 'pen-tool',
        color: '#EA4335',
        description: 'Google Drawing',
      }
    case 'pdf':
      return { label: 'PDF', icon: 'file', color: '#FF5722', description: 'PDF document' }
    case 'image':
      return { label: 'Image', icon: 'image', color: '#9C27B0', description: 'Image file' }
    default:
      return { label: 'File', icon: 'link', color: '#607D8B', description: 'Linked resource' }
  }
}
