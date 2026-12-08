'use client'

import { useId, useRef, useState } from 'react'
import { acceptAttribute, isAllowedLearningFileType } from '@/lib/learning-file-types'
import { BookOpen, FileAudio, FileText, Image as ImageIcon, Link as LinkIcon, Paperclip, Upload, X } from 'lucide-react'
import {
  MAX_EVIDENCE_ITEMS,
  MAX_EVIDENCE_TITLE_LENGTH,
  evidenceFileUrl,
  evidenceKind,
  type EvidenceKind,
  type EvidenceOption,
} from '@/lib/gradebook'

/** One attached item as the drawer holds it; mediaType is only used for the preview and icon. */
export type DraftEvidence = { file_id?: string; url?: string; title: string; mediaType?: string }

export type LessonOption = {
  id: string
  title: string
  day: string
  subject: string
  weekStart?: string
}

const btnSecondary =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'

const KIND_LABEL: Record<EvidenceKind, string> = { image: 'Photo', audio: 'Voice clip', document: 'Document', link: 'Link' }

function KindIcon({ kind }: { kind: EvidenceKind }) {
  const props = { className: 'h-4 w-4 shrink-0 text-[var(--slate)]', 'aria-hidden': true as const }
  if (kind === 'image') return <ImageIcon {...props} />
  if (kind === 'audio') return <FileAudio {...props} />
  if (kind === 'link') return <LinkIcon {...props} />
  return <FileText {...props} />
}

export const isLessonItem = (item: { mediaType?: string; url?: string; title?: string }) =>
  item.mediaType === 'text/lesson' ||
  (Boolean(item.url?.includes('/weekly-theme')) && Boolean(item.title?.startsWith('Lesson:')))

const draftKind = (e: DraftEvidence) => evidenceKind({ mediaType: e.mediaType, name: e.title, url: e.url, fileId: e.file_id })

function Thumb({ item }: { item: { file_id?: string; title: string; mediaType?: string; url?: string } }) {
  if (isLessonItem(item)) {
    return (
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700">
        <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
      </span>
    )
  }
  const kind = draftKind(item)
  if (kind === 'image' && item.file_id)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`${evidenceFileUrl(item.file_id)}?preview=1`}
        alt={`Preview of ${item.title}`}
        loading="lazy"
        className="h-12 w-12 shrink-0 rounded-lg border border-[var(--line)] object-cover"
      />
    )
  return (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]">
      <KindIcon kind={kind} />
    </span>
  )
}

