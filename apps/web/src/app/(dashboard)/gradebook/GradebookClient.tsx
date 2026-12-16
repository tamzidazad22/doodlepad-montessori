'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Archive, BookOpen, Calendar, ChevronDown, Leaf, Plus, RefreshCw, RotateCcw, Target, X } from 'lucide-react'
import { MAX_NOTE_LENGTH, type GradebookScore, type GradebookSkill, type MasteryLevel } from '@/lib/gradebook'
import { EvidencePicker, type DraftEvidence } from './EvidencePicker'
import {
  DEFAULT_REVISIT_AFTER_DAYS,
  DEFAULT_REVISIT_BELOW_LEVEL,
  LEVEL_LABELS,
  buildGradebookGrid,
  buildRevisitQueue,
  type GridCell,
  type GridStudent,
} from '@/lib/gradebook-grid'
import { RevisitQueue } from './RevisitQueue'
import { StudentReportCard } from './StudentReportCard'
import { gradebookEmptyState, syncResultMessage, type SyncCounts, type SyncMessage } from '@/lib/gradebook-empty-state'

type SyncSource = 'goals' | 'curriculum_topics' | 'weekly_themes' | 'montessori_albums'

type ClassOption = { id: string; name: string; studentCount: number }
type ClassData = {
  class: { id: string; name: string }
  students: GridStudent[]
  skills: GradebookSkill[]
  scores: GradebookScore[]
  hasPlans?: boolean
  goalCount?: number | null
}

const LEVELS: MasteryLevel[] = [0, 1, 2, 3, 4]

const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--navy-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
const btnSecondary =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--line)] bg-white px-4 py-2 text-sm font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
const field =
  'w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]'

const levelTone: Record<MasteryLevel, string> = {
  0: 'border-[var(--line)] bg-white text-slate-700',
  1: 'border-[var(--line)] bg-[var(--bg-soft)] text-slate-700',
  2: 'border-slate-300 bg-[var(--bg-soft)] text-slate-800',
  3: 'border-emerald-200 bg-[var(--emerald-tint)] text-emerald-900',
  4: 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-emerald-900',
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      ...init,
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    })
  } catch {
    throw new Error('We could not reach the server. Check your connection and try again.')
  }
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok) throw new Error(body?.error || 'Something went wrong. Try again.')
  return body as T
}

const formatDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d)
}

/** Right-hand panel with focus handling, Escape to close and a Tab loop. */
function Panel({
  title,
  description,
  onClose,
  children,
}: {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    const root = ref.current
    const first =
      root?.querySelector<HTMLElement>('[data-autofocus]') ??
      root?.querySelector<HTMLElement>('input, textarea, select') ??
      root?.querySelector<HTMLElement>('button')
    first?.focus()
  }, [])

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab' || !ref.current) return
    const focusable = Array.from(
      ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'),
    )
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex bg-slate-900/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        onKeyDown={onKeyDown}
        className="ml-auto flex h-full w-full max-w-md flex-col overflow-y-auto bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] p-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-bold text-[var(--navy)]">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-sm text-[var(--slate)]">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 text-[var(--slate)] hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 p-5">{children}</div>
      </div>
    </div>
  )
}

const toDraft = (items: GradebookScore['evidence'] | undefined): DraftEvidence[] =>
  (items ?? []).map((e) => ({
    file_id: e.file_id,
    url: e.url,
    title: e.title ?? '',
    ...(e.url?.includes('/weekly-theme') || e.title?.startsWith('Lesson:') ? { mediaType: 'text/lesson' } : {}),
  }))
const toStored = (e: DraftEvidence) => ({
  ...(e.file_id ? { file_id: e.file_id } : {}),
  ...(e.url ? { url: e.url } : {}),
  ...(e.title ? { title: e.title } : {}),
})

