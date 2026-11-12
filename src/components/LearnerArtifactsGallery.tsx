'use client'

import { useEffect, useState } from 'react'
import {
  Camera,
  Download,
  ExternalLink,
  File,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Maximize2,
  Sparkles,
  X,
} from 'lucide-react'
import type { LearnerArtifact } from '@/lib/learner-profile-server'

function formatArtifactDate(iso: string): string {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (isNaN(d.getTime())) return ''
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(d)
  } catch {
    return ''
  }
}

function formatBytes(bytes?: number): string {
  if (typeof bytes !== 'number' || isNaN(bytes) || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function getDocType(title: string): 'pdf' | 'sheet' | 'doc' | 'other' {
  const lower = (title || '').toLowerCase()
  if (lower.endsWith('.pdf')) return 'pdf'
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) return 'sheet'
  if (lower.endsWith('.docx') || lower.endsWith('.doc') || lower.endsWith('.pptx') || lower.endsWith('.txt'))
    return 'doc'
  return 'other'
}

export function LearnerArtifactsGallery({
  artifacts,
  studentName,
}: {
  artifacts: LearnerArtifact[]
  studentName: string
}) {
  const [filter, setFilter] = useState<'all' | 'images' | 'documents'>('all')
  const [lightbox, setLightbox] = useState<LearnerArtifact | null>(null)

  const imageCount = artifacts.filter((a) => a.isImage).length
  const docCount = artifacts.length - imageCount

  const filtered = artifacts.filter((a) => {
    if (filter === 'images') return a.isImage
    if (filter === 'documents') return !a.isImage
    return true
  })

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightbox(null)
    }
    if (lightbox) {
      window.addEventListener('keydown', handleKeyDown)
      return () => window.removeEventListener('keydown', handleKeyDown)
    }
  }, [lightbox])

  return (
    <section className="rounded-[13px] border border-[var(--line)] bg-white p-5 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-semibold text-[var(--navy)]">Learning moments & artifacts</h2>
            {artifacts.length > 0 && (
              <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--navy)]">
                {artifacts.length}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--slate)]">
            Screenshots, student work submissions, and session materials captured for {studentName}.
          </p>
        </div>

        {artifacts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter artifacts">
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              onClick={() => setFilter('all')}
              className={`rounded-full px-3 py-1 text-xs transition ${
                filter === 'all'
                  ? 'bg-[var(--navy)] font-medium text-white shadow-xs'
                  : 'bg-[var(--bg-soft)] text-[var(--slate)] hover:text-[var(--navy)]'
              }`}
            >
              All ({artifacts.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'images'}
              onClick={() => setFilter('images')}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs transition ${
                filter === 'images'
                  ? 'bg-[var(--navy)] font-medium text-white shadow-xs'
                  : 'bg-[var(--bg-soft)] text-[var(--slate)] hover:text-[var(--navy)]'
              }`}
            >
              <Camera size={12} />
              Screenshots ({imageCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'documents'}
              onClick={() => setFilter('documents')}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs transition ${
                filter === 'documents'
                  ? 'bg-[var(--navy)] font-medium text-white shadow-xs'
                  : 'bg-[var(--bg-soft)] text-[var(--slate)] hover:text-[var(--navy)]'
              }`}
            >
              <FileText size={12} />
              Documents ({docCount})
            </button>
          </div>
        )}
      </div>

      {artifacts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[11px] border border-dashed border-[var(--line)] bg-[var(--bg)] p-8 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-soft)] text-[var(--slate)]">
            <Camera size={22} strokeWidth={1.75} />
          </div>
          <h3 className="text-sm font-semibold text-[var(--navy)]">No learning moments captured yet</h3>
          <p className="mt-1 max-w-md text-xs text-[var(--slate)]">
            When {studentName} submits screenshots, photo evidence, or work in class sessions, they will be organized
            here as a visual learning portfolio.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[11px] border border-[var(--line)] bg-[var(--bg)] p-6 text-center text-xs text-[var(--slate)]">
          No items match this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const docType = getDocType(item.title)
            const dateLabel = formatArtifactDate(item.date)

            if (item.isImage) {
              return (
                <div
                  key={item.id}
                  className="group relative flex flex-col overflow-hidden rounded-[11px] border border-[var(--line)] bg-white shadow-xs transition hover:shadow-md"
                >
                  <div
                    className="relative aspect-video w-full cursor-pointer overflow-hidden bg-[var(--bg-soft)] flex items-center justify-center"
                    onClick={() => setLightbox(item)}
                    title="Click to view full screenshot"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none'
                        const fallback = e.currentTarget.parentElement?.querySelector('.img-fallback')
                        if (fallback) (fallback as HTMLElement).style.display = 'flex'
                      }}
                    />
                    <div className="img-fallback hidden h-full w-full flex-col items-center justify-center gap-1.5 p-3 text-[var(--slate)]">
                      <ImageIcon size={22} strokeWidth={1.5} />
                      <span className="text-[11px] font-medium truncate max-w-full">{item.title}</span>
                    </div>
                    <div className="absolute inset-0 bg-black/30 opacity-0 transition-opacity duration-150 group-hover:opacity-100 flex items-center justify-center gap-2 text-white">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium backdrop-blur-xs">
                        <Maximize2 size={12} />
                        View
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-2 p-3">
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        {item.source === 'student_work' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--emerald-tint)] px-2 py-0.5 text-[10px] font-medium text-[var(--emerald-dark)]">
                            <Sparkles size={10} />
                            Student work
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--slate)]">
                            Session material
                          </span>
                        )}
                        {dateLabel && <span className="text-[10px] text-[var(--slate)]">{dateLabel}</span>}
                      </div>

                      <p className="truncate text-xs font-semibold text-[var(--navy)]" title={item.title}>
                        {item.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--slate)]" title={`${item.sessionTitle} · ${item.className}`}>
                        {item.sessionTitle} <span className="text-[var(--slate-light)]">· {item.className}</span>
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[var(--line)]">
                      <span className="text-[10px] text-[var(--slate)]">
                        {formatBytes(item.bytes) || 'Screenshot'}
                      </span>
                      <a
                        href={item.downloadUrl}
                        download={item.fileId ? item.title : undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
                        title="Download file"
                      >
                        <Download size={12} />
                        Download
                      </a>
                    </div>
                  </div>
                </div>
              )
            }

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-[11px] border border-[var(--line)] bg-white p-3 shadow-xs transition hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-2">
                    {item.source === 'student_work' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--emerald-tint)] px-2 py-0.5 text-[10px] font-medium text-[var(--emerald-dark)]">
                        <Sparkles size={10} />
                        Student work
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--slate)]">
                        Session material
                      </span>
                    )}
                    {dateLabel && <span className="text-[10px] text-[var(--slate)]">{dateLabel}</span>}
                  </div>

                  <div className="flex items-start gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-soft)] text-[var(--slate)]">
                      {docType === 'sheet' ? (
                        <FileSpreadsheet size={18} className="text-emerald-600" />
                      ) : docType === 'pdf' ? (
                        <FileText size={18} className="text-red-600" />
                      ) : item.fileId ? (
                        <File size={18} />
                      ) : (
                        <ExternalLink size={18} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--navy)]" title={item.title}>
                        {item.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--slate)]" title={`${item.sessionTitle} · ${item.className}`}>
                        {item.sessionTitle} <span className="text-[var(--slate-light)]">· {item.className}</span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 mt-2 border-t border-[var(--line)]">
                  <span className="text-[10px] text-[var(--slate)]">
                    {formatBytes(item.bytes) || (item.fileId ? 'File' : 'Resource link')}
                  </span>
                  <a
                    href={item.downloadUrl}
                    download={item.fileId ? item.title : undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-medium text-[var(--navy)] hover:bg-[var(--line)]"
                  >
                    {item.fileId ? (
                      <>
                        <Download size={12} />
                        Download
                      </>
                    ) : (
                      <>
                        <ExternalLink size={12} />
                        Open
                      </>
                    )}
                  </a>
                </div>
              </div>
            )
          })}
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
            className="relative flex max-h-[92vh] max-w-4xl w-full flex-col overflow-hidden rounded-[13px] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <div className="min-w-0 pr-3">
                <p className="truncate text-sm font-semibold text-[var(--navy)]">{lightbox.title}</p>
                <p className="truncate text-xs text-[var(--slate)]">
                  {lightbox.sessionTitle} · {lightbox.className} · {formatArtifactDate(lightbox.date)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={lightbox.downloadUrl}
                  download={lightbox.title}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--bg-soft)] px-3 py-1.5 text-xs font-medium text-[var(--navy)] hover:bg-[var(--line)]"
                >
                  <Download size={13} />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  className="rounded-md p-1.5 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
                  aria-label="Close image preview"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center bg-[var(--bg-soft)] p-2 overflow-auto max-h-[80vh]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox.previewUrl}
                alt={lightbox.title}
                className="max-h-[76vh] max-w-full rounded-md object-contain shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
