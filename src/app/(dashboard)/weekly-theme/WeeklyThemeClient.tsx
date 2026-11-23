'use client'

import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import {
  MAX_FOCUS_ITEMS,
  MAX_FOCUS_LENGTH,
  MAX_QUESTION_LENGTH,
  MAX_SUBJECT_LENGTH,
  MAX_SUMMARY_LENGTH,
  type WeeklyTheme,
} from '@/lib/weekly-theme'
import {
  SCHOOL_SCOPE,
  SUGGESTED_SUBJECTS,
  canEditScope,
  formError,
  formStateFromTheme,
  requestBodyFromForm,
  scopeOptions,
  shiftWeek,
  themeErrorMessage,
  themeForScope,
  upcomingWeeks,
  weekRangeLabel,
  weekRows,
  type ThemeFormState,
} from '@/lib/weekly-theme-view'
import { addDays } from '@/lib/week-calendar'

type ClassOption = { id: string; name: string }
type Status = { kind: 'ok' | 'error'; text: string } | null

const MAX_WEEKS_AWAY = 40
const field =
  'w-full rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus-visible:border-[var(--emerald)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--emerald)] disabled:bg-[var(--bg-soft)]'
const primaryButton =
  'rounded-[10px] bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--navy-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] disabled:opacity-50'
const quietButton =
  'rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] disabled:opacity-50'

async function readError(res: Response) {
  const body = (await res.json().catch(() => null)) as { error?: string } | null
  return themeErrorMessage(res.status, body?.error)
}

function Counter({ id, value, max }: { id: string; value: string; max: number }) {
  const over = value.length > max
  return (
    <span id={id} className={`text-xs ${over ? 'font-bold text-red-700' : 'text-[var(--slate)]'}`}>
      {value.length}/{max}
      {over ? ' (too long)' : ''}
    </span>
  )
}

