'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import CurriculumStarter from '@/components/CurriculumStarter'
import MontessoriClient from '@/app/(dashboard)/montessori/MontessoriClient'
import type {
  MontessoriStudentSummary,
  MontessoriChildPlan,
  MontessoriLessonRecord,
} from '@/lib/montessori'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Plus,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { FolderTabs } from '@/components/ui/FolderTabs'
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

export default function CurriculumClient({
  initialSubjects,
  initialPlans,
  classes: initialClasses,
  loadError,
  compact = false,
  schoolId,
  hasMontessori = false,
  initialMontessoriStudents = [],
  initialMontessoriPlan = null,
  initialMontessoriRecords = [],
}: {
  initialSubjects: Subject[]
  initialPlans: CurriculumPlan[]
  classes: SchoolClass[]
  loadError?: string
  compact?: boolean
  schoolId?: string
  hasMontessori?: boolean
  initialMontessoriStudents?: MontessoriStudentSummary[]
  initialMontessoriPlan?: MontessoriChildPlan | null
  initialMontessoriRecords?: MontessoriLessonRecord[]
}) {
  const confirm = useConfirm()
  const router = useRouter()
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')
  const activeTab: 'units' | 'montessori' =
    hasMontessori && tabParam === 'montessori' ? 'montessori' : 'units'

  const handleTabChange = async (nextTab: 'units' | 'montessori') => {
    if (dirty && !(await confirm({ title: 'Discard unsaved curriculum changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) {
      return
    }
    const params = new URLSearchParams(searchParams.toString())
    params.set('tab', nextTab)
    router.push(`/curriculum?${params.toString()}`)
  }
  const [classes, setClasses] = useState(initialClasses)
  const [subjects, setSubjects] = useState(initialSubjects)
  const [plans, setPlans] = useState(initialPlans)
  const [editor, setEditor] = useState<{
    id?: string
    version?: number
    draft: CurriculumDraft
  } | null>(null)
  const [openUnitIndex, setOpenUnitIndex] = useState<number | null>(null)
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

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    const guard = async (event: MouseEvent) => {
      const link = (event.target as Element).closest('a[href]') as HTMLAnchorElement | null
      if (!link) return
      event.preventDefault()
      event.stopPropagation()
      if (await confirm({ title: 'Discard unsaved curriculum changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' })) {
        window.location.href = link.href
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', guard, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', guard, true)
    }
  }, [dirty, confirm])

  const update = (patch: Partial<CurriculumDraft>) => {
    setEditor((current) => (current ? { ...current, draft: { ...current.draft, ...patch } } : null))
    setDirty(true)
    setNotice('')
  }
  const closeEditor = async () => {
    if (dirty && !(await confirm({ title: 'Discard unsaved curriculum changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
    setEditor(null)
    setDirty(false)
    setError('')
  }
  const openPlan = (plan?: CurriculumPlan) => {
    setOpenUnitIndex(null)
    setEditor(
      plan
        ? { id: plan.id, version: plan.version, draft: structuredClone(plan) }
        : { draft: blank(subjects[0]?.id || '') },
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
    const incompleteUnit = editor.draft.units.findIndex((unit) => !unit.title.trim() ||
      unit.resources.some((resource) => !resource.title.trim() || !/^https?:\/\//i.test(resource.url.trim())))
    if (incompleteUnit !== -1) setOpenUnitIndex(incompleteUnit)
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

  return (
    <div className={compact ? '' : 'mx-auto max-w-6xl p-4 md:p-8'}>
      {!compact && (
        <header className="mb-6">
          <h1 className="text-2xl font-bold text-[var(--navy)]">Curriculum</h1>
          {hasMontessori && (
            <FolderTabs
              className="mt-4"
              tabs={[
                { id: 'units', label: 'Units & Themes' },
                { id: 'montessori', label: 'Montessori Albums' },
              ]}
              activeTab={activeTab}
              onChange={handleTabChange}
              accentColor="emerald"
              ariaLabel="Curriculum views"
            />
          )}
        </header>
      )}
      {hasMontessori && activeTab === 'montessori' ? (
        <div className="mt-4">
          <MontessoriClient
            schoolId={schoolId || ''}
            role="operator"
            students={initialMontessoriStudents}
            initialSelectedStudentId={
              searchParams.get('student') ||
              initialMontessoriStudents[0]?.student_id ||
              null
            }
            initialPlan={initialMontessoriPlan}
            initialRecords={initialMontessoriRecords}
            initialArea={searchParams.get('area') || 'practical_life'}
            embedded={true}
          />
        </div>
      ) : loadError ? (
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
              montessoriStudents={
                hasMontessori && initialMontessoriStudents?.length > 0
                  ? initialMontessoriStudents.map((s) => ({
                      id: s.student_id,
                      first_name: s.first_name,
                      last_name: s.last_name,
                    }))
                  : undefined
              }
              onClassUpdated={(updatedClass) => {
                setClasses((current) =>
                  current.map((c) => (c.id === updatedClass.id ? { ...c, ...updatedClass } : c)),
                )
              }}
              onEditPlan={(plan) => {
                setOpenUnitIndex(null)
                setEditor({
                  id: plan.id,
                  version: plan.version,
                  draft: {
                    subject_id: plan.subject_id,
                    title: plan.title,
                    source_type: plan.source_type,
                    source_name: plan.source_name,
                    source_url: plan.source_url,
                    overview: plan.overview,
                    goals: [...plan.goals],
                    units: plan.units.map((u) => ({
                      title: u.title,
                      goals: [...u.goals],
                      resources: u.resources.map((r) => ({ ...r })),
                    })),
                  },
                })
              }}
              onSaved={(nextSubjects, nextPlans, message) => {
                setSubjects(nextSubjects)
                setPlans((current) => [
                  ...nextPlans,
                  ...current.filter((plan) => !nextPlans.some((next) => next.id === plan.id)),
                ])
                setNotice(message)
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
                    </div>
                    <details className="mt-5 rounded-lg border border-[var(--line)] p-3">
                      <summary className="cursor-pointer text-sm font-semibold text-[var(--navy)]">Curriculum source</summary>
                      <div className="mt-3 grid gap-4 md:grid-cols-2">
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
                      <div className="md:col-span-2">
                        <label htmlFor="source-url" className={fieldClass}>
                          Source link{' '}
                          <span className="font-normal text-[var(--slate)]">(optional)</span>
                        </label>
                        <Input
                          id="source-url"
                          inputMode="url"
                          maxLength={2048}
                          placeholder="https://"
                          value={editor.draft.source_url}
                          onChange={(event) => update({ source_url: event.target.value })}
                        />
                        <p className="mt-2 text-xs text-[var(--slate)]">
                          A reference to your curriculum. Adding a link does not import its content.
                        </p>
                      </div>
                      </div>
                    </details>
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
                        onClick={() => {
                          setOpenUnitIndex(editor.draft.units.length)
                          update({ units: [...editor.draft.units, { title: '', goals: [], resources: [] }] })
                        }}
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
                          setOpenUnitIndex((open) => {
                            if (open === index) return index + offset
                            if (open === index + offset) return index
                            return open
                          })
                          update({ units })
                        }
                        return (
                          <div
                            key={index}
                            className="rounded-xl border border-[var(--line)] bg-white p-5"
                          >
                            <div className="flex items-center justify-between">
                              <h3>
                                <button
                                  type="button"
                                  aria-expanded={openUnitIndex === index}
                                  aria-controls={`curriculum-unit-panel-${index}`}
                                  onClick={() => setOpenUnitIndex((open) => open === index ? null : index)}
                                  className="py-2 text-left font-semibold text-[var(--navy)] hover:underline"
                                >
                                  {index + 1}. {unit.title || 'Untitled unit'}
                                </button>
                              </h3>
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
                                  onClick={async () => {
                                    if (
                                      unit.title ||
                                      unit.goals.some(Boolean) ||
                                      unit.resources.length
                                    ) {
                                      if (!(await confirm({ title: 'Remove this unit?', description: 'This takes effect when you save.', variant: 'danger', confirmLabel: 'Remove' }))) return
                                    }
                                    setOpenUnitIndex((open) => open === index ? null : open !== null && open > index ? open - 1 : open)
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
                            <div id={`curriculum-unit-panel-${index}`} hidden={openUnitIndex !== index} className="mt-4">
                              <label htmlFor={`unit-${index}`} className={fieldClass}>
                                Unit title
                              </label>
                              <Input
                                id={`unit-${index}`}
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
                                        inputMode="url"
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
          ) : null}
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
