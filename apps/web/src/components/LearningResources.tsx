'use client'
import { useState } from 'react'
import {
  AlertCircle,
  Check,
  Download,
  ExternalLink,
  Eye,
  File,
  FileSpreadsheet,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Pencil,
  Play,
  Trash2,
  Video,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { LearningResource } from '@/lib/learning-workflow'

export function isImageResource(r: LearningResource): boolean {
  const target = (r.title || r.url || '').toLowerCase()
  return (
    target.endsWith('.png') ||
    target.endsWith('.jpg') ||
    target.endsWith('.jpeg') ||
    target.endsWith('.webp') ||
    target.endsWith('.gif') ||
    target.endsWith('.svg') ||
    target.includes('screenshot') ||
    target.includes('photo') ||
    target.includes('drawing')
  )
}

export function isVideoResource(r: LearningResource): boolean {
  const url = r.url || ''
  return (
    /youtube\.com\/watch\?v=/.test(url) ||
    /youtu\.be\//.test(url) ||
    /vimeo\.com\/\d+/.test(url)
  )
}

function getVideoEmbedUrl(r: LearningResource): string {
  const url = r.url || ''
  const ytWatch = url.match(/youtube\.com\/watch\?v=([\w-]+)/)
  if (ytWatch) return `https://www.youtube-nocookie.com/embed/${ytWatch[1]}`
  const ytShort = url.match(/youtu\.be\/([\w-]+)/)
  if (ytShort) return `https://www.youtube-nocookie.com/embed/${ytShort[1]}`
  const vimeo = url.match(/vimeo\.com\/(\d+)/)
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`
  return url
}

function getDocType(r: LearningResource): 'pdf' | 'sheet' | 'doc' | 'other' {
  const target = (r.title || r.url || '').toLowerCase()
  if (target.endsWith('.pdf')) return 'pdf'
  if (target.endsWith('.xlsx') || target.endsWith('.xls') || target.endsWith('.csv')) return 'sheet'
  if (
    target.endsWith('.docx') ||
    target.endsWith('.doc') ||
    target.endsWith('.pptx') ||
    target.endsWith('.txt')
  )
    return 'doc'
  return 'other'
}

export function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function ResourceLinks({
  items,
  emptyMessage,
  onRemove,
  columns = 2,
}: {
  items: LearningResource[]
  emptyMessage?: string
  onRemove?: (item: LearningResource, index: number) => void
  columns?: 2 | 3
}) {
  const [lightbox, setLightbox] = useState<{
    src: string
    title: string
    downloadUrl: string
  } | null>(null)
  const [videoModal, setVideoModal] = useState<{ embedUrl: string; title: string } | null>(null)
  const [pdfPreview, setPdfPreview] = useState<{ src: string; title: string } | null>(null)

  if (!items || items.length === 0) {
    if (emptyMessage) {
      return <p className="text-xs text-[var(--slate)]">{emptyMessage}</p>
    }
    return null
  }

  return (
    <>
      <div className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2${columns === 3 ? ' lg:grid-cols-3' : ''}`}>
        {items.map((r, i) => {
          const downloadUrl = r.file_id ? `/api/learning-files/${r.file_id}` : r.url || '#'
          const previewUrl = r.file_id ? `/api/learning-files/${r.file_id}?preview=1` : r.url || ''
          const isImage = isImageResource(r)
          const docType = getDocType(r)

          if (isVideoResource(r)) {
            return (
              <div
                key={i}
                className="flex items-center justify-between gap-3 rounded-[11px] border border-[var(--line)] bg-white p-2.5 shadow-sm transition hover:shadow"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-soft)] text-red-500">
                    <Video size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--navy)]" title={r.title || 'Video Material'}>
                      {r.title || 'Video Material'}
                    </p>
                    <span className="truncate block text-[10px] text-[var(--slate)]">Video</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setVideoModal({ embedUrl: getVideoEmbedUrl(r), title: r.title || 'Video Material' })}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-soft)] px-2 py-1 text-xs font-medium text-[var(--navy)] hover:bg-[var(--line)] shrink-0"
                  >
                    <Play size={12} />
                    Watch
                  </button>
                  {onRemove && (
                    <button
                      type="button"
                      onClick={() => onRemove(r, i)}
                      className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition shrink-0"
                      title="Remove material"
                      aria-label={`Remove ${r.title}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            )
          }

          if (isImage) {
            return (
              <div
                key={i}
                className="group relative flex flex-col overflow-hidden rounded-[11px] border border-[var(--line)] bg-white shadow-sm transition hover:shadow"
              >
                <div
                  className="relative aspect-video w-full cursor-pointer overflow-hidden bg-[var(--bg-soft)] flex items-center justify-center"
                  onClick={() => setLightbox({ src: previewUrl, title: r.title, downloadUrl })}
                  title="Click to view full screenshot"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt={r.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none'
                      const fallback =
                        e.currentTarget.parentElement?.querySelector('.img-fallback')
                      if (fallback) (fallback as HTMLElement).style.display = 'flex'
                    }}
                  />
                  <div className="img-fallback hidden h-full w-full flex-col items-center justify-center gap-1.5 p-3 text-[var(--slate)]">
                    <ImageIcon size={22} strokeWidth={1.5} />
                    <span className="text-[11px] font-medium truncate max-w-full">{r.title}</span>
                  </div>
                  <div className="absolute inset-0 bg-black/30 opacity-0 transition-opacity duration-150 group-hover:opacity-100 flex items-center justify-center gap-2 text-white">
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium backdrop-blur-xs">
                      <Maximize2 size={12} />
                      View
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 p-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[var(--navy)]" title={r.title}>
                      {r.title}
                    </p>
                    <span className="truncate block text-[10px] text-[var(--slate)]">Screenshot · Click to enlarge</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setLightbox({ src: previewUrl, title: r.title, downloadUrl })}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-soft)] px-2 py-1 text-xs font-medium text-[var(--navy)] hover:bg-[var(--line)]"
                      title="View full size"
                      aria-label={`View ${r.title}`}
                    >
                      <Eye size={12} />
                      View
                    </button>
                    <a
                      href={downloadUrl}
                      download={r.file_id ? r.title : undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center rounded-md p-1.5 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
                      title="Download file"
                      aria-label={`Download ${r.title}`}
                    >
                      <Download size={14} />
                    </a>
                    {onRemove && (
                      <button
                        type="button"
                        onClick={() => onRemove(r, i)}
                        className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition"
                        title="Remove material"
                        aria-label={`Remove ${r.title}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          }

          if (r.file_id) {
            return (
              <div
                key={i}
                className="flex items-center justify-between gap-3 rounded-[11px] border border-[var(--line)] bg-white p-3 shadow-sm transition hover:shadow"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-soft)] text-[var(--slate)]">
                    {docType === 'sheet' ? (
                      <FileSpreadsheet size={18} />
                    ) : docType === 'pdf' ? (
                      <FileText size={18} className="text-red-600" />
                    ) : (
                      <File size={18} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--navy)]" title={r.title}>
                      {r.title}
                    </p>
                    <span className="text-[10px] text-[var(--slate)]">Attached file</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {docType === 'pdf' && (
                    <button
                      type="button"
                      onClick={() => setPdfPreview({ src: previewUrl, title: r.title })}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-soft)] px-2 py-1 text-xs font-medium text-[var(--navy)] hover:bg-[var(--line)] shrink-0"
                    >
                      <Eye size={12} />
                      Preview
                    </button>
                  )}
                  <a
                    href={downloadUrl}
                    download={r.title}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-soft)] px-2 py-1 text-xs font-medium text-[var(--navy)] hover:bg-[var(--line)] shrink-0"
                  >
                    <Download size={12} />
                  </a>
                  {onRemove && (
                    <button
                      type="button"
                      onClick={() => onRemove(r, i)}
                      className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition shrink-0"
                      title="Remove material"
                      aria-label={`Remove ${r.title}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            )
          }

          // URL link card — globe icon, title, domain pill, open button
          return (
            <div
              key={i}
              className="flex items-center justify-between gap-3 rounded-[11px] border border-[var(--line)] bg-white p-3 shadow-sm transition hover:shadow"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-soft)] text-[var(--slate)]">
                  <Globe size={18} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--navy)]" title={r.title || r.url}>
                    {r.title || r.url}
                  </p>
                  {r.url && (
                    <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-[var(--bg-soft)] px-1.5 py-0.5 text-[10px] text-[var(--slate)] mt-0.5">
                      <Globe size={9} className="shrink-0" />
                      <span className="truncate">{getDomain(r.url)}</span>
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-soft)] px-2 py-1 text-xs font-medium text-[var(--navy)] hover:bg-[var(--line)] shrink-0"
                >
                  <ExternalLink size={12} />
                  Open link
                </a>
                {onRemove && (
                  <button
                    type="button"
                    onClick={() => onRemove(r, i)}
                    className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition shrink-0"
                    title="Remove material"
                    aria-label={`Remove ${r.title}`}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {videoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={videoModal.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setVideoModal(null)}
        >
          <div
            className="relative flex w-full max-w-3xl flex-col overflow-hidden rounded-[13px] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <p className="truncate text-sm font-semibold text-[var(--navy)]">{videoModal.title}</p>
              <button
                type="button"
                onClick={() => setVideoModal(null)}
                className="rounded-md p-1 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
                aria-label="Close video"
              >
                <X size={18} />
              </button>
            </div>
            <div className="relative w-full" style={{ paddingBottom: '56.25%' }}>
              <iframe
                src={videoModal.embedUrl}
                title={videoModal.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="absolute inset-0 h-full w-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {pdfPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={pdfPreview.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setPdfPreview(null)}
        >
          <div
            className="relative flex w-full max-w-4xl flex-col overflow-hidden rounded-[13px] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <p className="truncate text-sm font-semibold text-[var(--navy)]">{pdfPreview.title}</p>
              <button
                type="button"
                onClick={() => setPdfPreview(null)}
                className="rounded-md p-1 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
                aria-label="Close PDF preview"
              >
                <X size={18} />
              </button>
            </div>
            <iframe
              src={pdfPreview.src}
              title={pdfPreview.title}
              className="w-full h-[75vh] rounded-md border-0"
            />
          </div>
        </div>
      )}

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative flex max-h-[90vh] max-w-4xl flex-col overflow-hidden rounded-[13px] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <p className="truncate text-sm font-semibold text-[var(--navy)]">{lightbox.title}</p>
              <div className="flex items-center gap-2">
                <a
                  href={lightbox.downloadUrl}
                  download={lightbox.title}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-medium text-[var(--navy)] hover:bg-[var(--line)]"
                >
                  <Download size={13} />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  className="rounded-md p-1 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
                  aria-label="Close image preview"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center bg-[var(--bg-soft)] p-2 overflow-auto max-h-[78vh]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox.src}
                alt={lightbox.title}
                className="max-h-[74vh] max-w-full rounded-md object-contain shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export function normalizeUrl(value: string): string {
  const v = value.trim()
  if (!v) return v
  if (/^https?:\/\//i.test(v)) return v
  return `https://${v}`
}

export function isResourceEditing(
  resource: LearningResource,
  index: number,
  editingIndex: number | null,
): boolean {
  if (editingIndex === index) return true
  if (!resource.url) return true
  return false
}

export function ResourceEditor({
  items,
  onChange,
  files = [],
  sessionId,
}: {
  items: LearningResource[]
  onChange: (r: LearningResource[]) => void
  files?: { id: string; name: string }[]
  sessionId?: string
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [editingIndex, setEditingIndex] = useState<number | null>(null)

  const handleSave = (index: number) => {
    const item = items[index]
    if (!item) {
      setEditingIndex(null)
      return
    }
    const rawUrl = (item.url || '').trim()
    const normalized = normalizeUrl(rawUrl)
    if (normalized !== item.url) {
      onChange(items.map((x, n) => (n === index ? { ...x, url: normalized } : x)))
    }
    setEditingIndex(null)
  }

  const handleRemove = (index: number) => {
    onChange(items.filter((_, n) => n !== index))
    if (editingIndex === index) {
      setEditingIndex(null)
    } else if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex - 1)
    }
  }

  async function upload(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const form = new FormData()
      form.set('file', file)
      if (sessionId) form.set('session_id', sessionId)
      const res = await fetch('/api/learning-files', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Upload failed.')
      onChange([...items, data.resource])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-sm font-semibold">Resources and files</legend>

      {items.map((r, i) => {
        // File attachment card
        if (r.file_id) {
          const docType = getDocType(r)
          const previewUrl = `/api/learning-files/${r.file_id}?preview=1`
          const downloadUrl = `/api/learning-files/${r.file_id}`
          return (
            <div
              key={i}
              className="flex items-center gap-3 rounded-[11px] border border-[var(--line)] bg-white p-2.5 shadow-sm"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-soft)] text-[var(--slate)]">
                {docType === 'sheet' ? (
                  <FileSpreadsheet size={18} />
                ) : docType === 'pdf' ? (
                  <FileText size={18} className="text-red-600" />
                ) : (
                  <File size={18} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <Input
                  aria-label={`Resource ${i + 1} title`}
                  className="h-8 min-w-0 text-xs"
                  value={r.title}
                  onChange={(e) =>
                    onChange(items.map((x, n) => (n === i ? { ...x, title: e.target.value } : x)))
                  }
                />
                <span className="text-[10px] text-[var(--slate)]">Attached file</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-soft)] px-2 py-1 text-xs font-medium text-[var(--navy)] hover:bg-[var(--line)]"
                >
                  <Eye size={12} />
                  Preview
                </a>
                <a
                  href={downloadUrl}
                  download={r.title}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-soft)] px-2 py-1 text-xs font-medium text-[var(--navy)] hover:bg-[var(--line)]"
                >
                  <Download size={12} />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => handleRemove(i)}
                  className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition"
                  title="Remove"
                  aria-label={`Remove ${r.title}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          )
        }

        // URL link card — Confirmed/Saved vs Editing state
        const isEditing = isResourceEditing(r, i, editingIndex)
        const urlValue = r.url || ''
        const domain = urlValue ? getDomain(urlValue) : ''

        if (!isEditing) {
          const displayTitle = r.title || domain || urlValue || 'Link'
          return (
            <div
              key={i}
              className="rounded-[11px] border border-[var(--line)] bg-white p-3 shadow-sm flex items-center justify-between gap-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-soft)] text-[var(--navy)]">
                  <Globe size={18} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--navy)]" title={displayTitle}>
                    {displayTitle}
                  </p>
                  <div className="mt-0.5">
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[10px] text-[var(--slate)] hover:text-[var(--navy)]"
                    >
                      <Globe size={10} />
                      <span className="truncate max-w-[220px]">{domain || r.url}</span>
                      <ExternalLink size={10} />
                    </a>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingIndex(i)}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-medium text-[var(--navy)] hover:bg-[var(--line)] transition"
                  title="Edit link"
                  aria-label={`Edit ${displayTitle}`}
                >
                  <Pencil size={12} />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(i)}
                  className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition"
                  title={`Remove ${r.title || 'link'}`}
                  aria-label={`Remove ${r.title || 'link'}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          )
        }

        // Editing view
        return (
          <div
            key={i}
            className="rounded-[11px] border border-[var(--line)] bg-white p-3 shadow-sm space-y-3"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-soft)] text-[var(--navy)] mt-0.5">
                <Globe size={18} />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--slate)]">
                    Title
                  </label>
                  <Input
                    aria-label={`Resource ${i + 1} title`}
                    placeholder="e.g. Reference site"
                    className="h-8 min-w-0 text-xs"
                    value={r.title || ''}
                    onChange={(e) =>
                      onChange(
                        items.map((x, n) => (n === i ? { ...x, title: e.target.value } : x)),
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleSave(i)
                      }
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--slate)]">
                    URL
                  </label>
                  <Input
                    aria-label={`Resource ${i + 1} link`}
                    placeholder="https://example.com"
                    className="h-8 min-w-0 text-xs"
                    type="text"
                    inputMode="url"
                    value={urlValue}
                    onChange={(e) =>
                      onChange(
                        items.map((x, n) => (n === i ? { ...x, url: e.target.value } : x)),
                      )
                    }
                    onBlur={(e) => {
                      const normalized = normalizeUrl(e.target.value)
                      if (normalized !== e.target.value) {
                        onChange(
                          items.map((x, n) => (n === i ? { ...x, url: normalized } : x)),
                        )
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleSave(i)
                      }
                    }}
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  {urlValue ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[10px] text-[var(--slate)]">
                      <Globe size={9} />
                      {domain}
                    </span>
                  ) : (
                    <span className="text-[10px] text-[var(--slate)]">
                      Press Enter or click Done to save link
                    </span>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleSave(i)}
                    className="h-8 gap-1.5 px-3 text-xs"
                    aria-label={`Save resource ${i + 1}`}
                  >
                    <Check size={13} className="shrink-0" />
                    <span>Done</span>
                  </Button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleRemove(i)}
                className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition shrink-0 mt-0.5"
                title="Remove"
                aria-label={`Remove resource ${i + 1}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        )
      })}

      {busy && (
        <div className="flex items-center gap-2.5 rounded-[11px] border border-[var(--line)] bg-[var(--bg-soft)] p-3 text-sm text-[var(--slate)]">
          <Loader2 size={16} className="animate-spin shrink-0" />
          <span>Uploading…</span>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full sm:w-auto"
          disabled={items.length >= 30 || busy}
          onClick={() => {
            setEditingIndex(items.length)
            onChange([...items, { title: '', url: '' }])
          }}
        >
          <Globe size={15} className="mr-1.5" />
          Add link
        </Button>
        <label className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-medium sm:w-auto hover:bg-[var(--bg-soft)] transition">
          {busy ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              Uploading…
            </>
          ) : (
            'Upload file'
          )}
          <input
            className="sr-only"
            type="file"
            disabled={busy || items.length >= 30}
            accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx,.pptx,.xlsx"
            onChange={(e) => {
              void upload(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        {files.length > 0 && (
          <select
            aria-label="Reuse a school file"
            className="min-h-11 w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm sm:w-auto"
            value=""
            onChange={(e) => {
              const file = files.find((f) => f.id === e.target.value)
              if (file) onChange([...items, { title: file.name, file_id: file.id }])
            }}
          >
            <option value="">Reuse a school file</option>
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <p className="text-xs text-slate-500">Up to 10 MB per file · PDF, images, text and Office docs</p>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[9px] border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
        >
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </fieldset>
  )
}
