'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import RichTextEditor from '@/components/RichTextEditor'
import WeeklyThemeBanner from '@/components/WeeklyThemeBanner'
import { MAX_QUESTION_LENGTH, MAX_SKILLS_PER_SUBJECT, THEME_LESSON_DAYS, type ThemeLesson, type ThemeLessonDay, type WeeklyTheme } from '@/lib/weekly-theme'
import { ATTACHMENT_TYPES, MAX_ATTACHMENTS, THUMBNAIL_TYPES, formatBytes } from '@/lib/weekly-theme-files'
import {
  SCHOOL_SCOPE, SUGGESTED_SUBJECTS, canEditScope, emptyForm, formError, formStateFromTheme,
  requestBodyFromForm, scopeOptions, shiftWeek, themeErrorMessage, themeForScope, toggleSubject,
  weekRangeLabel, type SubjectDetail, type ThemeFormState, type UploadedFile,
} from '@/lib/weekly-theme-view'
import { mondayOf } from '@/lib/week-calendar'
import WeeklyThemeSubjectAligner, { type CurriculumPlan, type CurriculumSubject } from './WeeklyThemeSubjectAligner'
import WeeklyThemeSavedLessons from './WeeklyThemeSavedLessons'

type ClassOption = { id: string; name: string }
type Status = { kind: 'ok' | 'error'; text: string } | null

