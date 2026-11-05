'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  APPROACHES,
  cleanClassRoster,
  currentPersonIds,
  validateClass,
  type ClassDraft,
  type SchoolClass,
  type ClassPerson,
  type ClassAssignment,
  type LearnerOverride,
  SHOW_CLASS_GROUPING,
} from '@/lib/classes'
import type { CurriculumPlan, Subject } from '@/lib/curriculum'
const blank = (): ClassDraft => ({
  name: '',
  grouping: SHOW_CLASS_GROUPING ? 'unspecified' : 'same_age',
  grade_notes: '',
  archived: false,
  student_ids: [],
  guide_ids: [],
  assignments: [],
})
const selectStyle = 'w-full rounded-lg border border-[var(--line)] bg-white p-2 text-sm'
const panel = 'rounded-[13px] border border-[var(--line)] bg-white p-5 space-y-4'
export default function ClassesClient({
  initialClasses,
  targetCount: initialTargetCount,
  compact = false,
  students,
  teachers,
  plans,
  subjects,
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
  nextSessions?: Record<string, { startsAt: string; timezone: string; title: string }>
  loadError?: string
}) {
  const [classes, setClasses] = useState(initialClasses)
  const [editor, setEditor] = useState<{
    id?: string
    version?: number
    draft: ClassDraft
  } | null>(null)
  const [dirty, setDirty] = useState(false),
    [saving, setSaving] = useState(false)
  const [error, setError] = useState(''),
    [notice, setNotice] = useState('')
  const [search, setSearch] = useState(''),
    [archived, setArchived] = useState(false)
  const [targetCount, setTargetCount] = useState(initialTargetCount),
    [targetDraft, setTargetDraft] = useState(String(initialTargetCount)),
    [targetSaving, setTargetSaving] = useState(false),
    [targetError, setTargetError] = useState('')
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
  const assignment = (index: number, patch: Partial<ClassAssignment>) => {
    if (editor)
      update({
        assignments: editor.draft.assignments.map((a, i) => (i === index ? { ...a, ...patch } : a)),
      })
  }
  const override = (index: number, studentId: string, patch: Partial<LearnerOverride>) => {
    if (!editor) return
    const a = editor.draft.assignments[index]
    const existing = a.overrides.find((o) => o.student_id === studentId) || {
      student_id: studentId,
      start_unit: null,
      pace: '',
      notes: '',
    }
    assignment(index, {
      overrides: [
        ...a.overrides.filter((o) => o.student_id !== studentId),
        { ...existing, ...patch },
      ],
    })
  }
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!editor || saving) return
    setSaving(true)
    setError('')
    try {
      if (compact && !editor.draft.student_ids.length)
        throw new Error('Choose at least one student for this class.')
      // With the choice hidden, an older class with no grouping is saved as same-age.
      const draft =
        !SHOW_CLASS_GROUPING && editor.draft.grouping === 'unspecified'
          ? { ...editor.draft, grouping: 'same_age' as const }
          : editor.draft
      const payload = validateClass(draft)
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
      setNotice('Class saved.')
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not save. Check your connection and try again.',
      )
    } finally {
      setSaving(false)
    }
  }
  const d = editor?.draft
  const composedClasses = classes.filter(
    (schoolClass) =>
      !schoolClass.archived &&
      schoolClass.grouping !== 'unspecified' &&
      currentPersonIds(schoolClass.student_ids, students, true).length > 0 &&
      currentPersonIds(schoolClass.guide_ids, teachers, true).length > 0,
  )
  return (
    <div className={compact ? 'space-y-5' : 'mx-auto max-w-6xl space-y-6 p-4 md:p-8'}>
      {!compact && (
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[var(--navy)]">
              {editor ? (editor.id ? d?.name || 'Edit class' : 'New class') : 'Classes'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Choose each class composition and learning plan.
            </p>
          </div>
          {!editor && (
            <Button disabled={!!loadError} onClick={openNew}>
              Create class
            </Button>
          )}
        </div>
      )}
      {loadError && (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">
          {loadError}{' '}
          <button className="underline" onClick={() => window.location.reload()}>
            Reload
          </button>
        </p>
      )}
      {notice && (
        <p role="status" className="text-emerald-700">
          {notice}
        </p>
      )}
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
                className="mt-2"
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
      {editor && d ? (
        <form onSubmit={save} className="space-y-5">
          <fieldset disabled={saving || !!loadError} className="space-y-5 disabled:opacity-70">
            <section className={panel}>
              <h2 className="font-semibold">Class details</h2>
              <label className="block space-y-2">
                <span>Class name</span>
                <Input
                  value={d.name}
                  maxLength={100}
                  required
                  placeholder="Explorers"
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              <div className="grid gap-4 md:grid-cols-2">
                {SHOW_CLASS_GROUPING && (
                <fieldset className="space-y-2">
                  <legend className="font-medium">Class composition</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(['same_age', 'mixed_age'] as const).map((grouping) => (
                      <label
                        key={grouping}
                        className={`cursor-pointer rounded-lg border p-3 text-sm ${d.grouping === grouping ? 'border-emerald-400 bg-[var(--emerald-tint)]' : 'border-[var(--line)]'}`}
                      >
                        <input
                          className="mr-2 accent-emerald-600"
                          type="radio"
                          name="grouping"
                          required
                          checked={d.grouping === grouping}
                          onChange={() => update({ grouping })}
                        />
                        {grouping === 'same_age' ? 'Same-age' : 'Mixed-age'}
                      </label>
                    ))}
                  </div>
                </fieldset>
                )}
                <label className="space-y-2">
                  <span>Grades (optional)</span>
                  <Input
                    value={d.grade_notes}
                    maxLength={300}
                    placeholder="Describe if helpful"
                    onChange={(e) => update({ grade_notes: e.target.value })}
                  />
                </label>
              </div>
              {!compact && (
                <>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={d.archived}
                      onChange={(e) => update({ archived: e.target.checked })}
                    />
                    Archived
                  </label>
                  <p className="text-sm text-slate-500">
                    Archive a class when it ends. Membership and curriculum history are retained.
                  </p>
                </>
              )}
            </section>
            <div className="grid gap-5 md:grid-cols-2">
              {(['student_ids', 'guide_ids'] as const).map((key) => (
                <section className={panel} key={key}>
                  <h2 className="font-semibold">
                    {key === 'student_ids' ? 'Students' : 'Teachers'}{' '}
                    <span className="text-slate-500">({d[key].length})</span>
                  </h2>
                  {key === 'guide_ids' && (
                    <p className="text-sm text-slate-500">
                      {compact
                        ? 'Assign one or more teachers.'
                        : 'Assign one or more teachers. Invited teachers can be selected.'}
                    </p>
                  )}
                  <div className="max-h-72 space-y-2 overflow-auto">
                    {(key === 'student_ids' ? students : teachers)
                      .filter((person) => !compact || person.status === 'active')
                      .map((p) => (
                        <label key={p.id} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={d[key].includes(p.id)}
                            onChange={(e) => {
                              const ids = e.target.checked
                                ? [...d[key], p.id]
                                : d[key].filter((id) => id !== p.id)
                              update({
                                [key]: ids,
                                ...(key === 'student_ids'
                                  ? {
                                      assignments: d.assignments.map((a) => ({
                                        ...a,
                                        overrides: a.overrides.filter((o) =>
                                          ids.includes(o.student_id),
                                        ),
                                      })),
                                    }
                                  : {}),
                              })
                            }}
                          />
                          {p.name}
                          {p.status !== 'active' && (
                            <span className="text-slate-500">({p.status})</span>
                          )}
                        </label>
                      ))}
                  </div>
                  {!(key === 'student_ids' ? students : teachers).filter(
                    (person) => !compact || person.status === 'active',
                  ).length && (
                    <p className="text-sm text-slate-500">
                      Add{' '}
                      {key === 'student_ids' ? 'students in Student Management' : 'teachers in Staff'}{' '}
                      first.
                    </p>
                  )}
                </section>
              ))}
            </div>
            <section className={compact ? 'hidden' : panel}>
              <h2 className="font-semibold">Subject curriculum</h2>
              <p className="text-sm text-slate-500">
                Choose one curriculum per subject. Assigned units stay linked to the saved
                curriculum version. To use updated units, remove the assignment, save, then assign
                it again.
              </p>
              {!plans.length && (
                <p className="text-sm">
                  Create a plan in{' '}
                  <Link className="underline" href="/curriculum">
                    Curriculum
                  </Link>{' '}
                  first.
                </p>
              )}
              <label className="block space-y-2">
                <span>Add curriculum</span>
                <select
                  className={selectStyle}
                  value=""
                  onChange={(e) => {
                    const plan = plans.find((p) => p.id === e.target.value)
                    if (plan)
                      update({
                        assignments: [
                          ...d.assignments,
                          {
                            plan_id: plan.id,
                            approach: 'later',
                            overrides: [],
                            snapshot:
                              classes
                                .find((c) => c.id === editor.id)
                                ?.assignments.find((a) => a.plan_id === plan.id)?.snapshot || plan,
                          },
                        ],
                      })
                  }}
                >
                  <option value="">Choose a subject curriculum…</option>
                  {plans
                    .filter(
                      (p) =>
                        !d.assignments.some(
                          (a) =>
                            (a.snapshot || plans.find((x) => x.id === a.plan_id))?.subject_id ===
                            p.subject_id,
                        ),
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {subjects.find((s) => s.id === p.subject_id)?.name} — {p.title}
                      </option>
                    ))}
                </select>
              </label>
              {d.assignments.map((a, index) => {
                const plan = a.snapshot || plans.find((p) => p.id === a.plan_id)
                return (
                  <div className="space-y-4 rounded-lg border border-slate-200 p-4" key={a.plan_id}>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">
                          {subjects.find((s) => s.id === plan?.subject_id)?.name} —{' '}
                          {plan?.title || 'Unavailable curriculum'}
                        </h3>
                        <p className="text-xs text-slate-500">Curriculum version {plan?.version}</p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          update({
                            assignments: d.assignments.filter((_, i) => i !== index),
                          })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                    <label className="block space-y-2">
                      <span>Learning approach</span>
                      <select
                        className={selectStyle}
                        value={a.approach}
                        onChange={(e) =>
                          assignment(index, {
                            approach: e.target.value as ClassAssignment['approach'],
                          })
                        }
                      >
                        {Object.entries(APPROACHES).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <details>
                      <summary className="cursor-pointer text-sm font-medium">
                        Individual starting points and adaptations ({a.overrides.length})
                      </summary>
                      <p className="my-3 text-sm text-slate-500">
                        Set a starting unit, pace or adaptation where needed. These can coexist with
                        a shared class plan.
                      </p>
                      {!d.student_ids.length && (
                        <p className="text-sm text-slate-500">Select students first.</p>
                      )}
                      {d.student_ids.map((id) => {
                        const o = a.overrides.find((o) => o.student_id === id)
                        return (
                          <div key={id} className="my-3 space-y-3 rounded-lg bg-slate-50 p-3">
                            <h4 className="text-sm font-semibold">
                              {students.find((s) => s.id === id)?.name || 'Former student'}
                            </h4>
                            <div className="grid gap-3 md:grid-cols-2">
                              <label className="space-y-1 text-sm">
                                <span>Starting unit</span>
                                <select
                                  className={selectStyle}
                                  value={o?.start_unit ?? ''}
                                  onChange={(e) =>
                                    override(index, id, {
                                      start_unit:
                                        e.target.value === '' ? null : Number(e.target.value),
                                    })
                                  }
                                >
                                  <option value="">Follow class plan / decide later</option>
                                  {plan?.units.map((u, i) => (
                                    <option key={i} value={i}>
                                      {i + 1}. {u.title}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="space-y-1 text-sm">
                                <span>Pace</span>
                                <Input
                                  value={o?.pace || ''}
                                  maxLength={300}
                                  placeholder="For example, one unit every two weeks"
                                  onChange={(e) =>
                                    override(index, id, {
                                      pace: e.target.value,
                                    })
                                  }
                                />
                              </label>
                            </div>
                            <label className="block space-y-1 text-sm">
                              <span>Adaptation notes</span>
                              <Textarea
                                value={o?.notes || ''}
                                maxLength={2000}
                                onChange={(e) => override(index, id, { notes: e.target.value })}
                              />
                            </label>
                            {o && (
                              <button
                                className="text-sm underline"
                                type="button"
                                onClick={() =>
                                  assignment(index, {
                                    overrides: a.overrides.filter((o) => o.student_id !== id),
                                  })
                                }
                              >
                                Reset to class plan
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </details>
                  </div>
                )
              })}
            </section>
          </fieldset>
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          <div className="flex gap-3">
            <Button disabled={saving || !!loadError} type="submit">
              {saving ? 'Saving…' : 'Save class'}
            </Button>
            <Button type="button" variant="outline" disabled={saving} onClick={close}>
              Back to classes
            </Button>
          </div>
        </form>
      ) : (
        <>
          {(classes.length > 6 || classes.some((c) => c.archived)) && (
            <div className="flex flex-wrap items-center gap-4">
              {classes.length > 6 && (
                <Input
                  aria-label="Search classes"
                  placeholder="Search classes"
                  className="max-w-sm"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              )}
              {classes.some((c) => c.archived) && (
                <label className="flex items-center gap-2 text-sm text-slate-500">
                  <input
                    type="checkbox"
                    checked={archived}
                    onChange={(e) => setArchived(e.target.checked)}
                  />
                  Show archived
                </label>
              )}
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {classes
              .filter(
                (c) =>
                  (archived || !c.archived) && c.name.toLowerCase().includes(search.toLowerCase()),
              )
              .map((c) => (
                <article key={c.id} className={panel}>
                  <button
                    type="button"
                    className="w-full space-y-3 text-left hover:text-[var(--emerald-dark)]"
                    onClick={() => {
                      setEditor({
                        id: c.id,
                        version: c.version,
                        draft: cleanClassRoster(structuredClone(c), students, teachers),
                      })
                      setDirty(false)
                      setError('')
                      setNotice('')
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-semibold">{c.name}</h2>
                      {c.archived && (
                        <span className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-500">
                          Archived
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-500">
                      {currentPersonIds(c.student_ids, students, true).length}{' '}
                      {currentPersonIds(c.student_ids, students, true).length === 1
                        ? 'student'
                        : 'students'}{' '}
                      {SHOW_CLASS_GROUPING &&
                        ` · ${
                          c.grouping === 'mixed_age'
                            ? 'Mixed-age'
                            : c.grouping === 'same_age'
                              ? 'Same-age'
                              : 'Age grouping not specified'
                        }`}
                      {c.grade_notes && ` · ${c.grade_notes}`}
                    </p>
                    <p className="text-sm text-slate-500">
                      {currentPersonIds(c.guide_ids, teachers, true).length
                        ? `Teachers: ${currentPersonIds(c.guide_ids, teachers, true)
                            .map((id) => teachers.find((g) => g.id === id)?.name)
                            .join(', ')}`
                        : 'No teacher assigned'}
                    </p>
                    {c.assignments.length > 0 && (
                      <p className="flex flex-wrap gap-1.5">
                        {c.assignments.map((a) => {
                          const plan = plans.find((p) => p.id === a.plan_id)
                          const label =
                            subjects.find((subject) => subject.id === plan?.subject_id)?.name ||
                            plan?.title ||
                            'Subject'
                          return (
                            <span
                              key={a.plan_id}
                              className="rounded-md bg-[var(--bg-soft)] px-2 py-0.5 text-xs text-[var(--slate)]"
                            >
                              {label}
                            </span>
                          )
                        })}
                      </p>
                    )}
                    {(currentPersonIds(c.student_ids, students).length !== c.student_ids.length ||
                      currentPersonIds(c.guide_ids, teachers).length !== c.guide_ids.length) && (
                      <p className="text-sm font-medium text-amber-700">
                        Roster contains a removed student or teacher. Open and save this class to
                        repair it.
                      </p>
                    )}
                    {nextSessions[c.id] && !c.archived && (
                      <p className="text-sm text-[var(--navy)]">
                        Next:{' '}
                        {new Intl.DateTimeFormat('en-CA', {
                          timeZone: nextSessions[c.id].timezone,
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        }).format(new Date(nextSessions[c.id].startsAt))}{' '}
                        · {nextSessions[c.id].title}
                      </p>
                    )}
                  </button>
                  <div>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/sessions?class=${c.id}`}>View schedule</Link>
                    </Button>
                  </div>
                </article>
              ))}
          </div>
          {!classes.filter(
            (c) => (archived || !c.archived) && c.name.toLowerCase().includes(search.toLowerCase()),
          ).length &&
            !loadError && (
              <p className="py-8 text-center text-slate-500">
                {classes.length
                  ? 'No matching classes.'
                  : compact
                    ? 'Create your first class and choose its composition.'
                    : 'Create your first class to choose its students, teachers and curriculum.'}
              </p>
            )}
        </>
      )}
    </div>
  )
}
