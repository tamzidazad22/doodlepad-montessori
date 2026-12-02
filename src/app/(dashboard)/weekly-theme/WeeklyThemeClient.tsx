'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import RichTextEditor from '@/components/RichTextEditor'
import WeeklyThemeBanner from '@/components/WeeklyThemeBanner'
import { MAX_QUESTION_LENGTH, type WeeklyTheme } from '@/lib/weekly-theme'
import {
  ATTACHMENT_TYPES,
  MAX_ATTACHMENTS,
  THUMBNAIL_TYPES,
  formatBytes,
} from '@/lib/weekly-theme-files'
import {
  SCHOOL_SCOPE,
  SUGGESTED_SUBJECTS,
  canEditScope,
  emptyForm,
  formError,
  formStateFromTheme,
  requestBodyFromForm,
  scopeOptions,
  shiftWeek,
  themeErrorMessage,
  themeForScope,
  toggleSubject,
  weekRangeLabel,
  type ThemeFormState,
  type UploadedFile,
} from '@/lib/weekly-theme-view'
import { mondayOf } from '@/lib/week-calendar'

type ClassOption = { id: string; name: string }
type Status = { kind: 'ok' | 'error'; text: string } | null

const fieldBase =
  'rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus-visible:border-[var(--emerald)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--emerald)] disabled:bg-[var(--bg-soft)]'
const field = `w-full ${fieldBase}`
const primaryButton =
  'rounded-[10px] bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--navy-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] disabled:opacity-50'
const quietButton =
  'rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] disabled:opacity-50'
const textLink =
  'rounded-[8px] px-1 py-1 text-sm font-semibold text-[var(--slate)] underline-offset-2 hover:text-[var(--navy)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] disabled:opacity-50'

async function readError(res: Response) {
  const body = (await res.json().catch(() => null)) as { error?: string } | null
  return themeErrorMessage(res.status, body?.error)
}

async function uploadFile(file: File, kind: 'thumbnail' | 'attachment'): Promise<UploadedFile> {
  const body = new FormData()
  body.append('file', file)
  body.append('kind', kind)
  const res = await fetch('/api/weekly-themes/upload', { method: 'POST', body })
  if (!res.ok) throw new Error(await readError(res))
  const json = (await res.json()) as { file: UploadedFile & { url: string | null } }
  return { ...json.file, url: json.file.url ?? undefined }
}