const fieldBase = 'rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus-visible:border-[var(--emerald)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--emerald)] disabled:bg-[var(--bg-soft)]'
const field = `w-full ${fieldBase}`
const primaryButton = 'rounded-[10px] bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--navy-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] disabled:opacity-50'
const quietButton = 'rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] disabled:opacity-50'
const textLink = 'rounded-[8px] px-1 py-1 text-sm font-semibold text-[var(--slate)] underline-offset-2 hover:text-[var(--navy)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] disabled:opacity-50'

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
  role, classes, today, curriculumSubjects = [], curriculumPlans = [],
}: {
  role: 'operator' | 'teacher_guide'; classes: ClassOption[]; today: string; timeZone?: string
  curriculumSubjects?: CurriculumSubject[]; curriculumPlans?: CurriculumPlan[]
}) {
  const options = useMemo(() => scopeOptions(role, classes), [role, classes])
  const classIds = useMemo(() => classes.map((c) => c.id), [classes])
  const thisWeek = mondayOf(today)
  const [weekStart, setWeekStart] = useState(thisWeek)
  const [scope, setScope] = useState(role === 'operator' ? SCHOOL_SCOPE : (options.find((o) => o.editable)?.value ?? SCHOOL_SCOPE))
  const [themes, setThemes] = useState<WeeklyTheme[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<ThemeFormState>(emptyForm)
  const [showError, setShowError] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [busy, setBusy] = useState<null | 'saving' | 'deleting' | 'uploading' | 'project'>(null)
  const [customSubject, setCustomSubject] = useState('')
  const [plannerDay, setPlannerDay] = useState<ThemeLessonDay | 'all'>('Monday')
  const [isAddingLesson, setIsAddingLesson] = useState(false)
  const [newLessonDay, setNewLessonDay] = useState<ThemeLessonDay>('Monday')
  const [newLessonSubject, setNewLessonSubject] = useState('')
  const [newLessonTitle, setNewLessonTitle] = useState('')
  const [newLessonSkills, setNewLessonSkills] = useState<string[]>([])
  const [newLessonNotes, setNewLessonNotes] = useState('')
  const [addLessonError, setAddLessonError] = useState<string | null>(null)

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
      if (!res.ok) { setThemes([]); setStatus({ kind: 'error', text: await readError(res) }); return }
      const body = (await res.json()) as { themes: WeeklyTheme[] }
      if (id === requestId.current) setThemes(body.themes ?? [])
    } catch {
      if (id === requestId.current) setStatus({ kind: 'error', text: 'Weekly themes could not be loaded. Check your connection.' })
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [])

  useEffect(() => { void load(weekStart) }, [load, weekStart])

  function goTo(week: string) { setWeekStart(week); setEditing(false); setStatus(null) }

  function startEdit(theme: WeeklyTheme | null) {
    setForm(formStateFromTheme(theme))
    setShowError(false); setStatus(null); setIsAddingLesson(false); setAddLessonError(null); setEditing(true)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (formError(form, weekStart)) { setShowError(true); return }
    setBusy('saving'); setStatus(null)
    try {
      const res = await fetch('/api/weekly-themes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBodyFromForm(form, { weekStart, scope, version: saved?.version, previous: previousTheme })),
      })
      if (res.status === 409) {
        setStatus({ kind: 'error', text: 'Another user edited this theme. Reloading the latest version…' })
        await load(weekStart); setEditing(false); return
      }
      if (!res.ok) throw new Error(await readError(res))
      const json = (await res.json()) as { theme: WeeklyTheme }
      setThemes((prev) => [...prev.filter((t) => t.id !== json.theme.id), json.theme])
      setEditing(false); setStatus({ kind: 'ok', text: 'Theme saved.' })
    } catch (error) {
      setStatus({ kind: 'error', text: error instanceof Error ? error.message : 'Could not save theme.' })
    } finally { setBusy(null) }
  }

  async function remove() {
    if (!saved || !confirm('Delete this weekly theme?')) return
    setBusy('deleting'); setStatus(null)
    try {
      const res = await fetch(`/api/weekly-themes?id=${encodeURIComponent(saved.id)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(await readError(res))
      setThemes((prev) => prev.filter((t) => t.id !== saved.id))
      setEditing(false); setStatus({ kind: 'ok', text: 'Theme deleted.' })
    } catch (error) {
      setStatus({ kind: 'error', text: error instanceof Error ? error.message : 'Could not delete theme.' })
    } finally { setBusy(null) }
  }

  async function addFiles(kind: 'thumbnail' | 'attachment', list: FileList | null) {
    if (!list || list.length === 0) return
    setBusy('uploading'); setStatus(null)
    try {
      if (kind === 'thumbnail') {
        const file = await uploadFile(list[0], 'thumbnail')
        setForm((f) => ({ ...f, thumbnail: file }))
      } else {
        const slice = Array.from(list).slice(0, MAX_ATTACHMENTS - form.attachments.length)
        const uploaded = await Promise.all(slice.map((f) => uploadFile(f, 'attachment')))
        setForm((f) => ({ ...f, attachments: [...f.attachments, ...uploaded] }))
      }
    } catch (error) {
      setStatus({ kind: 'error', text: error instanceof Error ? error.message : 'Could not upload file.' })
    } finally { setBusy(null) }
  }

  async function copyLastWeek() {
    const prevWeek = shiftWeek(weekStart, -1)
    setStatus(null)
    try {
      const res = await fetch(`/api/weekly-themes?from=${prevWeek}&to=${prevWeek}`)
      if (!res.ok) throw new Error(await readError(res))
      const json = (await res.json()) as { themes: WeeklyTheme[] }
      const source = themeForScope(json.themes ?? [], prevWeek, scope)
      if (!source) { setStatus({ kind: 'error', text: 'No theme was found for last week.' }); return }
      setForm(formStateFromTheme(source)); setEditing(true); setShowError(false)
    } catch (error) {
      setStatus({ kind: 'error', text: error instanceof Error ? error.message : 'Could not copy last week.' })
    }
  }

  async function createProject() {
    if (!isClass || !saved) return
    setBusy('project'); setStatus(null)
    try {
      const res = await fetch('/api/curriculum/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ class_id: scope, title: `${saved.question} Project`, description: saved.summary || saved.question }),
      })
      if (!res.ok) throw new Error(await readError(res))
      const json = (await res.json()) as { project?: { id: string } }
      if (json.project?.id) window.location.href = `/classes/${scope}/projects/${json.project.id}`
      else setStatus({ kind: 'ok', text: 'Project created.' })
    } catch (error) {
      setStatus({ kind: 'error', text: error instanceof Error ? error.message : 'Could not create project.' })
    } finally { setBusy(null) }
  }

  function addCustomSubject() {
    const raw = customSubject.trim()
    if (!raw) return
    setForm((f) => ({ ...f, subjects: toggleSubject(f.subjects, raw) }))
    setCustomSubject('')
  }

  function updateSubjectDetail(subject: string, patch: Partial<SubjectDetail>) {
    setForm((f) => {
      const cur = f.subjectDetails?.[subject] ?? { focus: '', skills: [], lessons: [] }
      return { ...f, subjectDetails: { ...(f.subjectDetails ?? {}), [subject]: { ...cur, ...patch } } }
    })
  }

  function addSkill(subject: string, skill: string) {
    setForm((f) => {
      const cur = f.subjectDetails?.[subject] ?? { focus: '', skills: [], lessons: [] }
      if (cur.skills.length >= MAX_SKILLS_PER_SUBJECT || cur.skills.some((s) => s.toLowerCase() === skill.toLowerCase())) return f
      return { ...f, subjectDetails: { ...(f.subjectDetails ?? {}), [subject]: { ...cur, skills: [...cur.skills, skill] } } }
    })
  }

  function removeSkill(subject: string, index: number) {
    setForm((f) => {
      const cur = f.subjectDetails?.[subject] ?? { focus: '', skills: [], lessons: [] }
      return { ...f, subjectDetails: { ...(f.subjectDetails ?? {}), [subject]: { ...cur, skills: cur.skills.filter((_, i) => i !== index) } } }
    })
  }

  function openAddLesson(day?: ThemeLessonDay) {
    setNewLessonDay(day ?? (plannerDay === 'all' ? 'Monday' : plannerDay))
    setNewLessonSubject(form.subjects.includes(newLessonSubject) ? newLessonSubject : (form.subjects[0] ?? ''))
    setNewLessonTitle(''); setNewLessonSkills([]); setNewLessonNotes(''); setAddLessonError(null); setIsAddingLesson(true)
  }

  function toggleLessonSkill(skill: string) {
    setNewLessonSkills((prev) => (prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]))
  }

  function saveLesson() {
    const trimmedTitle = newLessonTitle.trim()
    if (!trimmedTitle) return setAddLessonError('Enter a title for the lesson or project.')
    if (!newLessonSubject) return setAddLessonError('Select a subject for the lesson.')
    const lesson: ThemeLesson = {
      id: `lesson_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      day: newLessonDay,
      title: trimmedTitle.slice(0, 160),
      skills: newLessonSkills,
      ...(newLessonNotes.trim() ? { notes: newLessonNotes.trim().slice(0, 500) } : {}),
    }
    setForm((f) => {
      const cur = f.subjectDetails?.[newLessonSubject] ?? { focus: '', skills: [], lessons: [] }
      return { ...f, subjectDetails: { ...(f.subjectDetails ?? {}), [newLessonSubject]: { ...cur, lessons: [...(cur.lessons ?? []), lesson] } } }
    })
    setIsAddingLesson(false)
    if (plannerDay !== 'all') setPlannerDay(newLessonDay)
  }

  function removeLesson(subject: string, lessonId: string) {
    setForm((f) => {
      const cur = f.subjectDetails?.[subject] ?? { focus: '', skills: [], lessons: [] }
      return { ...f, subjectDetails: { ...(f.subjectDetails ?? {}), [subject]: { ...cur, lessons: (cur.lessons ?? []).filter((l) => l.id !== lessonId) } } }
    })
  }

  const activeSkills = useMemo(() => form.subjectDetails?.[newLessonSubject]?.skills ?? [], [form.subjectDetails, newLessonSubject])

  const lessonsByDay = useMemo(() => {
    const grouped: Record<ThemeLessonDay, (ThemeLesson & { subject: string })[]> = {
      Monday: [], Tuesday: [], Wednesday: [], Thursday: [], Friday: [],
    }
    for (const sub of form.subjects) {
      for (const l of form.subjectDetails?.[sub]?.lessons ?? []) if (grouped[l.day]) grouped[l.day].push({ ...l, subject: sub })
    }
    return grouped
  }, [form.subjects, form.subjectDetails])

  const totalLessons = useMemo(() => Object.values(lessonsByDay).reduce((s, a) => s + a.length, 0), [lessonsByDay])
  const subjectChoices = [...SUGGESTED_SUBJECTS, ...form.subjects.filter((s) => !SUGGESTED_SUBJECTS.some((x) => x.toLowerCase() === s.toLowerCase()))]

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6 lg:p-8">
      <header className="space-y-3">
        <h1 className="text-2xl font-extrabold text-[var(--navy)]">Weekly theme</h1>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-3 sm:flex-nowrap">
          <button type="button" onClick={() => goTo(shiftWeek(weekStart, -1))} aria-label="Previous week" className={`${quietButton} flex h-10 w-10 items-center justify-center px-0`}>‹</button>
          <p aria-live="polite" className="min-w-[11rem] text-center text-sm font-semibold text-[var(--navy)]">{weekRangeLabel(weekStart)}</p>
          <button type="button" onClick={() => goTo(shiftWeek(weekStart, 1))} aria-label="Next week" className={`${quietButton} flex h-10 w-10 items-center justify-center px-0`}>›</button>
          {weekStart !== thisWeek && <button type="button" onClick={() => goTo(thisWeek)} className={`${quietButton} h-10`}>This week</button>}
          {options.length > 1 && (
            <label className="flex w-full flex-col gap-1 whitespace-nowrap text-sm font-semibold text-[var(--slate)] sm:ml-auto sm:w-auto sm:flex-row sm:items-center sm:gap-2">
              Who sees it
              <select value={scope} onChange={(e) => { setScope(e.target.value); setEditing(false); setStatus(null) }} className={`${fieldBase} h-10 w-full max-w-full truncate text-ellipsis sm:w-56`}>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          )}
        </div>
      </header>

      <div role="status" aria-live="polite">
        {status && <p className={`rounded-[10px] px-3 py-2 text-sm ${status.kind === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{status.text}</p>}
      </div>

      {loading ? (
        <p className="rounded-[12px] border border-[var(--line)] bg-white p-6 text-sm text-[var(--slate)]">Loading…</p>
      ) : editing && editable ? (
        <form onSubmit={save} noValidate className="space-y-5 rounded-[12px] border border-[var(--line)] bg-white p-5">
          <div>
            <label htmlFor={questionId} className="block text-sm font-bold text-[var(--navy)]">Theme question <span className="font-normal text-[var(--slate)]">(required)</span></label>
            <input id={questionId} type="text" value={form.question} maxLength={MAX_QUESTION_LENGTH} onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))} aria-invalid={missingQuestion} aria-describedby={missingQuestion ? errorId : undefined} placeholder="What big question will we explore this week?" className={`${field} mt-1`} autoFocus />
            {missingQuestion && <p id={errorId} role="alert" className="mt-1 text-sm text-red-700">Add the theme question.</p>}
          </div>

          <div>
            <p id={descriptionLabelId} className="text-sm font-bold text-[var(--navy)]">Description <span className="font-normal text-[var(--slate)]">(optional)</span></p>
            <div className="mt-1"><RichTextEditor value={form.descriptionHtml} onChange={(html) => setForm((f) => ({ ...f, descriptionHtml: html }))} labelledBy={descriptionLabelId} /></div>
          </div>

          <div>
            <label htmlFor={filesId} className="block text-sm font-bold text-[var(--navy)]">Attachments <span className="font-normal text-[var(--slate)]">(optional)</span></label>
            <input id={filesId} type="file" multiple accept={ATTACHMENT_TYPES.join(',')} disabled={busy === 'uploading' || form.attachments.length >= MAX_ATTACHMENTS} onChange={(e) => { void addFiles('attachment', e.target.files); e.target.value = '' }} className="mt-1 block w-full text-sm text-[var(--slate)] file:mr-3 file:rounded-[8px] file:border file:border-[var(--line)] file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-[var(--navy)]" />
            {form.attachments.length > 0 && (
              <ul className="mt-2 space-y-1">
                {form.attachments.map((file) => (
                  <li key={file.path} className="flex items-center justify-between gap-2 text-sm text-[var(--navy)]">
                    <span className="truncate">{file.name} <span className="text-xs text-[var(--slate)]">{formatBytes(file.size)}</span></span>
                    <button type="button" className={textLink} onClick={() => setForm((f) => ({ ...f, attachments: f.attachments.filter((x) => x.path !== file.path) }))}>Remove<span className="sr-only"> {file.name}</span></button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label htmlFor={thumbId} className="block text-sm font-bold text-[var(--navy)]">Thumbnail image <span className="font-normal text-[var(--slate)]">(optional)</span></label>
            {form.thumbnail?.url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.thumbnail.url} alt="Thumbnail preview" className="mt-2 max-h-32 rounded-[10px] border border-[var(--line)]" />
            )}
            <input id={thumbId} type="file" accept={THUMBNAIL_TYPES.join(',')} disabled={busy === 'uploading'} onChange={(e) => { void addFiles('thumbnail', e.target.files); e.target.value = '' }} className="mt-1 block w-full text-sm text-[var(--slate)] file:mr-3 file:rounded-[8px] file:border file:border-[var(--line)] file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-[var(--navy)]" />
            {form.thumbnail && <button type="button" className={textLink} onClick={() => setForm((f) => ({ ...f, thumbnail: null }))}>Remove thumbnail</button>}
          </div>

          <fieldset>
            <legend className="text-sm font-bold text-[var(--navy)]">Subjects <span className="font-normal text-[var(--slate)]">(optional)</span></legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {subjectChoices.map((name) => {
                const on = form.subjects.some((s) => s.toLowerCase() === name.toLowerCase())
                return (
                  <button key={name} type="button" aria-pressed={on} onClick={() => setForm((f) => ({ ...f, subjects: toggleSubject(f.subjects, name) }))} className={`rounded-full border px-3 py-1 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] ${on ? 'border-[var(--emerald)] bg-emerald-50 text-[var(--emerald-dark)]' : 'border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]'}`}>{name}</button>
                )
              })}
              <input type="text" value={customSubject} maxLength={60} onChange={(e) => setCustomSubject(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomSubject() } }} onBlur={addCustomSubject} aria-label="Add another subject" placeholder="Add another" className={`${fieldBase} w-32 rounded-full py-1 text-xs`} />
            </div>

            {form.subjects.length > 0 && (
              <WeeklyThemeSubjectAligner form={form} curriculumSubjects={curriculumSubjects} curriculumPlans={curriculumPlans} onUpdateSubjectDetail={updateSubjectDetail} onAddSkill={addSkill} onRemoveSkill={removeSkill} />
            )}
          </fieldset>

          <div className="rounded-[12px] border border-[var(--line)] bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--navy)]">Daily Lessons &amp; Projects</h3>
                <p className="text-xs text-[var(--slate)]">Schedule weekly inquiry lessons, hands-on projects, and skill applications across Monday to Friday.</p>
              </div>
              {form.subjects.length > 0 && !isAddingLesson && (
                <button type="button" onClick={() => openAddLesson()} className={`${quietButton} flex items-center gap-1.5 text-xs font-semibold text-[var(--emerald-dark)] hover:border-[var(--emerald)] hover:bg-emerald-50`}>
                  <span className="text-base leading-none font-normal">+</span> Add Lesson
                </button>
              )}
            </div>

            {form.subjects.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-[var(--line)] bg-[var(--bg-soft)] p-4 text-center text-xs text-[var(--slate)]">Select at least one subject above to start planning daily lessons.</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {THEME_LESSON_DAYS.map((day) => (
                    <button key={day} type="button" onClick={() => setPlannerDay(day)} className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${plannerDay === day ? 'bg-[var(--navy)] text-white' : 'border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--navy)] hover:bg-white'}`}>
                      <span>{day}</span>
                      {lessonsByDay[day].length > 0 && <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${plannerDay === day ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'}`}>{lessonsByDay[day].length}</span>}
                    </button>
                  ))}
                  <button type="button" onClick={() => setPlannerDay('all')} className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${plannerDay === 'all' ? 'bg-[var(--navy)] text-white' : 'border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--navy)] hover:bg-white'}`}>
                    <span>All days</span>
                    {totalLessons > 0 && <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${plannerDay === 'all' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'}`}>{totalLessons}</span>}
                  </button>
                </div>

                {isAddingLesson && (
                  <div className="rounded-[10px] border border-[var(--emerald)] bg-emerald-50/40 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--navy)]">Add Daily Lesson / Project</h4>
                      <button type="button" onClick={() => { setIsAddingLesson(false); setAddLessonError(null) }} aria-label="Close add lesson form" className="rounded text-sm font-bold text-[var(--slate)] hover:text-[var(--navy)]">×</button>
                    </div>
                    {addLessonError && <p role="alert" className="rounded-[8px] bg-red-50 p-2 text-xs font-medium text-red-700">{addLessonError}</p>}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--slate)]">Day</label>
                        <select value={newLessonDay} onChange={(e) => setNewLessonDay(e.target.value as ThemeLessonDay)} className={`${field} mt-1 text-xs`}>
                          {THEME_LESSON_DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[var(--slate)]">Subject</label>
                        <select value={newLessonSubject} onChange={(e) => { setNewLessonSubject(e.target.value); setNewLessonSkills([]) }} className={`${field} mt-1 text-xs`}>
                          {form.subjects.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--slate)]">Title</label>
                      <input type="text" value={newLessonTitle} maxLength={160} onChange={(e) => setNewLessonTitle(e.target.value)} placeholder="e.g. Kinetic Energy Rollercoaster Model" className={`${field} mt-1 text-xs`} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--slate)]">Target skills <span className="font-normal">(from {newLessonSubject})</span></label>
                      {activeSkills.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {activeSkills.map((sk) => (
                            <button key={sk} type="button" onClick={() => toggleLessonSkill(sk)} className={`rounded-full px-2.5 py-0.5 text-xs font-medium border ${newLessonSkills.includes(sk) ? 'border-[var(--emerald)] bg-[var(--emerald)] text-white' : 'border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]'}`}>
                              {newLessonSkills.includes(sk) ? '✓ ' : '+ '}{sk}
                            </button>
                          ))}
                        </div>
                      ) : <p className="mt-1 text-xs text-[var(--slate)] italic">No skills listed under {newLessonSubject} yet.</p>}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--slate)]">Notes &amp; materials <span className="font-normal">(optional)</span></label>
                      <input type="text" value={newLessonNotes} maxLength={500} onChange={(e) => setNewLessonNotes(e.target.value)} placeholder="e.g. Materials: foam pipe insulation, marbles" className={`${field} mt-1 text-xs`} />
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button type="button" onClick={saveLesson} className={`${primaryButton} text-xs py-1.5`}>Save Lesson</button>
                      <button type="button" onClick={() => { setIsAddingLesson(false); setAddLessonError(null) }} className={`${quietButton} text-xs py-1.5`}>Cancel</button>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  {(plannerDay === 'all' ? THEME_LESSON_DAYS : [plannerDay]).map((d) => (
                    <div key={d} className="space-y-1.5">
                      {plannerDay === 'all' && (
                        <div className="flex items-center justify-between border-b border-[var(--line)] pb-1">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--navy)]">{d} ({lessonsByDay[d].length})</h4>
                          {!isAddingLesson && <button type="button" onClick={() => openAddLesson(d)} className={`${textLink} text-[11px] text-[var(--emerald-dark)]`}>+ Add</button>}
                        </div>
                      )}
                      {lessonsByDay[d].length === 0 ? (
                        <p className="text-xs text-[var(--slate)] italic py-1">No lessons scheduled{plannerDay !== 'all' ? ` for ${d}` : ''}.</p>
                      ) : (
                        lessonsByDay[d].map((l) => (
                          <div key={l.id} className="flex items-start justify-between gap-2 rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-2.5 text-xs">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--navy)] border border-[var(--line)]">{l.subject}</span>
                                <span className="font-bold text-[var(--navy)]">{l.title}</span>
                              </div>
                              {l.notes && <p className="text-[var(--slate)] mt-0.5">{l.notes}</p>}
                              {l.skills.length > 0 && <div className="flex flex-wrap gap-1 mt-1">{l.skills.map((s, i) => <span key={i} className="rounded-full border border-[var(--emerald)] bg-emerald-50 px-2 py-0.2 text-[10px] text-[var(--emerald-dark)]">{s}</span>)}</div>}
                            </div>
                            <button type="button" onClick={() => removeLesson(l.subject, l.id)} aria-label={`Remove lesson: ${l.title}`} className="rounded p-1 text-[var(--slate)] hover:text-red-600">Remove lesson ×</button>
                          </div>
                        ))
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="submit" disabled={busy !== null} className={primaryButton}>
              {busy === 'saving' ? 'Saving…' : busy === 'uploading' ? 'Uploading…' : 'Save theme'}
            </button>
            <button type="button" disabled={busy === 'saving'} onClick={() => setEditing(false)} className={quietButton}>Cancel</button>
            {saved && <button type="button" disabled={busy !== null} onClick={remove} className={`${textLink} ml-auto`}>Delete theme</button>}
          </div>
        </form>
      ) : saved ? (
        <div className="space-y-4">
          <WeeklyThemeBanner theme={saved}>
            {editable && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
                <button type="button" onClick={() => startEdit(saved)} className={primaryButton}>Edit</button>
                {isClass && (
                  <>
                    <button type="button" disabled={busy !== null} onClick={createProject} className={textLink}>
                      {busy === 'project' ? 'Creating…' : 'Create Friday project'}
                    </button>
                    <a href={`/whiteboard?class=${scope}&themeQuestion=${encodeURIComponent(saved.question)}`} className={textLink}>Open whiteboard</a>
                  </>
                )}
              </div>
            )}
          </WeeklyThemeBanner>
          <WeeklyThemeSavedLessons theme={saved} />
        </div>
      ) : (
        <div className="rounded-[12px] border border-[var(--line)] bg-white p-6">
          <p className="text-sm text-[var(--slate)]">{editable ? 'No theme for this week yet.' : 'No theme has been set for this week.'}</p>
          {editable && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => startEdit(null)} className={primaryButton}>Add theme</button>
              <button type="button" onClick={copyLastWeek} className={textLink}>Copy last week</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
