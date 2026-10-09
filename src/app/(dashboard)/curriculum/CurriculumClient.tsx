'use client'

import { useEffect, useState } from 'react'
import CurriculumStarter from '@/components/CurriculumStarter'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  SOURCE_LABELS,
  safeResourceUrl,
  validateCurriculum,
  type CurriculumDraft,
  type CurriculumPlan,
  type CurriculumSource,
  type Subject,
} from '@/lib/curriculum'
import type { SchoolClass } from '@/lib/classes'

const blank = (subjectId: string): CurriculumDraft => ({
  subject_id: subjectId,
  title: '',
  source_type: 'school_created',
  source_name: '',
  source_url: '',
  overview: '',
  goals: [],
  units: [],
})
const fieldClass = 'mb-2 block text-sm font-semibold text-[var(--navy)]'
const selectClass =
  'h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)]'
function safeLink(value: string) {
  try {
    return safeResourceUrl(value)
  } catch {
    return ''
  }
}

export default function CurriculumClient({
  initialSubjects,
  initialPlans,
  classes: initialClasses,
  loadError,
  compact = false,
}: {
  initialSubjects: Subject[]
  initialPlans: CurriculumPlan[]
  classes: SchoolClass[]
  loadError?: string
  compact?: boolean
}) {
  const [classes, setClasses] = useState(initialClasses)
  const [subjects, setSubjects] = useState(initialSubjects)
  const [plans, setPlans] = useState(initialPlans)
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null)
  const [editor, setEditor] = useState<{
    id?: string
    version?: number
    draft: CurriculumDraft
  } | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [subjectDialog, setSubjectDialog] = useState<{
    id?: string
    name: string
  } | null>(null)
  const [subjectError, setSubjectError] = useState('')
  const [subjectSaving, setSubjectSaving] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    const guard = (event: MouseEvent) => {
      const link = (event.target as Element).closest('a[href]')
      if (link && !window.confirm('Leave this page and discard your unsaved curriculum changes?')) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', guard, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', guard, true)
    }
  }, [dirty])

  const update = (patch: Partial<CurriculumDraft>) => {
    setEditor((current) => (current ? { ...current, draft: { ...current.draft, ...patch } } : null))
    setDirty(true)
    setNotice('')
  }
  const closeEditor = () => {
    if (dirty && !window.confirm('Discard your unsaved curriculum changes?')) return
    setEditor(null)
    setDirty(false)
    setError('')
  }
  const openPlan = (plan?: CurriculumPlan) => {
    setEditor(
      plan
        ? { id: plan.id, version: plan.version, draft: structuredClone(plan) }
        : { draft: blank(selectedSubject || subjects[0]?.id || '') },
    )
    setDirty(false)
    setError('')
    setNotice('')
  }
  const saveSubject = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!subjectDialog || subjectSaving) return
    setSubjectSaving(true)
    setSubjectError('')
    try {
      const response = await fetch('/api/curriculum/subjects', {
        method: subjectDialog.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subjectDialog),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not save this subject.')
      setSubjects((current) =>
        [...current.filter((subject) => subject.id !== data.subject.id), data.subject].sort(
          (a, b) => a.name.localeCompare(b.name),
        ),
      )
      setSelectedSubject(data.subject.id)
      setSubjectDialog(null)
      setNotice('Subject saved.')
    } catch (failure) {
      setSubjectError(
        failure instanceof Error
          ? failure.message
          : 'Could not save. Check your connection and try again.',
      )
    } finally {
      setSubjectSaving(false)
    }
  }
  const savePlan = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editor || saving) return
    setSaving(true)
    setError('')
    try {
      const clean = validateCurriculum({
        ...editor.draft,
        goals: editor.draft.goals.filter((goal) => goal.trim()),
        units: editor.draft.units.map((unit) => ({
          ...unit,
          goals: unit.goals.filter((goal) => goal.trim()),
        })),
      })
      const response = await fetch('/api/curriculum/plans', {
        method: editor.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...clean,
          id: editor.id,
          version: editor.version,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not save this curriculum.')
      setPlans((current) => [data.plan, ...current.filter((plan) => plan.id !== data.plan.id)])
      setSelectedSubject(data.plan.subject_id)
      setEditor(null)
      setDirty(false)
      setNotice('Curriculum saved.')
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Could not save. Check your connection and try again.',
      )
    } finally {
      setSaving(false)
    }
  }
  const filtered = plans.filter(
    (plan) =>
      (!selectedSubject || plan.subject_id === selectedSubject) &&
      `${plan.title} ${plan.overview} ${plan.source_name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  const currentSubject = subjects.find((subject) => subject.id === selectedSubject)

  return (
    <div className={compact ? '' : 'mx-auto max-w-7xl p-6 lg:p-8'}>
      {!compact && (
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-[var(--navy)]">Curriculum</h1>
            <p className="mt-1 text-sm text-[var(--slate)]">Choose subjects and topics.</p>
          </div>
          {!editor && (
            <Button
              disabled={Boolean(loadError)}
              onClick={() => {
                setSubjectError('')
                setSubjectDialog({ name: '' })
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add manually
            </Button>
          )}
        </header>
      )}
      {loadError ? (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-6">
          <p>{loadError}</p>
          <Button variant="outline" className="mt-4" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          {notice && (
            <p
              role="status"
              className="mb-5 rounded-lg bg-[var(--emerald-tint)] px-4 py-3 text-sm text-[var(--emerald-dark)]"
            >
              {notice}
            </p>
          )}
          {!editor && (
            <CurriculumStarter
              compact={compact}
              classes={classes}
              subjects={subjects}
              plans={plans}
              onClassUpdated={(updatedClass) => {
                setClasses((current) =>
                  current.map((c) => (c.id === updatedClass.id ? updatedClass : c)),
                )
              }}
              onSaved={(nextSubjects, nextPlans, message) => {
                setSubjects(nextSubjects)
                setPlans((current) => [
                  ...nextPlans,
                  ...current.filter((plan) => !nextPlans.some((next) => next.id === plan.id)),
                ])
                setNotice(message)
                setSelectedSubject(null)
              }}
            />
          )}
          {editor ? (
            <>
              <Button variant="ghost" className="mb-4 px-0" onClick={closeEditor} disabled={saving}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to curriculum
              </Button>
              <form onSubmit={savePlan}>
                <fieldset disabled={saving} className="min-w-0 space-y-6">
                  <section className="rounded-xl border border-[var(--line)] bg-white p-6">
                    <div className="mb-6 flex items-center justify-between gap-3">
                      <h2 className="text-xl font-bold text-[var(--navy)]">
                        {editor.id ? 'Edit curriculum' : 'New curriculum'}
                      </h2>
                      <span className="text-sm text-[var(--slate)]">
                        {dirty ? 'Unsaved changes' : 'School plan'}
                      </span>
                    </div>
                    <div className="grid gap-5 md:grid-cols-2">
                      <div>
                        <label htmlFor="plan-subject" className={fieldClass}>
                          Subject
                        </label>
                        <select
                          id="plan-subject"
                          className={selectClass}
                          value={editor.draft.subject_id}
                          onChange={(event) => update({ subject_id: event.target.value })}
                          required
                        >
                          {subjects.map((subject) => (
                            <option key={subject.id} value={subject.id}>
                              {subject.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="plan-title" className={fieldClass}>
                          Curriculum name
                        </label>
                        <Input
                          id="plan-title"
                          placeholder="e.g. Exploring the natural world"
                          maxLength={160}
                          required
                          value={editor.draft.title}
                          onChange={(event) => update({ title: event.target.value })}
                        />
                      </div>
                      <div>
                        <label htmlFor="plan-source" className={fieldClass}>
                          Curriculum source
                        </label>
                        <select
                          id="plan-source"
                          className={selectClass}
                          value={editor.draft.source_type}
                          onChange={(event) =>
                            update({
                              source_type: event.target.value as CurriculumSource,
                            })
                          }
                        >
                          {Object.entries(SOURCE_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="source-name" className={fieldClass}>
                          Source name{' '}
                          <span className="font-normal text-[var(--slate)]">(optional)</span>
                        </label>
                        <Input
                          id="source-name"
                          maxLength={300}
                          placeholder="Publisher, standards, or school framework"
                          value={editor.draft.source_name}
                          onChange={(event) => update({ source_name: event.target.value })}
                        />
                      </div>
                    </div>
                    <div className="mt-5">
                      <label htmlFor="source-url" className={fieldClass}>
                        Source link{' '}
                        <span className="font-normal text-[var(--slate)]">(optional)</span>
                      </label>
                      <Input
                        id="source-url"
                        type="url"
                        maxLength={2048}
                        placeholder="https://"
                        value={editor.draft.source_url}
                        onChange={(event) => update({ source_url: event.target.value })}
                      />
                      <p className="mt-2 text-xs text-[var(--slate)]">
                        A reference to your curriculum. Adding a link does not import its content.
                      </p>
                    </div>
                    <div className="mt-5">
                      <label htmlFor="overview" className={fieldClass}>
                        Overview
                      </label>
                      <Textarea
                        id="overview"
                        rows={3}
                        maxLength={5000}
                        placeholder="What will students explore? Who is this plan intended for?"
                        value={editor.draft.overview}
                        onChange={(event) => update({ overview: event.target.value })}
                      />
                    </div>
                    <div className="mt-5">
                      <label htmlFor="goals" className={fieldClass}>
                        Learning goals
                      </label>
                      <Textarea
                        id="goals"
                        rows={4}
                        placeholder="One goal per line"
                        value={editor.draft.goals.join('\n')}
                        onChange={(event) => update({ goals: event.target.value.split('\n') })}
                      />
                    </div>
                  </section>
                  <section>
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-xl font-bold text-[var(--navy)]">Unit outline</h2>
                        <p className="mt-1 text-sm text-[var(--slate)]">
                          Arrange topics in the order you want to teach them.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        type="button"
                        disabled={editor.draft.units.length >= 60}
                        onClick={() =>
                          update({
                            units: [...editor.draft.units, { title: '', goals: [], resources: [] }],
                          })
                        }
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        Add unit
                      </Button>
                    </div>
                    {editor.draft.units.length === 0 && (
                      <div className="rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-[var(--slate)]">
                        Add your first unit, or save the overview and return to it later.
                      </div>
                    )}
                    <div className="space-y-4">
                      {editor.draft.units.map((unit, index) => {
                        const changeUnit = (patch: Partial<typeof unit>) =>
                          update({
                            units: editor.draft.units.map((item, position) =>
                              position === index ? { ...item, ...patch } : item,
                            ),
                          })
                        const moveUnit = (offset: number) => {
                          const units = [...editor.draft.units]
                          ;[units[index], units[index + offset]] = [
                            units[index + offset],
                            units[index],
                          ]
                          update({ units })
                        }
                        return (
                          <div
                            key={index}
                            className="rounded-xl border border-[var(--line)] bg-white p-5"
                          >
                            <div className="mb-4 flex items-center justify-between">
                              <h3 className="font-semibold text-[var(--navy)]">Unit {index + 1}</h3>
                              <div className="flex gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Move unit ${index + 1} up`}
                                  disabled={index === 0}
                                  onClick={() => moveUnit(-1)}
                                >
                                  <ArrowUp className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Move unit ${index + 1} down`}
                                  disabled={index === editor.draft.units.length - 1}
                                  onClick={() => moveUnit(1)}
                                >
                                  <ArrowDown className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Remove unit ${index + 1}`}
                                  onClick={() => {
                                    if (
                                      (!unit.title &&
                                        !unit.goals.some(Boolean) &&
                                        !unit.resources.length) ||
                                      window.confirm(
                                        'Remove this unit from the draft? This takes effect when you save.',
                                      )
                                    )
                                      update({
                                        units: editor.draft.units.filter(
                                          (_, position) => position !== index,
                                        ),
                                      })
                                  }}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                            <label htmlFor={`unit-${index}`} className={fieldClass}>
                              Unit title
                            </label>
                            <Input
                              id={`unit-${index}`}
                              required
                              maxLength={160}
                              placeholder="e.g. How plants grow"
                              value={unit.title}
                              onChange={(event) => changeUnit({ title: event.target.value })}
                            />
                            <label htmlFor={`unit-goals-${index}`} className={`${fieldClass} mt-4`}>
                              Unit goals
                            </label>
                            <Textarea
                              id={`unit-goals-${index}`}
                              rows={2}
                              placeholder="One goal per line"
                              value={unit.goals.join('\n')}
                              onChange={(event) =>
                                changeUnit({
                                  goals: event.target.value.split('\n'),
                                })
                              }
                            />
                            <div className="mb-3 mt-5 flex items-center justify-between">
                              <h4 className="text-sm font-semibold text-[var(--navy)]">
                                Resources
                              </h4>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={unit.resources.length >= 30}
                                onClick={() =>
                                  changeUnit({
                                    resources: [...unit.resources, { title: '', url: '' }],
                                  })
                                }
                              >
                                Add resource link
                              </Button>
                            </div>
                            <div className="space-y-3">
                              {unit.resources.map((resource, resourceIndex) => (
                                <div
                                  key={resourceIndex}
                                  className="flex flex-wrap items-end gap-3 rounded-lg bg-[var(--bg)] p-3"
                                >
                                  <div className="min-w-40 flex-1">
                                    <label
                                      htmlFor={`resource-title-${index}-${resourceIndex}`}
                                      className={fieldClass}
                                    >
                                      Resource name
                                    </label>
                                    <Input
                                      id={`resource-title-${index}-${resourceIndex}`}
                                      required
                                      maxLength={160}
                                      value={resource.title}
                                      onChange={(event) =>
                                        changeUnit({
                                          resources: unit.resources.map((item, position) =>
                                            position === resourceIndex
                                              ? {
                                                  ...item,
                                                  title: event.target.value,
                                                }
                                              : item,
                                          ),
                                        })
                                      }
                                    />
                                  </div>
                                  <div className="min-w-48 flex-1">
                                    <label
                                      htmlFor={`resource-url-${index}-${resourceIndex}`}
                                      className={fieldClass}
                                    >
                                      Link
                                    </label>
                                    <Input
                                      id={`resource-url-${index}-${resourceIndex}`}
                                      type="url"
                                      required
                                      maxLength={2048}
                                      placeholder="https://"
                                      value={resource.url}
                                      onChange={(event) =>
                                        changeUnit({
                                          resources: unit.resources.map((item, position) =>
                                            position === resourceIndex
                                              ? {
                                                  ...item,
                                                  url: event.target.value,
                                                }
                                              : item,
                                          ),
                                        })
                                      }
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Remove resource ${resourceIndex + 1} from unit ${index + 1}`}
                                    onClick={() =>
                                      changeUnit({
                                        resources: unit.resources.filter(
                                          (_, position) => position !== resourceIndex,
                                        ),
                                      })
                                    }
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                </fieldset>
                {error && (
                  <p
                    role="alert"
                    className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                  >
                    {error}
                  </p>
                )}
                <div className="sticky bottom-0 mt-6 flex items-center justify-end gap-3 border-t border-[var(--line)] bg-[var(--bg)] py-4">
                  <Button type="button" variant="outline" onClick={closeEditor} disabled={saving}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Saving…' : 'Save curriculum'}
                  </Button>
                </div>
              </form>
            </>
          ) : compact ? null : subjects.length === 0 ? (
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-[var(--line)] bg-white p-5">
              <div className="flex items-center gap-3">
                <BookOpen className="h-6 w-6 text-[var(--slate)]" />
                <p className="font-semibold text-[var(--navy)]">Or start from scratch</p>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setSubjectError('')
                  setSubjectDialog({ name: '' })
                }}
              >
                Add manually
              </Button>
            </section>
          ) : (
            <div className="grid items-start gap-7 xl:grid-cols-[220px_minmax(0,1fr)]">
              <aside
                aria-label="Curriculum subjects"
                className="rounded-xl border border-[var(--line)] bg-white p-3"
              >
                <h2 className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
                  Subjects
                </h2>
                <button
                  className={`mb-1 flex w-full justify-between rounded-lg p-3 text-left text-sm ${selectedSubject === null ? 'bg-[var(--emerald-tint)] font-semibold text-[var(--emerald-dark)]' : 'text-[var(--navy)]'}`}
                  aria-pressed={selectedSubject === null}
                  onClick={() => setSelectedSubject(null)}
                >
                  All subjects<span>{plans.length}</span>
                </button>
                {subjects.map((subject) => (
                  <button
                    key={subject.id}
                    aria-pressed={selectedSubject === subject.id}
                    onClick={() => setSelectedSubject(subject.id)}
                    className={`flex w-full items-start justify-between gap-2 rounded-lg p-3 text-left text-sm ${selectedSubject === subject.id ? 'bg-[var(--emerald-tint)] font-semibold text-[var(--emerald-dark)]' : 'text-[var(--navy)] hover:bg-[var(--bg)]'}`}
                  >
                    <span className="break-words">{subject.name}</span>
                    <span>{plans.filter((plan) => plan.subject_id === subject.id).length}</span>
                  </button>
                ))}
              </aside>
              <section className="min-w-0">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <h2 className="break-words text-xl font-bold text-[var(--navy)]">
                      {currentSubject?.name || 'All curriculum plans'}
                    </h2>
                    {currentSubject && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Rename subject"
                        onClick={() => {
                          setSubjectError('')
                          setSubjectDialog({ ...currentSubject })
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <Button onClick={() => openPlan()}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add plan
                  </Button>
                </div>
                <label htmlFor="search-plans" className="sr-only">
                  Search curriculum plans
                </label>
                <Input
                  id="search-plans"
                  className="mb-5 bg-white"
                  type="search"
                  placeholder="Search curriculum plans"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                {filtered.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--line)] bg-white p-10 text-center">
                    <h3 className="font-semibold text-[var(--navy)]">
                      {search ? 'No matching curriculum plans' : 'No curriculum plans yet'}
                    </h3>
                    <p className="mt-2 text-sm text-[var(--slate)]">
                      {search
                        ? 'Try a different search or choose another subject.'
                        : 'Bring an existing curriculum, create your own, or combine both.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filtered.map((plan) => (
                      <article
                        key={plan.id}
                        className="rounded-xl border border-[var(--line)] bg-white p-6"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--emerald-dark)]">
                              {subjects.find((subject) => subject.id === plan.subject_id)?.name}
                            </p>
                            <h3 className="mt-2 break-words text-lg font-bold text-[var(--navy)]">
                              {plan.title}
                            </h3>
                          </div>
                          <Button variant="outline" size="sm" onClick={() => openPlan(plan)}>
                            Open plan
                          </Button>
                        </div>
                        {plan.overview && (
                          <p className="mt-3 line-clamp-2 break-words text-sm leading-6 text-[var(--slate)]">
                            {plan.overview}
                          </p>
                        )}
                        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--slate)]">
                          <span>{SOURCE_LABELS[plan.source_type]}</span>
                          <span>{plan.units.length} units</span>
                          <span>{plan.goals.length} learning goals</span>
                          <span>
                            {plan.units.reduce((total, unit) => total + unit.resources.length, 0)}{' '}
                            resources
                          </span>
                        </div>
                        {plan.units.length > 0 && (
                          <details className="group mt-4 border-t border-[var(--line)] pt-3 text-sm">
                            <summary className="flex cursor-pointer select-none items-center justify-between font-medium text-[var(--navy)] hover:text-black">
                              <span>View {plan.units.length} units</span>
                              <ChevronDown className="h-4 w-4 text-[var(--slate)] transition-transform group-open:rotate-180" />
                            </summary>
                            <ol className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                              {plan.units.map((unit, index) => (
                                <li key={index} className="break-words text-sm text-[var(--slate)]">
                                  <span className="mr-3 font-semibold text-[var(--navy)]">
                                    {index + 1}.
                                  </span>
                                  {unit.title}
                                  {unit.resources.length > 0 && (
                                    <ul className="ml-6 mt-2 space-y-2">
                                      {unit.resources.map((resource, position) => (
                                        <li key={position}>
                                          {safeLink(resource.url) ? (
                                            <a
                                              className="inline-flex items-center gap-1 text-[var(--emerald-dark)] underline underline-offset-2"
                                              href={safeLink(resource.url)}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                            >
                                              {resource.title}
                                              <ExternalLink
                                                aria-hidden="true"
                                                className="h-3 w-3 shrink-0"
                                              />
                                            </a>
                                          ) : (
                                            resource.title
                                          )}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </li>
                              ))}
                            </ol>
                          </details>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
      <Dialog
        open={Boolean(subjectDialog)}
        onOpenChange={(open) => {
          if (!open && !subjectSaving) setSubjectDialog(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{subjectDialog?.id ? 'Rename subject' : 'Add subject'}</DialogTitle>
            <DialogDescription>
              Use the name your school uses. A subject can have several curriculum plans.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveSubject}>
            <label htmlFor="subject-name" className={fieldClass}>
              Subject name
            </label>
            <Input
              id="subject-name"
              autoFocus
              required
              maxLength={100}
              disabled={subjectSaving}
              placeholder="e.g. Environmental studies"
              value={subjectDialog?.name || ''}
              onChange={(event) =>
                setSubjectDialog((current) =>
                  current ? { ...current, name: event.target.value } : null,
                )
              }
            />
            {subjectError && (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {subjectError}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={subjectSaving}
                onClick={() => setSubjectDialog(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={subjectSaving}>
                {subjectSaving ? 'Saving…' : 'Save subject'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