function ScoreForm({
  classId,
  student,
  skill,
  cell,
  presetLevel,
  onClose,
  onSaved,
}: {
  classId: string
  student: GridStudent
  skill: GradebookSkill
  cell: GridCell
  presetLevel: MasteryLevel | null
  onClose: () => void
  onSaved: (score: GradebookScore) => void
}) {
  const latest = cell.latest
  const [mode, setMode] = useState<'new' | 'edit'>('new')
  const [level, setLevel] = useState<MasteryLevel | null>(presetLevel)
  const [note, setNote] = useState('')
  const [evidence, setEvidence] = useState<DraftEvidence[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const noteId = useId()

  function chooseMode(next: 'new' | 'edit') {
    setMode(next)
    setError('')
    if (next === 'edit' && latest) {
      setLevel(latest.level)
      setNote(latest.note)
      setEvidence(toDraft(latest.evidence))
    } else {
      setLevel(null)
      setNote('')
      setEvidence([])
    }
  }

  async function save() {
    if (saving) return
    if (level === null) {
      setError('Choose a level from 0 to 4.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const body: Record<string, unknown> = { classId, studentId: student.id, skillId: skill.id, level, note, evidence: evidence.map(toStored) }
      if (mode === 'edit' && latest) {
        body.attempt = latest.attempt
        body.version = latest.version
      }
      const { score } = await request<{ score: GradebookScore }>('/api/gradebook/scores', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      onSaved(score)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The score could not be saved. Try again.')
      setSaving(false)
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    const target = e.target as HTMLElement
    if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') return
    if (/^[0-4]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault()
      setLevel(Number(e.key) as MasteryLevel)
      return
    }
    if (e.key === 'Enter' && target.getAttribute('role') === 'radio' && level !== null) {
      e.preventDefault()
      void save()
    }
  }

  const history = [...cell.scores].reverse()

  return (
    <Panel
      title={`${student.name}: ${skill.name}`}
      description={skill.subject ? `${skill.subject}. Pick a level from 0 to 4, or press 0 to 4 on your keyboard.` : 'Pick a level from 0 to 4, or press 0 to 4 on your keyboard.'}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
        onKeyDown={onKeyDown}
        className="space-y-5"
      >
        {latest && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-[var(--navy)]">What would you like to do?</legend>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" name="mode" checked={mode === 'new'} onChange={() => chooseMode('new')} className="accent-[var(--emerald)]" />
              Add another attempt (attempt {latest.attempt + 1})
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" name="mode" checked={mode === 'edit'} onChange={() => chooseMode('edit')} className="accent-[var(--emerald)]" />
              Correct the latest attempt (attempt {latest.attempt})
            </label>
          </fieldset>
        )}

        <div role="radiogroup" aria-label="Level" className="space-y-2">
          <p className="text-sm font-semibold text-[var(--navy)]">Level</p>
          <div className="grid grid-cols-5 gap-2">
            {LEVELS.map((l) => {
              const selected = level === l
              return (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-autofocus={selected || (level === null && l === 0) ? '' : undefined}
                  onClick={() => setLevel(l)}
                  className={`rounded-lg border px-1 py-2 text-center text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-1 ${
                    selected ? 'border-[var(--navy)] bg-[var(--navy)] text-white' : 'border-[var(--line)] bg-white text-slate-700 hover:bg-[var(--bg-soft)]'
                  }`}
                >
                  <span className="block text-base">{l}</span>
                  <span className="block">{LEVEL_LABELS[l]}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <label htmlFor={noteId} className="text-sm font-semibold text-[var(--navy)]">
            Note for the family
          </label>
          <textarea
            id={noteId}
            value={note}
            maxLength={MAX_NOTE_LENGTH}
            rows={4}
            onChange={(e) => setNote(e.target.value)}
            className={`${field} mt-1`}
            aria-describedby={`${noteId}-count`}
          />
          <p id={`${noteId}-count`} className="mt-1 text-right text-xs text-[var(--slate)]">
            {note.length} of {MAX_NOTE_LENGTH} characters. Parents can read this note.
          </p>
        </div>

        <EvidencePicker classId={classId} studentId={student.id} items={evidence} onChange={setEvidence} />

        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button type="submit" disabled={saving} className={btnPrimary}>
            {saving ? 'Saving...' : mode === 'edit' ? 'Save correction' : 'Save attempt'}
          </button>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
        </div>
      </form>

      <section aria-label="Attempt history" className="mt-8">
        <h3 className="text-sm font-semibold text-[var(--navy)]">Attempt history</h3>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--slate)]">No attempts yet. Your first score will appear here.</p>
        ) : (
          <ol className="mt-2 space-y-2">
            {history.map((s) => (
              <li key={s.id} className="rounded-[12px] border border-[var(--line)] p-3 text-sm">
                <p className="font-semibold text-[var(--navy)]">
                  Attempt {s.attempt}: {s.level} {LEVEL_LABELS[s.level]}
                </p>
                <p className="text-xs text-[var(--slate)]">{formatDate(s.assessed_on)}</p>
                {s.note && <p className="mt-1 whitespace-pre-wrap text-slate-700">{s.note}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </Panel>
  )
}

function AddSkillForm({
  classId,
  onClose,
  onCreated,
}: {
  classId: string
  onClose: () => void
  onCreated: (skill: GradebookSkill) => void
}) {
  const [name, setName] = useState('')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const id = useId()

  async function submit() {
    if (saving) return
    if (!name.trim()) {
      setError('Give the skill a name.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const { skill } = await request<{ skill: GradebookSkill }>('/api/gradebook/skills', {
        method: 'POST',
        body: JSON.stringify({ classId, name, subject, description }),
      })
      onCreated(skill)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The skill could not be added. Try again.')
      setSaving(false)
    }
  }

  return (
    <Panel title="Add a skill" description="Skills are what you score each student on. This one is added to the selected class." onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor={`${id}-name`} className="text-sm font-semibold text-[var(--navy)]">
            Skill name
          </label>
          <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} maxLength={160} required className={`${field} mt-1`} />
        </div>
        <div>
          <label htmlFor={`${id}-subject`} className="text-sm font-semibold text-[var(--navy)]">
            Subject
          </label>
          <input id={`${id}-subject`} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={80} className={`${field} mt-1`} />
        </div>
        <div>
          <label htmlFor={`${id}-description`} className="text-sm font-semibold text-[var(--navy)]">
            Description
          </label>
          <textarea id={`${id}-description`} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={3} className={`${field} mt-1`} />
        </div>
        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button type="submit" disabled={saving} className={btnPrimary}>
            {saving ? 'Adding...' : 'Add skill'}
          </button>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
        </div>
      </form>
    </Panel>
  )
}

function EmptySkills({ message }: { message: ReturnType<typeof gradebookEmptyState> }) {
  return (
    <div className="rounded-[12px] border border-[var(--line)] bg-white p-6">
      <h2 className="text-base font-bold text-[var(--navy)]">{message.title}</h2>
      <p className="mt-1 text-sm text-[var(--slate)]">{message.body}</p>
      {message.action && (
        <a
          href={message.action.href}
          className="mt-3 inline-block text-sm font-semibold text-[var(--navy)] underline underline-offset-2 hover:text-[var(--emerald)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]"
        >
          {message.action.label}
        </a>
      )}
    </div>
  )
}

export function ManageSkillsPanel({
  skills,
  onClose,
  onArchive,
  onAddSkill,
}: {
  skills: GradebookSkill[]
  onClose: () => void
  onArchive: (skill: GradebookSkill) => Promise<void> | void
  onAddSkill?: () => void
}) {
  const [selectedSubject, setSelectedSubject] = useState<string>('All Subjects')
  const [search, setSearch] = useState('')

  const subjects = useMemo(() => {
    const list = [...new Set(skills.map((s) => s.subject?.trim() || 'General').filter(Boolean))]
    return list.sort()
  }, [skills])

  const filtered = useMemo(() => {
    return skills.filter((s) => {
      const matchSubject =
        selectedSubject === 'All' ||
        selectedSubject === 'All Subjects' ||
        (s.subject?.trim() || 'General') === selectedSubject
      const matchSearch =
        !search.trim() ||
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        (s.description && s.description.toLowerCase().includes(search.toLowerCase()))
      return matchSubject && matchSearch
    })
  }, [skills, selectedSubject, search])

  return (
    <Panel
      title="Manage skills"
      description="View, filter, and manage skills configured for this class."
      onClose={onClose}
    >
      <div className="space-y-4">
        {subjects.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[var(--slate)]">Filter by subject</p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter skills by subject">
              {(['All Subjects', ...subjects] as string[]).map((subj) => {
                const active = selectedSubject === subj || (selectedSubject === 'All' && subj === 'All Subjects')
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSelectedSubject(subj)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] ${
                      active
                        ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                        : 'border-[var(--line)] bg-white text-[var(--slate)] hover:bg-[var(--bg-soft)]'
                    }`}
                  >
                    {subj}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {skills.length > 5 && (
          <div>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search skills…"
              aria-label="Search skills"
              className={field}
            />
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-[var(--slate)]">
          <span>
            Showing {filtered.length} of {skills.length} {skills.length === 1 ? 'skill' : 'skills'}
          </span>
          {onAddSkill && (
            <button
              type="button"
              onClick={onAddSkill}
              className="inline-flex items-center gap-1 font-semibold text-[var(--navy)] hover:text-[var(--emerald)] focus-visible:outline-none"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add skill
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--line)] p-6 text-center text-sm text-[var(--slate)]">
            No skills found matching your filter.
          </div>
        ) : (
          <ul className="space-y-2.5" aria-label="Skills list">
            {filtered.map((skill) => {
              const subject = skill.subject?.trim() || 'General'
              const isGoal = skill.source === 'goal'
              return (
                <li
                  key={skill.id}
                  className="rounded-lg border border-[var(--line)] bg-white p-3.5 transition-shadow hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-[var(--navy)]">{skill.name}</h3>
                      {skill.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600">{skill.description}</p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {subject}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${
                            isGoal
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isGoal ? 'Weekly Theme / Goal' : 'Custom'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onArchive(skill)}
                      aria-label={`Archive skill ${skill.name}`}
                      title="Archive skill"
                      className="rounded-md p-1.5 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]"
                    >
                      <Archive className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Panel>
  )
}

export default function GradebookClient({
  classes,
  initialClassId,
  role,
  initialTab = 'grid',
  schoolName = '',
  hasMontessori = false,
}: {
  classes: ClassOption[]
  initialClassId: string
  role: 'operator' | 'teacher_guide'
  initialTab?: 'grid' | 'revisit' | 'reports'
  schoolName?: string
  hasMontessori?: boolean
}) {
  const [classId, setClassId] = useState(initialClassId)
  const [subjectFilter, setSubjectFilter] = useState<string>('All Subjects')
  const [data, setData] = useState<ClassData | null>(null)
  const [loading, setLoading] = useState(Boolean(initialClassId))
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [syncResult, setSyncResult] = useState<(SyncCounts & { message: SyncMessage }) | null>(null)
  const [syncMenuOpen, setSyncMenuOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [now] = useState(() => Date.now())
  const [open, setOpen] = useState<{ studentId: string; skillId: string; preset: MasteryLevel | null } | null>(null)
  const [adding, setAdding] = useState(false)
  const [managingSkills, setManagingSkills] = useState(false)
  const [pos, setPos] = useState({ r: 0, c: 0 })
  const [tab, setTab] = useState<'grid' | 'revisit' | 'reports'>(initialTab)
  const [reportStudentId, setReportStudentId] = useState('')
  // One pair of thresholds drives both the grid "Revisit" tag and the "To revisit" queue.
  const [afterDays, setAfterDays] = useState(DEFAULT_REVISIT_AFTER_DAYS)
  const [belowLevel, setBelowLevel] = useState(DEFAULT_REVISIT_BELOW_LEVEL)
  const queueRefs = useRef(new Map<string, HTMLButtonElement>())
  const tabRefs = useRef(new Map<string, HTMLButtonElement>())
  const cellRefs = useRef(new Map<string, HTMLButtonElement>())
  const syncMenuRef = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<string | null>(null)
  const loadSeq = useRef(0)
  const classSelectId = useId()

  const load = useCallback(async (id: string) => {
    const seq = ++loadSeq.current
    try {
      const next = await request<ClassData>(`/api/gradebook?classId=${encodeURIComponent(id)}`)
      if (seq === loadSeq.current) setData(next)
    } catch (e) {
      if (seq === loadSeq.current) {
        setData(null)
        setError(e instanceof Error ? e.message : 'The gradebook could not be loaded. Try again.')
      }
    } finally {
      if (seq === loadSeq.current) setLoading(false)
    }
  }, [])

  // The first class loads on mount; later loads start from the handlers that change class.
  useEffect(() => {
    if (!initialClassId) return
    let cancelled = false
    request<ClassData>(`/api/gradebook?classId=${encodeURIComponent(initialClassId)}`)
      .then((next) => {
        if (cancelled || loadSeq.current) return
        setData(next)
        setLoading(false)
      })
      .catch((e: unknown) => {
        if (cancelled || loadSeq.current) return
        setError(e instanceof Error ? e.message : 'The gradebook could not be loaded. Try again.')
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [initialClassId])

  useEffect(() => {
    if (!syncMenuOpen) return
    function handleClick(e: MouseEvent) {
      if (syncMenuRef.current && !syncMenuRef.current.contains(e.target as Node)) setSyncMenuOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [syncMenuOpen])

  const grid = useMemo(
    () => (data ? buildGradebookGrid({ students: data.students, skills: data.skills, scores: data.scores, now, afterDays, belowLevel }) : null),
    [data, now, afterDays, belowLevel],
  )
  const queue = useMemo(() => (grid ? buildRevisitQueue(grid, { now, afterDays, belowLevel }) : []), [grid, now, afterDays, belowLevel])

  const subjectOptions = useMemo(() => {
    const subjects = [...new Set((data?.skills ?? []).map((s) => s.subject?.trim() || 'General').filter(Boolean))]
    return subjects.sort()
  }, [data])

  const filteredSkills = useMemo(
    () => {
      const skills = grid?.skills ?? []
      if (subjectFilter === 'All' || subjectFilter === 'All Subjects') return skills
      return skills.filter((s) => (s.subject?.trim() || 'General') === subjectFilter)
    },
    [grid, subjectFilter],
  )

  // After the panel closes, return focus to the cell that opened it.
  useEffect(() => {
    if (!open && returnFocus.current) {
      const key = returnFocus.current
      if (key.startsWith('q:')) queueRefs.current.get(key.slice(2))?.focus()
      else cellRefs.current.get(key)?.focus()
      returnFocus.current = null
    }
  }, [open])

  function openCell(r: number, c: number, preset: MasteryLevel | null, focusKey?: string) {
    if (!grid) return
    const student = grid.rows[r]?.student
    const skill = grid.skills[c]
    if (!student || !skill) return
    returnFocus.current = focusKey ?? `${r}:${c}`
    const filteredIndex = filteredSkills.findIndex((s) => s.id === skill.id)
    if (filteredIndex >= 0) setPos({ r, c: filteredIndex })
    setOpen({ studentId: student.id, skillId: skill.id, preset })
  }

  /** From the revisit queue: open the same drawer, in new-attempt mode, for a student and skill. */
  function addAttemptFor(studentId: string, skillId: string) {
    if (!grid) return
    const r = grid.rows.findIndex((row) => row.student.id === studentId)
    const c = grid.skills.findIndex((s) => s.id === skillId)
    if (r < 0 || c < 0) return
    openCell(r, c, null, `q:${studentId}:${skillId}`)
  }

  function onTabKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const order: ('grid' | 'revisit' | 'reports')[] = ['grid', 'revisit', 'reports']
    const i = order.indexOf(tab)
    let next = i
    if (e.key === 'ArrowRight') next = (i + 1) % order.length
    else if (e.key === 'ArrowLeft') next = (i + order.length - 1) % order.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = order.length - 1
    else return
    e.preventDefault()
    setTab(order[next])
    tabRefs.current.get(order[next])?.focus()
  }

  function onCellKeyDown(e: KeyboardEvent<HTMLButtonElement>, r: number, c: number) {
    if (!grid) return
    const rows = grid.rows.length
    const cols = filteredSkills.length
    let nr = r
    let nc = c
    switch (e.key) {
      case 'ArrowRight': nc = Math.min(cols - 1, c + 1); break
      case 'ArrowLeft': nc = Math.max(0, c - 1); break
      case 'ArrowDown': nr = Math.min(rows - 1, r + 1); break
      case 'ArrowUp': nr = Math.max(0, r - 1); break
      case 'Home': nc = 0; break
      case 'End': nc = cols - 1; break
      default:
        if (/^[0-4]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault()
          const targetSkill = filteredSkills[c]
          const gridIndex = targetSkill ? grid.skills.findIndex((s) => s.id === targetSkill.id) : c
          openCell(r, gridIndex, Number(e.key) as MasteryLevel)
        }
        return
    }
    e.preventDefault()
    setPos({ r: nr, c: nc })
    cellRefs.current.get(`${nr}:${nc}`)?.focus()
  }

  function onSaved(score: GradebookScore) {
    setData((d) => {
      if (!d) return d
      const exists = d.scores.some((s) => s.id === score.id)
      return { ...d, scores: exists ? d.scores.map((s) => (s.id === score.id ? score : s)) : [...d.scores, score] }
    })
    setOpen(null)
    setStatus(`Saved attempt ${score.attempt}: level ${score.level}, ${LEVEL_LABELS[score.level]}.`)
  }

  async function syncSkills(source: SyncSource = 'goals') {
    setBusy(true)
    setSyncMenuOpen(false)
    setError('')
    setStatus('')
    setSyncResult(null)
    try {
      const counts = await request<SyncCounts>('/api/gradebook/skills/sync', {
        method: 'POST',
        body: JSON.stringify({ classId, source }),
      })
      setSyncResult({ ...counts, message: syncResultMessage(counts) })
      await load(classId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Skills could not be synced. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function archive(skill: GradebookSkill) {
    if (!window.confirm(`Archive "${skill.name}"? Past scores are kept, but the skill leaves the grid.`)) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await request('/api/gradebook/skills', { method: 'PATCH', body: JSON.stringify({ skillId: skill.id }) })
      setData((d) => (d ? { ...d, skills: d.skills.filter((s) => s.id !== skill.id) } : d))
      setStatus(`Archived "${skill.name}".`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The skill could not be archived. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const openStudent = open && grid ? grid.rows.find((row) => row.student.id === open.studentId) : null
  const openSkill = open && grid ? grid.skills.find((s) => s.id === open.skillId) : null
  const openCellData = openStudent && openSkill ? openStudent.cells.find((cell) => cell.skillId === openSkill.id) : null

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-bold text-[var(--navy)]">Gradebook</h1>
      </header>

      {classes.length === 0 ? (
        <div className="rounded-[12px] border border-[var(--line)] bg-white p-6">
          <h2 className="text-base font-bold text-[var(--navy)]">No classes yet</h2>
          <p className="mt-1 text-sm text-[var(--slate)]">
            {role === 'operator'
              ? 'Create a class and add students to start scoring skills.'
              : 'You are not assigned to a class yet. Ask your school to add you as a guide.'}
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3 rounded-[12px] border border-[var(--line)] bg-white p-4">
            <div className="min-w-[14rem] flex-1">
              <label htmlFor={classSelectId} className="text-sm font-semibold text-[var(--navy)]">
                Class
              </label>
              <select
                id={classSelectId}
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value)
                  setSubjectFilter('All Subjects')
                  setPos({ r: 0, c: 0 })
                  setStatus('')
                  setSyncResult(null)
                  setError('')
                  setLoading(true)
                  void load(e.target.value)
                }}
                className={`${field} mt-1`}
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.studentCount} {c.studentCount === 1 ? 'student' : 'students'})
                  </option>
                ))}
              </select>
            </div>
            <div ref={syncMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setSyncMenuOpen((o) => !o)}
                disabled={busy || loading}
                className={btnSecondary}
                aria-haspopup="menu"
                aria-expanded={syncMenuOpen}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Sync skills
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              </button>
              {syncMenuOpen && (
                <div
                  role="menu"
                  className="absolute left-0 top-full z-20 mt-1 min-w-[14rem] rounded-lg border border-[var(--line)] bg-white py-1 shadow-md"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => syncSkills('curriculum_topics')}
                    className="flex w-full items-start gap-3 px-4 py-2 text-left text-sm hover:bg-[var(--bg-soft)]"
                  >
                    <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--navy)]" />
                    <span>
                      <span className="block font-semibold text-[var(--navy)]">From Curriculum Topics</span>
                      <span className="block text-xs text-[var(--slate)]">Track progress by curriculum topics</span>
                    </span>
                  </button>
                  {hasMontessori && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => syncSkills('montessori_albums')}
                      className="flex w-full items-start gap-3 px-4 py-2 text-left text-sm hover:bg-[var(--bg-soft)]"
                    >
                      <Leaf className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        <span className="block font-semibold text-[var(--navy)]">From Montessori Albums</span>
                        <span className="block text-xs text-[var(--slate)]">Track progress by AMI album works &amp; areas</span>
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => syncSkills('weekly_themes')}
                    className="flex w-full items-start gap-3 px-4 py-2 text-left text-sm hover:bg-[var(--bg-soft)]"
                  >
                    <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--navy)]" />
                    <span>
                      <span className="block font-semibold text-[var(--navy)]">From Weekly Themes</span>
                      <span className="block text-xs text-[var(--slate)]">Track progress by weekly themes</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => syncSkills('goals')}
                    className="flex w-full items-start gap-3 px-4 py-2 text-left text-sm hover:bg-[var(--bg-soft)]"
                  >
                    <Target className="mt-0.5 h-4 w-4 shrink-0 text-[var(--navy)]" />
                    <span>
                      <span className="block font-semibold text-[var(--navy)]">From Class Goals</span>
                      <span className="block text-xs text-[var(--slate)]">Track progress by activity goals</span>
                    </span>
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setManagingSkills(true)}
              disabled={busy || loading || !data}
              className={btnSecondary}
            >
              Manage skills
            </button>
            <button type="button" onClick={() => setAdding(true)} disabled={busy || loading} className={btnPrimary}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add skill
            </button>
          </div>

          {data && subjectOptions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by subject">
              <span className="text-xs font-semibold text-[var(--slate)]">Filter by subject:</span>
              {(['All Subjects', ...subjectOptions] as string[]).map((s) => {
                const active = subjectFilter === s || (subjectFilter === 'All' && s === 'All Subjects')
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSubjectFilter(s)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] ${
                      active
                        ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                        : 'border-[var(--line)] bg-white text-[var(--slate)] hover:bg-[var(--bg-soft)]'
                    }`}
                  >
                    {s}
                  </button>
                )
              })}
            </div>
          )}

          <div role="status" aria-live="polite" className="min-h-[1.25rem] space-y-1 text-sm text-emerald-800">
            {status && <p>{status}</p>}
            {syncResult && <p className={syncResult.message.tone === 'info' ? 'text-slate-700' : undefined}>{syncResult.message.text}</p>}
          </div>
          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          {loading && !data ? (
            <div role="status" className="h-48 animate-pulse rounded-[12px] border border-[var(--line)] bg-white" aria-label="Loading scores" />
          ) : grid && grid.skills.length === 0 ? (
            <div className="space-y-4">
              {hasMontessori && (
                <div className="rounded-[12px] border border-emerald-200 bg-emerald-50/50 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-emerald-950">Montessori Progress &amp; Album Skills</h2>
                    <p className="mt-1 text-sm text-emerald-800">
                      Student progress and presentation stages can be tracked directly here by syncing works from Individualized Montessori Albums.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => syncSkills('montessori_albums')}
                    disabled={busy || loading}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 shadow-sm transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Sync from Montessori Albums
                  </button>
                </div>
              )}
              <EmptySkills message={gradebookEmptyState({ hasPlans: data?.hasPlans, goalCount: data?.goalCount, skillCount: 0 })} />
            </div>
          ) : grid && grid.rows.length === 0 ? (
            <div className="rounded-[12px] border border-[var(--line)] bg-white p-6">
              <h2 className="text-base font-bold text-[var(--navy)]">No students in this class</h2>
              <p className="mt-1 text-sm text-[var(--slate)]">Add students to this class and they will appear here.</p>
            </div>
          ) : grid ? (
            <div className="rounded-[12px] border border-[var(--line)] bg-white">
              <div role="tablist" aria-label="Gradebook views" className="flex gap-1 border-b border-[var(--line)] px-3 pt-2">
                {([
                  ['grid', 'Grid'],
                  ['revisit', 'To revisit'],
                  ['reports', 'Report Cards'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    id={`gradebook-tab-${id}`}
                    aria-selected={tab === id}
                    aria-controls={`gradebook-panel-${id}`}
                    tabIndex={tab === id ? 0 : -1}
                    ref={(el) => {
                      if (el) tabRefs.current.set(id, el)
                      else tabRefs.current.delete(id)
                    }}
                    onClick={() => setTab(id)}
                    onKeyDown={onTabKeyDown}
                    className={`inline-flex items-center gap-2 rounded-t-lg border-b-2 px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] ${
                      tab === id ? 'border-[var(--emerald)] text-[var(--navy)]' : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
                    }`}
                  >
                    {label}
                    {id === 'revisit' && (
                      <span className="rounded-full border border-slate-300 bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-bold text-slate-700">
                        {queue.length}
                        <span className="sr-only"> to revisit</span>
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <div role="tabpanel" id="gradebook-panel-grid" aria-labelledby="gradebook-tab-grid" hidden={tab !== 'grid'}>
                {tab === 'grid' && (
                  filteredSkills.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[var(--slate)]">
                      <p>No skills match the subject &ldquo;{subjectFilter}&rdquo;.</p>
                      <button
                        type="button"
                        onClick={() => setSubjectFilter('All Subjects')}
                        className="mt-2 inline-block font-semibold text-[var(--navy)] underline underline-offset-2 hover:text-[var(--emerald)]"
                      >
                        Show all subjects
                      </button>
                    </div>
                  ) : (
            <div className="overflow-x-auto">
              <table role="grid" aria-label={`Skill levels for ${data?.class.name ?? 'the class'}`} className="min-w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th scope="col" className="sticky left-0 z-10 min-w-[10rem] border-b border-[var(--line)] bg-[var(--bg-soft)] px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-[var(--slate)]">
                      Student
                    </th>
                    {filteredSkills.map((skill) => (
                      <th key={skill.id} scope="col" className="min-w-[9rem] border-b border-l border-[var(--line)] bg-[var(--bg-soft)] px-3 py-3 text-left align-top">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--navy)]">{skill.name}</p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                                {skill.subject?.trim() || 'General'}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                                  skill.source === 'goal'
                                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                                    : 'border-slate-200 bg-slate-100 text-slate-600'
                                }`}
                              >
                                {skill.source === 'goal' ? 'Weekly Theme / Goal' : 'Custom'}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => archive(skill)}
                            disabled={busy}
                            aria-label={`Archive skill ${skill.name}`}
                            title="Archive skill"
                            className="shrink-0 rounded-md p-1 text-[var(--slate)] hover:bg-white hover:text-[var(--navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] disabled:opacity-50"
                          >
                            <Archive className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grid.rows.map((row, r) => (
                    <tr key={row.student.id}>
                      <th scope="row" className="sticky left-0 z-10 border-b border-[var(--line)] bg-white px-3 py-2 text-left font-semibold text-[var(--navy)]">
                        {row.student.name}
                      </th>
                      {filteredSkills.map((skill, c) => {
                        const cell = row.cells.find((cell) => cell.skillId === skill.id)
                        if (!cell) return null
                        const tone = cell.level === null ? 'border-dashed border-slate-300 bg-white text-[var(--slate)]' : levelTone[cell.level]
                        const description = `${row.student.name}, ${skill.name}: ${cell.level === null ? 'not assessed' : `level ${cell.level}, ${cell.label}`}, ${cell.attempts} ${cell.attempts === 1 ? 'attempt' : 'attempts'}${cell.revisit ? ', needs a revisit' : ''}`
                        return (
                          <td key={cell.skillId} role="gridcell" className="border-b border-l border-[var(--line)] p-1.5">
                            <button
                              type="button"
                              ref={(el) => {
                                const key = `${r}:${c}`
                                if (el) cellRefs.current.set(key, el)
                                else cellRefs.current.delete(key)
                              }}
                              tabIndex={pos.r === r && pos.c === c ? 0 : -1}
                              aria-label={description}
                              onFocus={() => setPos({ r, c })}
                              onClick={() => openCell(r, grid.skills.findIndex((s) => s.id === skill.id), null)}
                              onKeyDown={(e) => onCellKeyDown(e, r, c)}
                              className={`flex min-h-[3.5rem] w-full flex-col items-start justify-center gap-0.5 rounded-lg border px-2 py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-1 ${tone}`}
                            >
                              <span className="text-sm font-semibold">{cell.level === null ? 'Not assessed' : `${cell.level} ${cell.label}`}</span>
                              <span className="text-xs">
                                {cell.attempts} {cell.attempts === 1 ? 'attempt' : 'attempts'}
                              </span>
                              {cell.revisit && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                  Revisit
                                </span>
                              )}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-[var(--line)] px-3 py-2 text-xs text-[var(--slate)]">
                Use the arrow keys to move between cells, press 0 to 4 to start a score, then Enter to save. Revisit marks a skill scored below level {belowLevel} at least {afterDays} days ago.
              </p>
            </div>
                  )
                )}
              </div>
              <div role="tabpanel" id="gradebook-panel-revisit" aria-labelledby="gradebook-tab-revisit" hidden={tab !== 'revisit'}>
                {tab === 'revisit' && (
                  <RevisitQueue
                    rows={queue}
                    afterDays={afterDays}
                    belowLevel={belowLevel}
                    onChangeAfterDays={setAfterDays}
                    onChangeBelowLevel={setBelowLevel}
                    onAddAttempt={addAttemptFor}
                    registerButton={(key, el) => {
                      if (el) queueRefs.current.set(key, el)
                      else queueRefs.current.delete(key)
                    }}
                  />
                )}
              </div>
              <div role="tabpanel" id="gradebook-panel-reports" aria-labelledby="gradebook-tab-reports" hidden={tab !== 'reports'}>
                {tab === 'reports' && (
                  <StudentReportCard
                    grid={grid}
                    className={data?.class.name ?? ''}
                    schoolName={schoolName}
                    studentId={reportStudentId}
                    onStudentChange={setReportStudentId}
                    onAssess={addAttemptFor}
                  />
                )}
              </div>
            </div>
          ) : null}
        </>
      )}

      {open && openStudent && openSkill && openCellData && (
        <ScoreForm
          key={`${open.studentId}:${open.skillId}`}
          classId={classId}
          student={openStudent.student}
          skill={openSkill}
          cell={openCellData}
          presetLevel={open.preset}
          onClose={() => setOpen(null)}
          onSaved={onSaved}
        />
      )}
      {adding && (
        <AddSkillForm
          classId={classId}
          onClose={() => setAdding(false)}
          onCreated={(skill) => {
            setAdding(false)
            setData((d) => (d ? { ...d, skills: [...d.skills, skill] } : d))
            setStatus(`Added "${skill.name}".`)
          }}
        />
      )}
      {managingSkills && data && (
        <ManageSkillsPanel
          skills={data.skills}
          onClose={() => setManagingSkills(false)}
          onArchive={archive}
          onAddSkill={() => {
            setManagingSkills(false)
            setAdding(true)
          }}
        />
      )}
    </div>
  )
}
