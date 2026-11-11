'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Users,
  GraduationCap,
  Plus,
  Search,
  BookOpen,
  Calendar,
  Layers,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react'
import {
  cleanClassRoster,
  currentPersonIds,
  validateClass,
  type ClassDraft,
  type SchoolClass,
  type ClassPerson,
  type ClassUnitActivity,
} from '@/lib/classes'
import type { CurriculumPlan, Subject } from '@/lib/curriculum'
import ClassWorkspace from './ClassWorkspace'

const blank = (): ClassDraft => ({
  name: '',
  grouping: 'same_age',
  grade_notes: '',
  archived: false,
  student_ids: [],
  guide_ids: [],
  assignments: [],
})

const panel = 'rounded-[13px] border border-[var(--line)] bg-white p-5 space-y-4'

export default function ClassesClient({
  initialClasses,
  targetCount: initialTargetCount,
  compact = false,
  students,
  teachers,
  plans,
  subjects,
  activities = [],
  nextSessions = {},
  loadError,
}: {
  initialClasses: SchoolClass[]
  targetCount: number
  compact?: boolean
  students: ClassPerson[]
  teachers: ClassPerson[]
  plans: CurriculumPlan[]
  subjects: Subject[]
  activities?: ClassUnitActivity[]
  nextSessions?: Record<string, { startsAt: string; timezone: string; title: string }>
  loadError?: string
}) {
  const [classes, setClasses] = useState(initialClasses)
  const [editor, setEditor] = useState<{
    id?: string
    version?: number
    draft: ClassDraft
  } | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [archived, setArchived] = useState(false)

  // Onboarding target count state (used in compact mode)
  const [targetCount, setTargetCount] = useState(initialTargetCount)
  const [targetDraft, setTargetDraft] = useState(String(initialTargetCount))
  const [targetSaving, setTargetSaving] = useState(false)
  const [targetError, setTargetError] = useState('')

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    const guard = (e: MouseEvent) => {
      if (
        (e.target as Element).closest('a[href]') &&
        !window.confirm('Discard unsaved class changes?')
      ) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', guard, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', guard, true)
    }
  }, [dirty])

  const update = (patch: Partial<ClassDraft>) => {
    setEditor((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : null))
    setDirty(true)
    setNotice('')
  }

  const close = () => {
    if (saving || (dirty && !window.confirm('Discard unsaved class changes?'))) return
    setEditor(null)
    setDirty(false)
    setError('')
  }

  const openNew = () => {
    setEditor({ draft: blank() })
    setError('')
    setNotice('')
    setDirty(false)
  }

  const openEdit = (c: SchoolClass) => {
    setEditor({
      id: c.id,
      version: c.version,
      draft: cleanClassRoster(structuredClone(c), students, teachers),
    })
    setDirty(false)
    setError('')
    setNotice('')
  }

  async function saveTarget() {
    const count = Number(targetDraft)
    if (!Number.isSafeInteger(count) || count < 1 || count > 50) {
      setTargetError('Choose between 1 and 50 classes.')
      return
    }
    setTargetSaving(true)
    setTargetError('')
    try {
      const response = await fetch('/api/onboarding/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not save the class count.')
      setTargetCount(data.count)
      setTargetDraft(String(data.count))
    } catch (failure) {
      setTargetError(failure instanceof Error ? failure.message : 'Could not save the class count.')
    } finally {
      setTargetSaving(false)
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!editor || saving) return
    setSaving(true)
    setError('')
    try {
      if (compact && !editor.draft.student_ids.length)
        throw new Error('Choose at least one student for this class.')
      if (!editor.draft.name.trim())
        throw new Error('Enter a class name.')
      if (!editor.draft.archived && !editor.draft.guide_ids.length)
        throw new Error('Assign at least one teacher to an active class.')

      const payload = validateClass(editor.draft)
      const response = await fetch('/api/classes', {
        method: editor.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          id: editor.id,
          version: editor.version,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not save the class.')
      const saved = data.schoolClass as SchoolClass
      setClasses((c) =>
        [...c.filter((x) => x.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)),
      )
      setEditor(compact ? null : { id: saved.id, version: saved.version, draft: saved })
      setDirty(false)
      setNotice('Class saved successfully.')
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not save. Check your connection and try again.',
      )
    } finally {
      setSaving(false)
    }
  }

  // Filtered classes for list view
  const filteredClasses = classes
    .filter((c) => {
      const matchesArchive = archived || !c.archived
      if (!matchesArchive) return false
      const term = search.toLowerCase()
      if (!term) return true
      const matchesName = c.name.toLowerCase().includes(term)
      const matchesCohort = c.grade_notes.toLowerCase().includes(term)
      const matchesTeacher = c.guide_ids.some((gId) =>
        teachers.find((t) => t.id === gId)?.name.toLowerCase().includes(term)
      )
      const matchesSubject = c.assignments.some((a) => {
        const plan = plans.find((p) => p.id === a.plan_id)
        const sub = subjects.find((s) => s.id === plan?.subject_id)
        return (
          plan?.title.toLowerCase().includes(term) ||
          sub?.name.toLowerCase().includes(term)
        )
      })
      return matchesName || matchesCohort || matchesTeacher || matchesSubject
    })

  const composedClasses = classes.filter(
    (schoolClass) =>
      !schoolClass.archived &&
      schoolClass.grouping !== 'unspecified' &&
      currentPersonIds(schoolClass.student_ids, students, true).length > 0 &&
      currentPersonIds(schoolClass.guide_ids, teachers, true).length > 0,
  )

  // If in Editor / Workspace mode (Full Dashboard)
  if (editor && !compact) {
    return (
      <ClassWorkspace
        editor={editor}
        saving={saving}
        dirty={dirty}
        error={error}
        notice={notice}
        students={students}
        teachers={teachers}
        plans={plans}
        subjects={subjects}
        activities={activities}
        onUpdate={update}
        onSave={save}
        onClose={close}
      />
    )
  }

  return (
    <div className={compact ? 'space-y-5' : 'mx-auto max-w-6xl space-y-6 p-4 md:p-8'}>
      {/* Dashboard Top Header */}
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <h1 className="text-2xl font-bold text-[var(--navy)]">Classes & Cohorts</h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage your course cohorts, assigned teachers, student rosters, and curriculum modules.
            </p>
          </div>
          <Button
            disabled={!!loadError}
            onClick={openNew}
            className="flex items-center gap-2 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
          >
            <Plus className="h-4 w-4" />
            Create class
          </Button>
        </div>
      )}

      {/* Global Load Error */}
      {loadError && (
        <div role="alert" className="flex items-center gap-3 rounded-lg bg-red-50 p-4 text-sm text-red-700 border border-red-200">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <div>
            <span>{loadError}</span>{' '}
            <button className="underline font-semibold" onClick={() => window.location.reload()}>
              Reload page
            </button>
          </div>
        </div>
      )}

      {/* Compact Mode Onboarding Section */}
      {compact && !editor && !loadError && (
        <section className={panel} aria-label="Class setup">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <label className="space-y-2">
              <span className="block font-semibold">How many classes?</span>
              <div className="flex gap-2">
                <Input
                  aria-label="Number of classes"
                  className="w-24"
                  type="number"
                  min={1}
                  max={50}
                  value={targetDraft}
                  onChange={(event) => setTargetDraft(event.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={targetSaving || targetDraft === String(targetCount)}
                  onClick={saveTarget}
                >
                  {targetSaving ? 'Saving…' : 'Set'}
                </Button>
              </div>
            </label>
            <div className="text-right">
              <p className="text-sm text-slate-500">
                {composedClasses.length} of {targetCount} ready
              </p>
              <Button
                className="mt-2 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
                disabled={composedClasses.length >= targetCount}
                onClick={openNew}
              >
                {composedClasses.length ? 'Create next class' : 'Create first class'}
              </Button>
            </div>
          </div>
          {targetError && (
            <p role="alert" className="text-sm text-red-700">
              {targetError}
            </p>
          )}
        </section>
      )}

      {/* Compact Editor (for onboarding flow) */}
      {compact && editor ? (
        <form onSubmit={save} className="space-y-5 rounded-[13px] border border-[var(--line)] bg-white p-5">
          <h2 className="text-lg font-bold text-[var(--navy)]">
            {editor.id ? 'Edit class' : 'New class'}
          </h2>

          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--navy)]">Class name *</span>
              <Input
                value={editor.draft.name}
                maxLength={100}
                required
                placeholder="e.g. Casa 1 or Primary A"
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--navy)]">Cohort / Grade bracket</span>
              <Input
                value={editor.draft.grade_notes}
                maxLength={300}
                placeholder="e.g. Ages 3–6 or Grades 1–3"
                onChange={(e) => update({ grade_notes: e.target.value })}
              />
            </label>

            <div className="grid gap-4 md:grid-cols-2 pt-2">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--navy)]">
                  Assign Teachers ({editor.draft.guide_ids.length})
                </span>
                <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--line)] p-2 space-y-1">
                  {teachers.map((t) => (
                    <label key={t.id} className="flex items-center gap-2 text-xs cursor-pointer p-1 rounded hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={editor.draft.guide_ids.includes(t.id)}
                        onChange={(e) => {
                          const updated = e.target.checked
                            ? [...editor.draft.guide_ids, t.id]
                            : editor.draft.guide_ids.filter((id) => id !== t.id)
                          update({ guide_ids: updated })
                        }}
                        className="accent-[var(--navy)]"
                      />
                      <span>{t.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--navy)]">
                  Enroll Students ({editor.draft.student_ids.length})
                </span>
                <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--line)] p-2 space-y-1">
                  {students.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer p-1 rounded hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={editor.draft.student_ids.includes(s.id)}
                        onChange={(e) => {
                          const updated = e.target.checked
                            ? [...editor.draft.student_ids, s.id]
                            : editor.draft.student_ids.filter((id) => id !== s.id)
                          update({ student_ids: updated })
                        }}
                        className="accent-[var(--navy)]"
                      />
                      <span>{s.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {error && <p role="alert" className="text-xs text-red-700">{error}</p>}

          <div className="flex gap-3 pt-3">
            <Button type="submit" disabled={saving} className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]">
              {saving ? 'Saving…' : 'Save class'}
            </Button>
            <Button type="button" variant="outline" onClick={close} disabled={saving}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {/* Full Dashboard Classes Directory (Canvas Course Cards) */}
      {!editor && (
        <div className="space-y-5">
          {/* Search & Archived Toggle Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search classes, cohorts, teachers, subjects..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={archived}
                onChange={(e) => setArchived(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[var(--navy)]"
              />
              Show archived classes
            </label>
          </div>

          {/* Course Cards Grid */}
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredClasses.map((c) => {
              const enrolledStudentCount = currentPersonIds(c.student_ids, students, true).length
              const enrolledTeacherList = currentPersonIds(c.guide_ids, teachers, true)
                .map((id) => teachers.find((t) => t.id === id)?.name)
                .filter(Boolean)

              const assignedSubjects = c.assignments
                .map((a) => {
                  const plan = plans.find((p) => p.id === a.plan_id)
                  return (
                    subjects.find((s) => s.id === plan?.subject_id)?.name ||
                    plan?.title ||
                    'Subject'
                  )
                })
                .slice(0, 4)

              const nextSession = nextSessions[c.id]

              return (
                <article
                  key={c.id}
                  className="flex flex-col justify-between rounded-[13px] border border-[var(--line)] bg-white p-5 shadow-sm hover:shadow-md transition-all"
                >
                  <div className="space-y-3.5">
                    {/* Card Top Title & Cohort */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-bold text-[var(--navy)] hover:text-[var(--emerald-dark)] transition-colors">
                          {c.name}
                        </h2>
                        {c.grade_notes ? (
                          <span className="mt-1 inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            {c.grade_notes}
                          </span>
                        ) : (
                          <span className="mt-1 inline-block text-xs text-slate-400">
                            Cohort not specified
                          </span>
                        )}
                      </div>

                      {c.archived && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                          Archived
                        </span>
                      )}
                    </div>

                    {/* Canvas Course Quick Stats */}
                    <div className="space-y-2 border-t border-[var(--line)] pt-3 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <GraduationCap className="h-4 w-4 text-[var(--role-student)] shrink-0" />
                        <span>
                          <strong className="text-[var(--navy)]">{enrolledStudentCount}</strong> student{enrolledStudentCount === 1 ? '' : 's'} enrolled
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-[var(--role-operator)] shrink-0" />
                        <span className="truncate">
                          {enrolledTeacherList.length
                            ? enrolledTeacherList.join(', ')
                            : 'No teachers assigned'}
                        </span>
                      </div>

                      {assignedSubjects.length > 0 && (
                        <div className="flex items-start gap-2 pt-1">
                          <BookOpen className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <div className="flex flex-wrap gap-1">
                            {assignedSubjects.map((sub, sIdx) => (
                              <span
                                key={sIdx}
                                className="rounded bg-[var(--bg-soft)] px-2 py-0.5 text-[10px] font-medium text-slate-600"
                              >
                                {sub}
                              </span>
                            ))}
                            {c.assignments.length > 4 && (
                              <span className="text-[10px] text-slate-400">
                                +{c.assignments.length - 4} more
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {nextSession && !c.archived && (
                        <div className="flex items-center gap-2 pt-1 text-[var(--navy)] font-medium">
                          <Calendar className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">
                            Next: {nextSession.title} (
                            {new Intl.DateTimeFormat('en-CA', {
                              timeZone: nextSession.timezone,
                              weekday: 'short',
                              hour: 'numeric',
                              minute: '2-digit',
                            }).format(new Date(nextSession.startsAt))}
                            )
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="mt-5 flex items-center justify-between border-t border-[var(--line)] pt-3">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openEdit(c)}
                      className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
                    >
                      Manage Roster & Modules
                    </Button>

                    <Button asChild size="sm" variant="outline" className="text-xs">
                      <Link href={`/sessions?class=${c.id}`}>Schedule</Link>
                    </Button>
                  </div>
                </article>
              )
            })}
          </div>

          {/* Empty State */}
          {filteredClasses.length === 0 && !loadError && (
            <div className="rounded-[13px] border border-dashed border-slate-300 p-12 text-center">
              <Layers className="mx-auto h-10 w-10 text-slate-400" />
              <h3 className="mt-2 text-base font-semibold text-[var(--navy)]">
                {classes.length ? 'No matching classes found' : 'No classes created yet'}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {classes.length
                  ? 'Try adjusting your search terms or filter criteria.'
                  : 'Get started by creating your first class and setting up its student roster and curriculum.'}
              </p>
              {!classes.length && (
                <Button
                  onClick={openNew}
                  className="mt-4 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
                  size="sm"
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Create First Class
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