function ThemeForm({
  initial,
  saved,
  weekStart,
  scope,
  saving,
  onSave,
  onCancel,
  onDelete,
  onCopy,
  canCopy,
}: {
  initial: ThemeFormState
  saved: WeeklyTheme | null
  weekStart: string
  scope: string
  saving: boolean
  onSave: (form: ThemeFormState) => void
  onCancel?: () => void
  onDelete: () => void
  onCopy: () => void
  canCopy: boolean
}) {
  const [form, setForm] = useState<ThemeFormState>(initial)
  const [localError, setLocalError] = useState<string | null>(null)
  const ids = useId()
  const used = new Set(form.rows.map((r) => r.subject.trim().toLowerCase()))
  const full = form.rows.length >= MAX_FOCUS_ITEMS

  const addRow = (subject = '') => {
    if (full) return
    setForm((f) => ({ ...f, rows: [...f.rows, { subject, focus: '' }] }))
  }
  const setRow = (i: number, patch: Partial<{ subject: string; focus: string }>) =>
    setForm((f) => ({ ...f, rows: f.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }))

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const problem = formError(form, weekStart)
        setLocalError(problem)
        if (!problem) onSave(form)
      }}
      className="space-y-4"
    >
      <div className="space-y-1">
        <label htmlFor={`${ids}-q`} className="block text-sm font-semibold text-[var(--navy)]">
          Inquiry question
        </label>
        <input
          id={`${ids}-q`}
          className={field}
          value={form.question}
          onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
          aria-describedby={`${ids}-qc`}
          placeholder="How does energy shape power?"
          maxLength={MAX_QUESTION_LENGTH + 50}
        />
        <Counter id={`${ids}-qc`} value={form.question} max={MAX_QUESTION_LENGTH} />
      </div>

      <div className="space-y-1">
        <label htmlFor={`${ids}-s`} className="block text-sm font-semibold text-[var(--navy)]">
          Summary
        </label>
        <textarea
          id={`${ids}-s`}
          className={`${field} min-h-24`}
          value={form.summary}
          onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
          aria-describedby={`${ids}-sc`}
          placeholder="What will learners explore this week, and why?"
        />
        <Counter id={`${ids}-sc`} value={form.summary} max={MAX_SUMMARY_LENGTH} />
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-[var(--navy)]">Subject focus</legend>
        <p className="text-xs text-[var(--slate)]">
          Say what each subject adds to the question. Up to {MAX_FOCUS_ITEMS} subjects.
        </p>
        <div className="flex flex-wrap gap-1.5" aria-label="Quick add subjects" role="group">
          {SUGGESTED_SUBJECTS.filter((s) => !used.has(s.toLowerCase())).map((s) => (
            <button
              key={s}
              type="button"
              disabled={full}
              onClick={() => addRow(s)}
              className="rounded-[8px] border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--emerald)] disabled:opacity-50"
            >
              Add {s}
            </button>
          ))}
          <button
            type="button"
            disabled={full}
            onClick={() => addRow()}
            className="rounded-[8px] border border-dashed border-[var(--slate-light)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--slate)] hover:bg-[var(--bg-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--emerald)] disabled:opacity-50"
          >
            Add another subject
          </button>
        </div>
        {form.rows.length === 0 && <p className="text-xs text-[var(--slate)]">No subjects added yet.</p>}
        <ul className="space-y-2.5">
          {form.rows.map((row, i) => (
            <li
              key={i}
              className="grid min-w-0 gap-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-3 sm:grid-cols-[160px_1fr_auto] sm:items-start"
            >
              <div className="space-y-1">
                <label htmlFor={`${ids}-sub-${i}`} className="block text-xs font-bold text-[var(--slate)]">
                  Subject {i + 1}
                </label>
                <input
                  id={`${ids}-sub-${i}`}
                  className={field}
                  value={row.subject}
                  maxLength={MAX_SUBJECT_LENGTH + 20}
                  onChange={(e) => setRow(i, { subject: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={`${ids}-foc-${i}`} className="block text-xs font-bold text-[var(--slate)]">
                  Focus for subject {i + 1}
                </label>
                <textarea
                  id={`${ids}-foc-${i}`}
                  className={`${field} min-h-16`}
                  value={row.focus}
                  onChange={(e) => setRow(i, { focus: e.target.value })}
                  aria-describedby={`${ids}-foc-${i}-c`}
                />
                <Counter id={`${ids}-foc-${i}-c`} value={row.focus} max={MAX_FOCUS_LENGTH} />
              </div>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, rows: f.rows.filter((_, j) => j !== i) }))}
                className={`${quietButton} text-xs py-1.5 px-3 sm:mt-5 text-red-600 hover:text-red-700`}
                aria-label={`Remove subject ${i + 1}${row.subject.trim() ? `, ${row.subject.trim()}` : ''}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </fieldset>

      {localError && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {localError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-2">
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving ? 'Saving...' : saved ? 'Save changes' : 'Save theme'}
        </button>
        {saved && onCancel && (
          <button type="button" onClick={onCancel} disabled={saving} className={quietButton}>
            Done editing
          </button>
        )}
        {canCopy && (
          <button type="button" onClick={onCopy} disabled={saving} className={quietButton}>
            Copy last week
          </button>
        )}
        {saved && (
          <button type="button" onClick={onDelete} disabled={saving} className={`${quietButton} text-red-700 sm:ml-auto`}>
            Delete theme
          </button>
        )}
      </div>
      <p className="sr-only">{scope === SCHOOL_SCOPE ? 'Editing the whole-school theme' : 'Editing a class theme'}</p>
    </form>
  )
}

export default function WeeklyThemeClient({
  role,
  classes,
  today,
  timeZone,
}: {
  role: string
  classes: ClassOption[]
  /** Today's date in the school time zone (yyyy-mm-dd). */
  today: string
  timeZone: string
}) {
  const thisWeek = useMemo(() => upcomingWeeks(today, 1)[0], [today])
  const [weekStart, setWeekStart] = useState(thisWeek)
  const options = useMemo(() => scopeOptions(role, classes), [role, classes])
  const classIds = useMemo(() => classes.map((c) => c.id), [classes])
  const classNames = useMemo(() => Object.fromEntries(classes.map((c) => [c.id, c.name])), [classes])
  const [scope, setScope] = useState(options.find((o) => o.editable)?.value ?? SCHOOL_SCOPE)
  const [themes, setThemes] = useState<WeeklyTheme[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [nonce, setNonce] = useState(0)
  const [seed, setSeed] = useState<ThemeFormState | null>(null)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [stale, setStale] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [actionClass, setActionClass] = useState(classes[0]?.id ?? '')
  const [creatingAssignment, setCreatingAssignment] = useState(false)
  const [isEditing, setIsEditing] = useState(false)

  useEffect(() => {
    let cancelled = false
    const from = [addDays(weekStart, -7), thisWeek].sort()[0]
    const to = addDays([weekStart, addDays(thisWeek, 21)].sort().at(-1) as string, 6)
    fetch(`/api/weekly-themes?from=${from}&to=${to}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(await readError(res))
        return ((await res.json()) as { themes: WeeklyTheme[] }).themes ?? []
      })
      .then((list) => {
        if (cancelled) return
        setThemes(list)
        setLoadError(null)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setThemes((t) => t ?? [])
        setLoadError(e instanceof Error ? e.message : 'Weekly themes could not be loaded. Refresh to try again.')
      })
    return () => {
      cancelled = true
    }
  }, [weekStart, thisWeek, refresh])

  const go = useCallback(
    (next: string) => {
      const limit = MAX_WEEKS_AWAY * 7
      if (Math.abs((Date.parse(`${next}T00:00:00Z`) - Date.parse(`${thisWeek}T00:00:00Z`)) / 86400000) > limit) return
      setWeekStart(next)
      setSeed(null)
      setStale(false)
      setStatus(null)
      setConfirmDelete(false)
      setIsEditing(false)
    },
    [thisWeek],
  )

  const saved = themes ? themeForScope(themes, weekStart, scope) : null
  const editable = canEditScope(role, scope, classIds)
  const previous = themes ? themeForScope(themes, shiftWeek(weekStart, -1), scope) : null

  const timelineWeeks = useMemo(() => {
    const base = upcomingWeeks(thisWeek, 4)
    if (!base.includes(weekStart)) {
      return Array.from(new Set([...base, weekStart])).sort()
    }
    return base
  }, [thisWeek, weekStart])

  const rows = weekRows(themes ?? [], timelineWeeks, classNames)

  const reload = () => {
    setSeed(null)
    setStale(false)
    setStatus(null)
    setRefresh((n) => n + 1)
    setNonce((n) => n + 1)
  }

  async function save(form: ThemeFormState) {
    setSaving(true)
    setStatus(null)
    try {
      const res = await fetch('/api/weekly-themes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBodyFromForm(form, { weekStart, scope, version: saved?.version })),
      })
      if (!res.ok) {
        if (res.status === 409) setStale(true)
        setStatus({ kind: 'error', text: await readError(res) })
        return
      }
      setStale(false)
      setSeed(null)
      setIsEditing(false)
      setStatus({ kind: 'ok', text: 'Theme saved.' })
      setRefresh((n) => n + 1)
    } catch {
      setStatus({ kind: 'error', text: 'Weekly themes could not be saved. Check your connection and try again.' })
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!saved) return
    setSaving(true)
    setStatus(null)
    setConfirmDelete(false)
    try {
      const res = await fetch(`/api/weekly-themes?id=${saved.id}&version=${saved.version}`, { method: 'DELETE' })
      if (!res.ok) {
        if (res.status === 409) setStale(true)
        setStatus({ kind: 'error', text: await readError(res) })
        return
      }
      setSeed(null)
      setIsEditing(false)
      setStatus({ kind: 'ok', text: 'Theme deleted.' })
      setRefresh((n) => n + 1)
      setNonce((n) => n + 1)
    } catch {
      setStatus({ kind: 'error', text: 'The theme could not be deleted. Check your connection and try again.' })
    } finally {
      setSaving(false)
    }
  }

  function copyLast() {
    if (!previous) {
      setStatus({ kind: 'error', text: 'There is no theme for last week to copy.' })
      return
    }
    setSeed(formStateFromTheme(previous))
    setNonce((n) => n + 1)
    setIsEditing(true)
    setStatus({ kind: 'ok', text: "Last week's theme is filled in. Save to keep it." })
  }

  const scopeLabel = options.find((o) => o.value === scope)?.label ?? 'Whole school'
  const formKey = `${scope}|${weekStart}|${saved?.id ?? 'new'}|${saved?.version ?? 0}|${nonce}`
  const showForm = editable && (!saved || isEditing)

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      {/* 1. Unified Top Bar */}
      <header className="flex flex-col gap-4 rounded-[16px] border border-[var(--line)] bg-white p-4 shadow-sm sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--slate)]">Curriculum</span>
            <span className="text-xs text-[var(--slate-light)]">•</span>
            <span className="text-xs text-[var(--slate)]">School time zone: {timeZone}</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--navy)] sm:text-3xl">Weekly theme</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="theme-scope" className="whitespace-nowrap text-xs font-bold text-[var(--slate)]">
              Who sees it
            </label>
            <select
              id="theme-scope"
              className="rounded-[10px] border border-[var(--line)] bg-white px-3 py-1.5 text-sm font-medium text-[var(--navy)] focus-visible:border-[var(--emerald)] focus-visible:outline focus-visible:outline-2"
              value={scope}
              onChange={(e) => {
                setScope(e.target.value)
                setSeed(null)
                setStale(false)
                setStatus(null)
                setConfirmDelete(false)
                setIsEditing(false)
              }}
            >
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                  {o.editable ? '' : ' (view only)'}
                </option>
              ))}
            </select>
          </div>

          <nav aria-label="Choose a week" className="flex flex-wrap items-center gap-1 rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-1">
            <button
              type="button"
              className="rounded-[8px] px-2.5 py-1 text-xs font-semibold text-[var(--navy)] hover:bg-white transition-colors"
              onClick={() => go(shiftWeek(weekStart, -1))}
              aria-label="Previous week"
            >
              ‹ Prev
            </button>
            <button
              type="button"
              className={`rounded-[8px] px-2.5 py-1 text-xs font-semibold transition-colors ${
                weekStart === thisWeek
                  ? 'bg-white text-[var(--navy)] shadow-xs'
                  : 'text-[var(--slate)] hover:bg-white hover:text-[var(--navy)]'
              }`}
              onClick={() => go(thisWeek)}
              aria-pressed={weekStart === thisWeek}
            >
              This week
            </button>
            <button
              type="button"
              className="rounded-[8px] px-2.5 py-1 text-xs font-semibold text-[var(--navy)] hover:bg-white transition-colors"
              onClick={() => go(shiftWeek(weekStart, 1))}
              aria-label="Next week"
            >
              Next ›
            </button>
            <span className="border-l border-[var(--line)] pl-2 pr-1 text-xs font-semibold text-[var(--navy)] whitespace-nowrap">
              {weekRangeLabel(weekStart, { includeYear: true })}
            </span>
          </nav>
        </div>
      </header>

      {/* Status & Alerts */}
      <div role="status" aria-live="polite" className="min-h-0">
        {status && (
          <p
            role={status.kind === 'error' ? 'alert' : undefined}
            className={`rounded-[10px] border px-3 py-2 text-sm font-medium ${
              status.kind === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            {status.text}
          </p>
        )}
        {loadError && !status && (
          <p role="alert" className="rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-800">
            {loadError}
          </p>
        )}
      </div>

      {stale && (
        <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span>Someone else changed this theme. Reload to see the latest version. Unsaved edits here will be replaced.</span>
          <button type="button" onClick={reload} className={quietButton}>
            Reload latest theme
          </button>
        </div>
      )}

      {/* 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left Column (Main Focus & Pedagogical Engine) */}
        <main className="space-y-6">
          {themes === null ? (
            <section className="rounded-[16px] border border-[var(--line)] bg-white p-8 text-center text-sm text-[var(--slate)]">
              Loading themes...
            </section>
          ) : showForm ? (
            /* Edit / Create Form Mode */
            <section aria-labelledby="theme-form-heading" className="space-y-4 rounded-[16px] border border-[var(--line)] bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-4">
                <div>
                  <h2 id="theme-form-heading" className="text-lg font-bold text-[var(--navy)]">
                    {saved ? `Edit ${scopeLabel} Theme` : `New Theme for ${scopeLabel}`}
                  </h2>
                  <p className="text-xs text-[var(--slate)]">{weekRangeLabel(weekStart)}</p>
                </div>
                {saved && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false)
                      setSeed(null)
                    }}
                    className={quietButton}
                  >
                    View theme overview
                  </button>
                )}
              </div>

              <ThemeForm
                key={formKey}
                initial={seed ?? formStateFromTheme(saved)}
                saved={saved}
                weekStart={weekStart}
                scope={scope}
                saving={saving}
                onSave={save}
                onCancel={() => {
                  setIsEditing(false)
                  setSeed(null)
                }}
                onDelete={() => setConfirmDelete(true)}
                onCopy={copyLast}
                canCopy
              />

              {confirmDelete && saved && (
                <div role="alertdialog" aria-labelledby="delete-heading" className="mt-4 space-y-3 rounded-[12px] border border-red-200 bg-red-50 p-4">
                  <p id="delete-heading" className="text-sm font-semibold text-red-900">
                    Delete this theme? Families and learners will stop seeing it.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={remove}
                      className="rounded-[10px] bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                    >
                      Delete theme
                    </button>
                    <button type="button" onClick={() => setConfirmDelete(false)} className={quietButton}>
                      Keep theme
                    </button>
                  </div>
                </div>
              )}
            </section>
          ) : saved ? (
            /* Active Theme Overview Mode */
            <section aria-labelledby="theme-overview-heading" className="space-y-5 rounded-[16px] border border-[var(--line)] bg-white p-5 shadow-sm sm:p-6">
              {/* Overview Header with Scope & Edit action */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-4">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                    Active Theme
                  </span>
                  <span className="text-xs font-semibold text-[var(--slate)]">{scopeLabel}</span>
                </div>
                {editable ? (
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className={quietButton}
                  >
                    Edit theme
                  </button>
                ) : (
                  <span className="text-xs font-medium text-[var(--slate)]">View only</span>
                )}
              </div>

              {/* Inquiry Question & Context Hero */}
              <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-soft)] p-5">
                <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                  Inquiry Question
                </p>
                <h2 id="theme-overview-heading" className="text-xl font-bold tracking-tight text-[var(--navy)] sm:text-2xl">
                  {saved.question}
                </h2>
                {saved.summary && (
                  <p className="mt-3 border-t border-[var(--line)] pt-3 text-sm leading-relaxed text-[var(--slate)]">
                    {saved.summary}
                  </p>
                )}
              </div>

              {/* Quick Actions Bar embedded right in the overview hero */}
              <div className="rounded-[12px] border border-[var(--line)] bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--navy)]">Quick Actions</h3>
                    <p className="text-xs text-[var(--slate)]">
                      Connect this inquiry to assignments, whiteboard, and classes.
                    </p>
                  </div>

                  {classes.length > 0 && (
                    <div className="flex items-center gap-2">
                      <label htmlFor="action-class" className="whitespace-nowrap text-xs font-bold text-[var(--slate)]">
                        Target class
                      </label>
                      <select
                        id="action-class"
                        className="rounded-[8px] border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs text-[var(--navy)] focus-visible:border-[var(--emerald)] focus-visible:outline focus-visible:outline-2"
                        value={actionClass}
                        onChange={(e) => setActionClass(e.target.value)}
                      >
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={creatingAssignment || !actionClass}
                    onClick={async () => {
                      if (!actionClass || !saved) return
                      setCreatingAssignment(true)
                      setStatus(null)
                      try {
                        const res = await fetch('/api/weekly-themes/create-assignment', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ themeId: saved.id, classId: actionClass }),
                        })
                        if (!res.ok) {
                          const body = (await res.json().catch(() => null)) as { error?: string } | null
                          setStatus({ kind: 'error', text: body?.error ?? 'The assignment could not be created.' })
                          return
                        }
                        setStatus({ kind: 'ok', text: 'Friday Community Project created! View it in Assignments.' })
                      } catch {
                        setStatus({ kind: 'error', text: 'The assignment could not be created. Check your connection.' })
                      } finally {
                        setCreatingAssignment(false)
                      }
                    }}
                    className={primaryButton}
                  >
                    {creatingAssignment ? 'Creating...' : 'Create Friday Community Project'}
                  </button>

                  <a
                    href={`/whiteboard?class=${actionClass}&themeQuestion=${encodeURIComponent(saved.question)}`}
                    className={quietButton}
                  >
                    Open Theme Whiteboard
                  </a>

                  <a href="/classes" className={quietButton}>
                    Frame Class Sessions
                  </a>
                </div>
              </div>

              {/* Subject Focus Grid */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[var(--navy)]">Subject Focus</h3>
                  {saved.subject_focus?.length ? (
                    <span className="text-xs font-medium text-[var(--slate)]">
                      {saved.subject_focus.length} subject{saved.subject_focus.length === 1 ? '' : 's'}
                    </span>
                  ) : null}
                </div>

                {saved.subject_focus && saved.subject_focus.length > 0 ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {saved.subject_focus.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-[10px] border border-[var(--line)] bg-white p-3.5 space-y-1.5 transition-colors hover:border-[var(--slate-light)]"
                      >
                        <span className="inline-block rounded-md border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--navy)]">
                          {item.subject}
                        </span>
                        <p className="text-xs leading-relaxed text-[var(--slate)]">
                          {item.focus || 'No specific focus details provided.'}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-[10px] border border-dashed border-[var(--line)] p-4 text-center text-xs text-[var(--slate)]">
                    No subject focus items specified for this theme.
                  </p>
                )}
              </div>
            </section>
          ) : (
            /* No Theme Set for View-only Scope */
            <section aria-labelledby="no-theme-heading" className="rounded-[16px] border border-[var(--line)] bg-white p-8 text-center shadow-sm space-y-2">
              <h2 id="no-theme-heading" className="text-base font-semibold text-[var(--navy)]">
                No theme has been set for this week.
              </h2>
              <p className="text-xs text-[var(--slate)]">
                {scope === SCHOOL_SCOPE
                  ? 'Only school leaders can change the whole-school theme. You can see it here once created.'
                  : 'You can only change themes for classes you guide.'}
              </p>
            </section>
          )}
        </main>

        {/* Right Column / Rail (Interactive Upcoming Weeks Timeline) */}
        <aside aria-labelledby="upcoming-timeline-heading" className="space-y-3 rounded-[16px] border border-[var(--line)] bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
            <div>
              <h2 id="upcoming-timeline-heading" className="text-sm font-bold uppercase tracking-wider text-[var(--navy)]">
                Upcoming Weeks
              </h2>
              <p className="text-xs text-[var(--slate)]">Click to plan or review</p>
            </div>
            <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--slate)]">
              {rows.length} weeks
            </span>
          </div>

          <div className="space-y-2.5">
            {rows.map((row) => {
              const isSelected = row.weekStart === weekStart
              const isThisWeek = row.weekStart === thisWeek
              const hasTheme = row.entries.length > 0

              return (
                <button
                  key={row.weekStart}
                  type="button"
                  onClick={() => go(row.weekStart)}
                  aria-current={isSelected ? 'date' : undefined}
                  className={`w-full text-left rounded-[12px] p-3 transition-all border ${
                    isSelected
                      ? 'border-[var(--navy)] bg-[var(--bg-soft)] ring-1 ring-[var(--navy)] shadow-xs'
                      : 'border-[var(--line)] bg-white hover:border-[var(--slate-light)] hover:bg-[var(--bg-soft)]/50'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className={`truncate text-xs font-bold ${isSelected ? 'text-[var(--navy)]' : 'text-slate-700'}`}>
                        {row.label}
                      </span>
                      {isThisWeek && (
                        <span className="shrink-0 rounded bg-[var(--navy)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          This week
                        </span>
                      )}
                    </div>
                    {hasTheme ? (
                      <span className="inline-flex shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        Set
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--slate)]">
                        No theme
                      </span>
                    )}
                  </div>

                  {hasTheme ? (
                    <div className="mt-1 space-y-1">
                      {row.entries.map((e) => (
                        <p key={e.id} className="text-xs text-[var(--slate)] line-clamp-2">
                          <span className="font-semibold text-[var(--navy)]">{e.scopeLabel}:</span> {e.question}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs italic text-[var(--slate-light)]">No theme set yet</p>
                  )}
                </button>
              )
            })}
          </div>
        </aside>
      </div>
    </div>
  )
}