export function EvidencePicker({
  classId,
  studentId,
  items,
  onChange,
}: {
  classId: string
  studentId: string
  items: DraftEvidence[]
  onChange: (next: DraftEvidence[]) => void
}) {
  const headingId = useId()
  const fileInput = useRef<HTMLInputElement>(null)
  const [options, setOptions] = useState<EvidenceOption[] | null>(null)
  const [picking, setPicking] = useState(false)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState('')

  // Link picker state
  const [linkPicking, setLinkPicking] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkTitle, setLinkTitle] = useState('')

  // Lesson picker state
  const [lessonPicking, setLessonPicking] = useState(false)
  const [loadingLessons, setLoadingLessons] = useState(false)
  const [availableLessons, setAvailableLessons] = useState<LessonOption[] | null>(null)
  const [lessonFilter, setLessonFilter] = useState('')
  const [customTitle, setCustomTitle] = useState('')
  const [customDay, setCustomDay] = useState('Monday')

  const full = items.length >= MAX_EVIDENCE_ITEMS

  const add = (item: DraftEvidence) => {
    if (item.file_id && items.some((i) => i.file_id === item.file_id)) return
    if (items.length >= MAX_EVIDENCE_ITEMS) return
    onChange([...items, { ...item, title: item.title.slice(0, MAX_EVIDENCE_TITLE_LENGTH) }])
  }

  async function togglePicker() {
    setMessage('')
    if (picking) {
      setPicking(false)
      return
    }
    setPicking(true)
    setLinkPicking(false)
    setLessonPicking(false)
    if (options) return
    setLoading(true)
    try {
      const res = await fetch(
        `/api/gradebook/evidence-options?classId=${encodeURIComponent(classId)}&studentId=${encodeURIComponent(studentId)}`,
      )
      const body = (await res.json().catch(() => null)) as { options?: EvidenceOption[]; error?: string } | null
      if (!res.ok) throw new Error(body?.error || 'Student work could not be loaded. Try again.')
      setOptions(body?.options ?? [])
    } catch (e) {
      setPicking(false)
      setMessage(e instanceof Error ? e.message : 'Student work could not be loaded. Try again.')
    } finally {
      setLoading(false)
    }
  }

  async function openLessonPicker() {
    setMessage('')
    if (lessonPicking) {
      setLessonPicking(false)
      return
    }
    setLessonPicking(true)
    setPicking(false)
    setLinkPicking(false)
    if (availableLessons !== null) return
    setLoadingLessons(true)
    try {
      const now = new Date()
      const lastMonth = new Date(now.getTime() - 30 * 86_400_000).toISOString().slice(0, 10)
      const nextMonth = new Date(now.getTime() + 30 * 86_400_000).toISOString().slice(0, 10)
      const res = await fetch(
        `/api/weekly-themes?from=${lastMonth}&to=${nextMonth}&classId=${encodeURIComponent(classId)}`,
      )
      const body = (await res.json().catch(() => null)) as {
        themes?: Array<{
          week_start: string
          subject_focus?: Array<{
            subject: string
            lessons?: Array<{ id: string; title: string; day: string }>
          }>
        }>
        error?: string
      } | null

      if (!res.ok) throw new Error(body?.error || 'Lessons could not be loaded. Try again.')

      const lessonsList: LessonOption[] = []
      for (const theme of body?.themes ?? []) {
        for (const focus of theme.subject_focus ?? []) {
          for (const lesson of focus.lessons ?? []) {
            if (lesson.title && lesson.title.trim()) {
              lessonsList.push({
                id: lesson.id || `${theme.week_start}-${focus.subject}-${lesson.day}-${lesson.title}`,
                title: lesson.title.trim(),
                day: lesson.day || 'Monday',
                subject: focus.subject || 'General',
                weekStart: theme.week_start,
              })
            }
          }
        }
      }
      setAvailableLessons(lessonsList)
    } catch (e) {
      setAvailableLessons([])
      setMessage(e instanceof Error ? e.message : 'Lessons could not be loaded. You can still enter a lesson manually below.')
    } finally {
      setLoadingLessons(false)
    }
  }

  function chooseLesson(lesson: { title: string; day: string }) {
    if (items.length >= MAX_EVIDENCE_ITEMS) return
    const lessonTitle = `Lesson: ${lesson.title} (${lesson.day})`
    onChange([
      ...items,
      {
        title: lessonTitle.slice(0, MAX_EVIDENCE_TITLE_LENGTH),
        url: `/weekly-theme?class=${encodeURIComponent(classId)}`,
        mediaType: 'text/lesson',
      },
    ])
    setLessonPicking(false)
  }

  function addCustomLesson() {
    if (!customTitle.trim()) return
    if (items.length >= MAX_EVIDENCE_ITEMS) return
    const lessonTitle = `Lesson: ${customTitle.trim()} (${customDay})`
    onChange([
      ...items,
      {
        title: lessonTitle.slice(0, MAX_EVIDENCE_TITLE_LENGTH),
        url: `/weekly-theme?class=${encodeURIComponent(classId)}`,
        mediaType: 'text/lesson',
      },
    ])
    setCustomTitle('')
    setLessonPicking(false)
  }

  async function upload(file: File | undefined) {
    if (!file) return
    setMessage('')
    if (file.size > 10 * 1024 * 1024) {
      setMessage('Use a file under 10 MB.')
      return
    }
    if (!isAllowedLearningFileType(file.type)) {
      setMessage("That file type isn't supported. Use a JPG, PNG or WebP image, PDF, text file, Word, PowerPoint or Excel file, or an audio clip.")
      if (fileInput.current) fileInput.current.value = ''
      return
    }
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/learning-files', { method: 'POST', body: form })
      const body = (await res.json().catch(() => null)) as { file?: { id: string; name: string }; error?: string } | null
      if (!res.ok || !body?.file) throw new Error(body?.error || 'The file could not be uploaded. Try again.')
      add({ file_id: body.file.id, title: body.file.name, mediaType: file.type })
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'The file could not be uploaded. Try again.')
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div>
        <h3 id={headingId} className="text-sm font-semibold text-[var(--navy)]">
          Evidence
        </h3>
        <p className="mt-1 text-xs text-[var(--slate)]">
          Attach the student&apos;s work so families can see how they approached it. {items.length} of {MAX_EVIDENCE_ITEMS} attached.
        </p>
      </div>

      {items.length > 0 && (
        <ul className="space-y-2" aria-label="Attached evidence">
          {items.map((item, i) => {
            const isLesson = isLessonItem(item)
            return (
              <li key={item.file_id ?? item.url ?? i} className="flex items-center gap-3 rounded-[12px] border border-[var(--line)] p-2">
                <Thumb item={item} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--navy)]">{item.title || 'Student work'}</p>
                  <div className="mt-0.5">
                    {isLesson ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                        <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
                        Lesson
                      </span>
                    ) : (
                      <p className="text-xs text-[var(--slate)]">{KIND_LABEL[draftKind(item)]}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onChange(items.filter((_, n) => n !== i))}
                  aria-label={`Remove ${item.title || 'evidence'}`}
                  className="rounded-lg p-2 text-[var(--slate)] hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={togglePicker} disabled={full || loading} aria-expanded={picking} className={btnSecondary}>
          <Paperclip className="h-4 w-4" aria-hidden />
          {loading ? 'Loading...' : "Pick from student's work"}
        </button>
        <button type="button" onClick={() => fileInput.current?.click()} disabled={full || uploading} className={btnSecondary}>
          <Upload className="h-4 w-4" aria-hidden />
          {uploading ? 'Uploading...' : 'Upload a photo or file'}
        </button>
        <button
          type="button"
          onClick={() => {
            setMessage('')
            setLinkPicking((p) => !p)
            setPicking(false)
            setLessonPicking(false)
          }}
          disabled={full}
          aria-expanded={linkPicking}
          className={btnSecondary}
        >
          <LinkIcon className="h-4 w-4" aria-hidden />
          Add link
        </button>
        <button
          type="button"
          onClick={openLessonPicker}
          disabled={full || loadingLessons}
          aria-expanded={lessonPicking}
          className={btnSecondary}
        >
          <BookOpen className="h-4 w-4" aria-hidden />
          {loadingLessons ? 'Loading lessons...' : 'Link lesson'}
        </button>
        <input
          ref={fileInput}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-label="Upload a photo or file as evidence"
          accept={acceptAttribute}
          onChange={(e) => void upload(e.target.files?.[0])}
        />
      </div>
      {full && <p className="text-xs text-[var(--slate)]">You can attach up to {MAX_EVIDENCE_ITEMS} pieces of evidence. Remove one to add another.</p>}

      {message && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {message}
        </p>
      )}

      {/* Add Web Link Dialog */}
      {linkPicking && (
        <div className="rounded-[12px] border border-[var(--line)] bg-white p-3 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">Add Web Link</h4>
            <button
              type="button"
              onClick={() => setLinkPicking(false)}
              className="text-xs text-[var(--slate)] hover:text-[var(--navy)]"
            >
              Close
            </button>
          </div>
          <div className="space-y-2">
            <input
              type="url"
              placeholder="https://..."
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs text-[var(--navy)] placeholder:text-[var(--slate)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
            />
            <input
              type="text"
              placeholder="Title (optional)"
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs text-[var(--navy)] placeholder:text-[var(--slate)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkPicking(false)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--slate)] hover:bg-[var(--bg-soft)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!linkUrl.trim() || full}
                onClick={() => {
                  let url = linkUrl.trim()
                  if (!/^https?:\/\//i.test(url)) url = `https://${url}`
                  add({ url, title: linkTitle.trim() || url })
                  setLinkUrl('')
                  setLinkTitle('')
                  setLinkPicking(false)
                }}
                className="rounded-lg bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Add link
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Link Lesson Dialog */}
      {lessonPicking && !loadingLessons && (
        <div className="rounded-[12px] border border-[var(--line)] bg-white p-3 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
              Link a Lesson from Weekly Themes
            </h4>
            <button
              type="button"
              onClick={() => setLessonPicking(false)}
              className="text-xs text-[var(--slate)] hover:text-[var(--navy)]"
            >
              Close
            </button>
          </div>

          {availableLessons && availableLessons.length > 0 ? (
            <div className="space-y-2">
              <input
                type="text"
                placeholder="Search lessons..."
                value={lessonFilter}
                onChange={(e) => setLessonFilter(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1.5 text-xs text-[var(--navy)] placeholder:text-[var(--slate)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
              />
              <ul className="max-h-56 space-y-1 overflow-y-auto" aria-label="Available lessons">
                {availableLessons
                  .filter((l) =>
                    lessonFilter
                      ? `${l.title} ${l.day} ${l.subject}`.toLowerCase().includes(lessonFilter.toLowerCase())
                      : true,
                  )
                  .map((l, idx) => {
                    const lessonTitle = `Lesson: ${l.title} (${l.day})`
                    const attached = items.some((i) => i.title === lessonTitle)
                    return (
                      <li key={`${l.id}-${idx}`}>
                        <button
                          type="button"
                          disabled={attached || full}
                          onClick={() => chooseLesson(l)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg p-2 text-left hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <span className="flex items-center gap-2 min-w-0 flex-1">
                            <BookOpen className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                            <span className="truncate text-xs font-semibold text-[var(--navy)]">
                              [{l.day}] - {l.title} <span className="text-[var(--slate)] font-normal">({l.subject})</span>
                            </span>
                          </span>
                          <span className="text-xs font-semibold text-[var(--navy)] shrink-0">
                            {attached ? 'Attached' : 'Link'}
                          </span>
                        </button>
                      </li>
                    )
                  })}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-[var(--slate)]">
              No weekly theme lessons found for this class in this period. You can enter a lesson manually below.
            </p>
          )}

          {/* Custom lesson fallback */}
          <div className="border-t border-[var(--line)] pt-2 space-y-2">
            <p className="text-xs font-medium text-[var(--slate)]">Or enter a custom lesson:</p>
            <div className="flex gap-2">
              <select
                value={customDay}
                onChange={(e) => setCustomDay(e.target.value)}
                className="rounded-lg border border-[var(--line)] bg-white px-2 py-1.5 text-xs text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
              >
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Lesson title (e.g. Intro to Fractions)"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addCustomLesson()
                  }
                }}
                className="flex-1 rounded-lg border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs text-[var(--navy)] placeholder:text-[var(--slate)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
              />
              <button
                type="button"
                onClick={addCustomLesson}
                disabled={!customTitle.trim() || full}
                className="rounded-lg bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pick from Student's Work */}
      {picking && !loading && options && (
        <div className="rounded-[12px] border border-[var(--line)] p-2">
          {options.length === 0 ? (
            <p className="p-2 text-sm text-[var(--slate)]">This student has not submitted any files for this class yet.</p>
          ) : (
            <ul className="max-h-64 space-y-1 overflow-y-auto" aria-label="Files from the student's work">
              {options.map((o) => {
                const attached = items.some((i) => i.file_id === o.fileId)
                return (
                  <li key={o.fileId}>
                    <button
                      type="button"
                      disabled={attached || full}
                      onClick={() => add({ file_id: o.fileId, title: o.title, mediaType: o.mediaType })}
                      className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Thumb item={{ file_id: o.fileId, title: o.title, mediaType: o.mediaType }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[var(--navy)]">{o.title}</span>
                        <span className="block truncate text-xs text-[var(--slate)]">
                          {o.sessionTitle}
                          {o.sessionDate ? `, ${o.sessionDate}` : ''}
                        </span>
                      </span>
                      <span className="text-xs font-semibold text-[var(--navy)]">{attached ? 'Attached' : 'Attach'}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