export default function WeeklyThemeClient({
  role,
  classes,
  today,
}: {
  role: 'operator' | 'teacher_guide'
  classes: ClassOption[]
  today: string
  timeZone?: string
}) {
  const options = useMemo(() => scopeOptions(role, classes), [role, classes])
  const classIds = useMemo(() => classes.map((c) => c.id), [classes])
  const thisWeek = mondayOf(today)
  const [weekStart, setWeekStart] = useState(thisWeek)
  const [scope, setScope] = useState(
    role === 'operator' ? SCHOOL_SCOPE : (options.find((o) => o.editable)?.value ?? SCHOOL_SCOPE),
  )
  const [themes, setThemes] = useState<WeeklyTheme[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<ThemeFormState>(emptyForm)
  const [showError, setShowError] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [busy, setBusy] = useState<null | 'saving' | 'deleting' | 'uploading' | 'project'>(null)
  const [customSubject, setCustomSubject] = useState('')
  const requestId = useRef(0)
  const questionId = useId()
  const errorId = useId()
  const descriptionLabelId = useId()
  const thumbId = useId()
  const filesId = useId()

  const saved = themeForScope(themes, weekStart, scope)
  const editable = canEditScope(role, scope, classIds)
  const isClass = scope !== SCHOOL_SCOPE
  const previousTheme = saved
  const missingQuestion = showError && formError(form, weekStart) !== null

  const load = useCallback(async (week: string) => {
    const id = ++requestId.current
    setLoading(true)
    try {
      const res = await fetch(`/api/weekly-themes?from=${week}&to=${week}`)
      if (id !== requestId.current) return
      if (!res.ok) {
        setThemes([])
        setStatus({ kind: 'error', text: await readError(res) })
        return
      }
      const body = (await res.json()) as { themes: WeeklyTheme[] }
      if (id === requestId.current) setThemes(body.themes ?? [])
    } catch {
      if (id === requestId.current) setStatus({ kind: 'error', text: 'Weekly themes could not be loaded. Check your connection.' })
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load shows its own loading state
    void load(weekStart)
  }, [load, weekStart])

  function goTo(week: string) {
    setWeekStart(week)
    setEditing(false)
    setStatus(null)
  }

  function startEdit(theme: WeeklyTheme | null) {
    setForm(formStateFromTheme(theme))
    setShowError(false)
    setStatus(null)
    setEditing(true)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (formError(form, weekStart)) {
      setShowError(true)
      return
    }
    setBusy('saving')
    setStatus(null)
    try {
      const res = await fetch('/api/weekly-themes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          requestBodyFromForm(form, { weekStart, scope, version: saved?.version, previous: previousTheme }),
        ),
      })
      if (!res.ok) {
        setStatus({ kind: 'error', text: await readError(res) })
        if (res.status === 409) void load(weekStart)
        return
      }
      const body = (await res.json()) as { theme: WeeklyTheme }
      setThemes((prev) => [...prev.filter((t) => t.id !== body.theme.id), body.theme])
      setEditing(false)
      setStatus({ kind: 'ok', text: 'Theme saved.' })
    } catch {
      setStatus({ kind: 'error', text: 'The theme could not be saved. Check your connection.' })
    } finally {
      setBusy(null)
    }
  }

  async function remove() {
    if (!saved || !window.confirm('Delete this week’s theme?')) return
    setBusy('deleting')
    setStatus(null)
    try {
      const res = await fetch(`/api/weekly-themes?id=${saved.id}&version=${saved.version}`, { method: 'DELETE' })
      if (!res.ok) {
        setStatus({ kind: 'error', text: await readError(res) })
        if (res.status === 409) void load(weekStart)
        return
      }
      setThemes((prev) => prev.filter((t) => t.id !== saved.id))
      setEditing(false)
      setStatus({ kind: 'ok', text: 'Theme deleted.' })
    } catch {
      setStatus({ kind: 'error', text: 'The theme could not be deleted. Check your connection.' })
    } finally {
      setBusy(null)
    }
  }

  async function copyLastWeek() {
    setStatus(null)
    const last = shiftWeek(weekStart, -1)
    try {
      const res = await fetch(`/api/weekly-themes?from=${last}&to=${last}`)
      if (!res.ok) {
        setStatus({ kind: 'error', text: await readError(res) })
        return
      }
      const body = (await res.json()) as { themes: WeeklyTheme[] }
      const prior = themeForScope(body.themes ?? [], last, scope)
      if (!prior) {
        setStatus({ kind: 'error', text: 'There is no theme for last week to copy.' })
        return
      }
      setForm(formStateFromTheme(prior))
      setShowError(false)
      setEditing(true)
    } catch {
      setStatus({ kind: 'error', text: 'Last week’s theme could not be loaded.' })
    }
  }

  async function addFiles(kind: 'thumbnail' | 'attachment', list: FileList | null) {
    const picked = Array.from(list ?? [])
    if (!picked.length) return
    setBusy('uploading')
    setStatus(null)
    try {
      if (kind === 'thumbnail') {
        const file = await uploadFile(picked[0], 'thumbnail')
        setForm((f) => ({ ...f, thumbnail: file }))
      } else {
        const room = MAX_ATTACHMENTS - form.attachments.length
        if (picked.length > room) setStatus({ kind: 'error', text: `You can attach up to ${MAX_ATTACHMENTS} files.` })
        const added: UploadedFile[] = []
        for (const file of picked.slice(0, Math.max(room, 0))) added.push(await uploadFile(file, 'attachment'))
        setForm((f) => ({ ...f, attachments: [...f.attachments, ...added] }))
      }
    } catch (err) {
      setStatus({ kind: 'error', text: err instanceof Error ? err.message : 'The file could not be uploaded.' })
    } finally {
      setBusy(null)
    }
  }

  async function createProject() {
    if (!saved || !isClass) return
    setBusy('project')
    setStatus(null)
    try {
      const res = await fetch('/api/weekly-themes/create-assignment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ themeId: saved.id, classId: scope }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        setStatus({ kind: 'error', text: body?.error ?? 'The assignment could not be created.' })
        return
      }
      setStatus({ kind: 'ok', text: 'Friday project created. Find it in Assignments.' })
    } catch {
      setStatus({ kind: 'error', text: 'The assignment could not be created. Check your connection.' })
    } finally {
      setBusy(null)
    }
  }

  function addCustomSubject() {
    if (!customSubject.trim()) return
    setForm((f) => ({ ...f, subjects: toggleSubject(f.subjects.filter((s) => s.toLowerCase() !== customSubject.trim().toLowerCase()), customSubject) }))
    setCustomSubject('')
  }

  const subjectChoices = [
    ...SUGGESTED_SUBJECTS,
    ...form.subjects.filter((s) => !SUGGESTED_SUBJECTS.some((x) => x.toLowerCase() === s.toLowerCase())),
  ]

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6 lg:p-8">
      <header className="space-y-3">
        <h1 className="text-2xl font-extrabold text-[var(--navy)]">Weekly theme</h1>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-3 sm:flex-nowrap">
          <button type="button" onClick={() => goTo(shiftWeek(weekStart, -1))} aria-label="Previous week" className={`${quietButton} flex h-10 w-10 items-center justify-center px-0`}>
            ‹
          </button>
          <p aria-live="polite" className="min-w-[11rem] text-center text-sm font-semibold text-[var(--navy)]">
            {weekRangeLabel(weekStart)}
          </p>
          <button type="button" onClick={() => goTo(shiftWeek(weekStart, 1))} aria-label="Next week" className={`${quietButton} flex h-10 w-10 items-center justify-center px-0`}>
            ›
          </button>
          {weekStart !== thisWeek && (
            <button type="button" onClick={() => goTo(thisWeek)} className={`${quietButton} h-10`}>
              This week
            </button>
          )}
          {options.length > 1 && (
            <label className="flex w-full flex-col gap-1 whitespace-nowrap text-sm font-semibold text-[var(--slate)] sm:ml-auto sm:w-auto sm:flex-row sm:items-center sm:gap-2">
              Who sees it
              <select
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value)
                  setEditing(false)
                  setStatus(null)
                }}
                className={`${fieldBase} h-10 w-full max-w-full truncate text-ellipsis sm:w-56`}
              >
                {options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </header>

      <div role="status" aria-live="polite">
        {status && (
          <p className={`rounded-[10px] px-3 py-2 text-sm ${status.kind === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
            {status.text}
          </p>
        )}
      </div>

      {loading ? (
        <p className="rounded-[12px] border border-[var(--line)] bg-white p-6 text-sm text-[var(--slate)]">Loading…</p>
      ) : editing && editable ? (
        <form onSubmit={save} noValidate className="space-y-5 rounded-[12px] border border-[var(--line)] bg-white p-5">
          <div>
            <label htmlFor={questionId} className="block text-sm font-bold text-[var(--navy)]">
              Theme question <span className="font-normal text-[var(--slate)]">(required)</span>
            </label>
            <input
              id={questionId}
              type="text"
              value={form.question}
              maxLength={MAX_QUESTION_LENGTH}
              onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
              aria-invalid={missingQuestion}
              aria-describedby={missingQuestion ? errorId : undefined}
              placeholder="What big question will we explore this week?"
              className={`${field} mt-1`}
              autoFocus
            />
            {missingQuestion && (
              <p id={errorId} role="alert" className="mt-1 text-sm text-red-700">
                Add the theme question.
              </p>
            )}
          </div>

          <div>
            <p id={descriptionLabelId} className="text-sm font-bold text-[var(--navy)]">
              Description <span className="font-normal text-[var(--slate)]">(optional)</span>
            </p>
            <div className="mt-1">
              <RichTextEditor
                value={form.descriptionHtml}
                onChange={(html) => setForm((f) => ({ ...f, descriptionHtml: html }))}
                labelledBy={descriptionLabelId}
              />
            </div>
          </div>

          <div>
            <label htmlFor={filesId} className="block text-sm font-bold text-[var(--navy)]">
              Attachments <span className="font-normal text-[var(--slate)]">(optional)</span>
            </label>
            <input
              id={filesId}
              type="file"
              multiple
              accept={ATTACHMENT_TYPES.join(',')}
              disabled={busy === 'uploading' || form.attachments.length >= MAX_ATTACHMENTS}
              onChange={(e) => {
                void addFiles('attachment', e.target.files)
                e.target.value = ''
              }}
              className="mt-1 block w-full text-sm text-[var(--slate)] file:mr-3 file:rounded-[8px] file:border file:border-[var(--line)] file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-[var(--navy)]"
            />
            {form.attachments.length > 0 && (
              <ul className="mt-2 space-y-1">
                {form.attachments.map((file) => (
                  <li key={file.path} className="flex items-center justify-between gap-2 text-sm text-[var(--navy)]">
                    <span className="truncate">
                      {file.name} <span className="text-xs text-[var(--slate)]">{formatBytes(file.size)}</span>
                    </span>
                    <button
                      type="button"
                      className={textLink}
                      onClick={() => setForm((f) => ({ ...f, attachments: f.attachments.filter((x) => x.path !== file.path) }))}
                    >
                      Remove<span className="sr-only"> {file.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label htmlFor={thumbId} className="block text-sm font-bold text-[var(--navy)]">
              Thumbnail image <span className="font-normal text-[var(--slate)]">(optional)</span>
            </label>
            {form.thumbnail?.url && (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived signed storage URL
              <img src={form.thumbnail.url} alt="Thumbnail preview" className="mt-2 max-h-32 rounded-[10px] border border-[var(--line)]" />
            )}
            <input
              id={thumbId}
              type="file"
              accept={THUMBNAIL_TYPES.join(',')}
              disabled={busy === 'uploading'}
              onChange={(e) => {
                void addFiles('thumbnail', e.target.files)
                e.target.value = ''
              }}
              className="mt-1 block w-full text-sm text-[var(--slate)] file:mr-3 file:rounded-[8px] file:border file:border-[var(--line)] file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-[var(--navy)]"
            />
            {form.thumbnail && (
              <button type="button" className={textLink} onClick={() => setForm((f) => ({ ...f, thumbnail: null }))}>
                Remove thumbnail
              </button>
            )}
          </div>

          <fieldset>
            <legend className="text-sm font-bold text-[var(--navy)]">
              Subjects <span className="font-normal text-[var(--slate)]">(optional)</span>
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {subjectChoices.map((name) => {
                const on = form.subjects.some((s) => s.toLowerCase() === name.toLowerCase())
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setForm((f) => ({ ...f, subjects: toggleSubject(f.subjects, name) }))}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] ${
                      on
                        ? 'border-[var(--emerald)] bg-emerald-50 text-[var(--emerald-dark)]'
                        : 'border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]'
                    }`}
                  >
                    {name}
                  </button>
                )
              })}
              <input
                type="text"
                value={customSubject}
                maxLength={60}
                onChange={(e) => setCustomSubject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addCustomSubject()
                  }
                }}
                onBlur={addCustomSubject}
                aria-label="Add another subject"
                placeholder="Add another"
                className={`${fieldBase} w-32 rounded-full py-1 text-xs`}
              />
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="submit" disabled={busy !== null} className={primaryButton}>
              {busy === 'saving' ? 'Saving…' : busy === 'uploading' ? 'Uploading…' : 'Save theme'}
            </button>
            <button type="button" disabled={busy === 'saving'} onClick={() => setEditing(false)} className={quietButton}>
              Cancel
            </button>
            {saved && (
              <button type="button" disabled={busy !== null} onClick={remove} className={`${textLink} ml-auto`}>
                Delete theme
              </button>
            )}
          </div>
        </form>
      ) : saved ? (
        <WeeklyThemeBanner theme={saved}>
          {editable && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
              <button type="button" onClick={() => startEdit(saved)} className={primaryButton}>
                Edit
              </button>
              {isClass && (
                <>
                  <button type="button" disabled={busy !== null} onClick={createProject} className={textLink}>
                    {busy === 'project' ? 'Creating…' : 'Create Friday project'}
                  </button>
                  <a href={`/whiteboard?class=${scope}&themeQuestion=${encodeURIComponent(saved.question)}`} className={textLink}>
                    Open whiteboard
                  </a>
                </>
              )}
            </div>
          )}
        </WeeklyThemeBanner>
      ) : (
        <div className="rounded-[12px] border border-[var(--line)] bg-white p-6">
          <p className="text-sm text-[var(--slate)]">
            {editable ? 'No theme for this week yet.' : 'No theme has been set for this week.'}
          </p>
          {editable && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => startEdit(null)} className={primaryButton}>
                Add theme
              </button>
              <button type="button" onClick={copyLastWeek} className={textLink}>
                Copy last week
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
