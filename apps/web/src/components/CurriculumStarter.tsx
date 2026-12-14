'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { MoreHorizontal, UserPlus } from 'lucide-react'
import { DisclosureChevron } from '@/components/ui/disclosure-chevron'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { Subject, CurriculumPlan } from '@/lib/curriculum'
import type { CatalogJurisdiction, CatalogSubject } from '@/lib/curriculum-catalog'
import { SHOW_CLASS_GROUPING, type SchoolClass, type Approach } from '@/lib/classes'
type Draft = {
  name: string
  title: string
  overview: string
  goals: string[]
  units: { title: string; goals: string[]; instructions: string }[]
}
const selectClass = 'h-10 rounded-lg border border-[var(--line)] bg-white px-3 text-sm'
const countries: Record<string, string> = {
  US: 'United States',
  CA: 'Canada',
  AU: 'Australia',
  GB: 'United Kingdom',
}
function hasCurriculum(schoolClass: SchoolClass, plans: CurriculumPlan[]) {
  return schoolClass.assignments.some((assignment) => {
    const plan = plans.find((item) => item.id === assignment.plan_id) || assignment.snapshot
    return plan?.units?.some((unit) => unit.title?.trim())
  })
}
function stripSubjectPrefix(title: string, subject: string) {
  const match = title.match(/^(.*?)\s+[·\-–:]\s+(.*)$/)
  if (match && match[1].trim().toLowerCase() === subject.trim().toLowerCase()) return match[2].trim()
  return title.trim().toLowerCase() === subject.trim().toLowerCase() ? '' : title.trim()
}
export default function CurriculumStarter({
  subjects,
  plans = [],
  classes,
  onSaved,
  onClassUpdated,
  onEditPlan,
  compact = false,
  montessoriStudents,
}: {
  subjects: Subject[]
  plans?: CurriculumPlan[]
  classes: SchoolClass[]
  onSaved: (subjects: Subject[], plans: CurriculumPlan[], notice: string) => void
  onClassUpdated?: (updatedClass: SchoolClass) => void
  onEditPlan?: (plan: CurriculumPlan) => void
  compact?: boolean
  montessoriStudents?: { id: string; first_name: string; last_name: string }[]
}) {
  const confirm = useConfirm()
  const [mode, setMode] = useState<'library' | 'custom' | null>(null),
    [step, setStep] = useState<'subjects' | 'topics'>('subjects'),
    [expandedPlans, setExpandedPlans] = useState<Record<string, boolean>>({})
  const [classId, setClassId] = useState(
    () =>
      classes.find((schoolClass) => !hasCurriculum(schoolClass, plans))?.id ||
      classes[0]?.id ||
      '',
  )
  const [assigningId, setAssigningId] = useState<string | null>(null)
  const [pendingApproach, setPendingApproach] = useState<Record<string, Approach>>({})
  const [successNotice, setSuccessNotice] = useState('')
  const [jurisdictions, setJurisdictions] = useState<CatalogJurisdiction[]>([]),
    [country, setCountry] = useState('CA'),
    [jurisdiction, setJurisdiction] = useState('CA-ON'),
    [grade, setGrade] = useState('4')
  const [catalog, setCatalog] = useState<CatalogSubject[]>([]),
    [selected, setSelected] = useState<Record<number, number[]>>({}),
    [names, setNames] = useState<Record<number, string>>({}),
    [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [draft, setDraft] = useState<Draft | null>(null),
    [requestId, setRequestId] = useState('')
  const [aiSubject, setAiSubject] = useState(''),
    [aiLevel, setAiLevel] = useState(SHOW_CLASS_GROUPING ? 'Mixed ages, grades 3–5' : 'Grades 3–5'),
    [aiGoals, setAiGoals] = useState(''),
    [bulk, setBulk] = useState(''),
    [draftSelected, setDraftSelected] = useState<number[]>([])

  const [queuePopover, setQueuePopover] = useState<{ planId: string; unitTitle: string } | null>(null)
  const [queueStudentId, setQueueStudentId] = useState('')
  const [queueBusy, setQueueBusy] = useState(false)
  const [queueSuccess, setQueueSuccess] = useState<string | null>(null)

  async function handleQueueForChild() {
    if (!queuePopover || !queueStudentId) return
    setQueueBusy(true)
    try {
      const res = await fetch('/api/montessori/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: queueStudentId,
          area: 'practical_life',
          subArea: '',
          activityName: queuePopover.unitTitle,
          status: 'planned',
        }),
      })
      if (res.ok) {
        const student = montessoriStudents?.find((s) => s.id === queueStudentId)
        setQueueSuccess(`Queued "${queuePopover.unitTitle}" for ${student?.first_name ?? 'child'}`)
        setQueuePopover(null)
        setQueueStudentId('')
        setTimeout(() => setQueueSuccess(null), 4000)
      }
    } catch {
      // silent
    } finally {
      setQueueBusy(false)
    }
  }

  async function assignPlan(planId: string, approach: Approach) {
    const currentClass = classes.find((c) => c.id === classId)
    if (!currentClass) return
    setAssigningId(planId)
    setError('')
    setSuccessNotice('')
    try {
      const existing = currentClass.assignments || []
      const updatedAssignments = [
        ...existing.filter((a) => a.plan_id !== planId),
        { plan_id: planId, approach, overrides: [] },
      ]
      const payload = {
        id: currentClass.id,
        version: currentClass.version,
        name: currentClass.name,
        grouping: currentClass.grouping,
        grade_notes: currentClass.grade_notes || '',
        archived: currentClass.archived,
        student_ids: currentClass.student_ids,
        guide_ids: currentClass.guide_ids,
        assignments: updatedAssignments,
      }
      const res = await fetch('/api/classes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not assign curriculum to this class.')
      const updatedClass = data.schoolClass as SchoolClass
      onClassUpdated?.(updatedClass)
      const planName = plans.find((p) => p.id === planId)?.title || 'Curriculum'
      const nextClass = classes
        .map((schoolClass) => (schoolClass.id === updatedClass.id ? updatedClass : schoolClass))
        .find((schoolClass) => !hasCurriculum(schoolClass, plans))
      if (nextClass && nextClass.id !== updatedClass.id) setClassId(nextClass.id)
      setSuccessNotice(
        nextClass && nextClass.id !== updatedClass.id
          ? `"${planName}" assigned to ${currentClass.name}. ${nextClass.name} needs a curriculum next.`
          : `"${planName}" assigned to ${currentClass.name}.`,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not assign curriculum.')
    } finally {
      setAssigningId(null)
    }
  }

  async function removeAssignment(planId: string) {
    const currentClass = classes.find((c) => c.id === classId)
    if (!currentClass) return
    setBusy(true)
    setError('')
    setSuccessNotice('')
    try {
      const updatedAssignments = (currentClass.assignments || []).filter((a) => a.plan_id !== planId)
      const payload = {
        id: currentClass.id,
        version: currentClass.version,
        name: currentClass.name,
        grouping: currentClass.grouping,
        grade_notes: currentClass.grade_notes || '',
        archived: currentClass.archived,
        student_ids: currentClass.student_ids,
        guide_ids: currentClass.guide_ids,
        assignments: updatedAssignments,
      }
      const res = await fetch('/api/classes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not remove assignment.')
      onClassUpdated?.(data.schoolClass)
      setSuccessNotice(`Curriculum assignment removed from ${currentClass.name}.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove assignment.')
    } finally {
      setBusy(false)
    }
  }

  async function updateApproach(planId: string, approach: Approach) {
    const currentClass = classes.find((c) => c.id === classId)
    if (!currentClass) return
    setBusy(true)
    setError('')
    try {
      const updatedAssignments = (currentClass.assignments || []).map((a) =>
        a.plan_id === planId ? { ...a, approach } : a,
      )
      const payload = {
        id: currentClass.id,
        version: currentClass.version,
        name: currentClass.name,
        grouping: currentClass.grouping,
        grade_notes: currentClass.grade_notes || '',
        archived: currentClass.archived,
        student_ids: currentClass.student_ids,
        guide_ids: currentClass.guide_ids,
        assignments: updatedAssignments,
      }
      const res = await fetch('/api/classes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not update learning approach.')
      onClassUpdated?.(data.schoolClass)
      setSuccessNotice(`Updated learning approach for ${currentClass.name}.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update learning approach.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    if (mode !== 'library') return
    const controller = new AbortController()
    fetch('/api/curriculum/catalog', { signal: controller.signal })
      .then(async (r) => {
        const d = await r.json()
        if (!r.ok) throw Error(d.error)
        setJurisdictions(d.jurisdictions)
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message || 'Could not load jurisdictions.')
      })
    return () => controller.abort()
  }, [mode])
  useEffect(() => {
    if (mode !== 'library') return
    const controller = new AbortController()
    fetch(
      `/api/curriculum/catalog?jurisdiction=${encodeURIComponent(jurisdiction)}&grade=${grade}`,
      { signal: controller.signal },
    )
      .then(async (r) => {
        const d = await r.json()
        if (!r.ok) throw Error(d.error)
        setCatalog(d.subjects)
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message || 'Could not load subjects.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [mode, jurisdiction, grade])
  const chosen = catalog.filter((s) => Object.hasOwn(selected, s.id)),
    topicCount = Object.values(selected).reduce((n, ids) => n + ids.length, 0)
  const filtered = catalog.filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))
  function start(next: 'library' | 'custom') {
    setLoading(true)
    setMode(next)
    setStep('subjects')
    setSelected({})
    setNames({})
    setSearch('')
    setError('')
    if (next === 'custom') {
      setDraft({
        name: '',
        title: '',
        overview: '',
        goals: [],
        units: [{ title: '', goals: [], instructions: '' }],
      })
      setDraftSelected([0])
      setRequestId(crypto.randomUUID())
      setAiSubject('')
      setAiGoals('')
    } else {
      setDraft(null)
    }
  }
  async function changeLevel(next: () => void) {
    if (
      chosen.length &&
      !(await confirm({
        title: 'Change library level?',
        description: 'This will clear your unsaved selection. Your saved plans will stay available.',
        variant: 'warning',
        confirmLabel: 'Change level',
      }))
    )
      return
    setLoading(true)
    setError('')
    setSelected({})
    setNames({})
    setStep('subjects')
    setSearch('')
    next()
  }
  const hasUnsaved = Boolean(mode && (draft || chosen.length))
  useEffect(() => {
    if (!hasUnsaved) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    const guard = async (event: MouseEvent) => {
      const link = (event.target as Element).closest('a[href]') as HTMLAnchorElement | null
      if (!link) return
      event.preventDefault()
      event.stopPropagation()
      if (await confirm({ title: 'Discard unsaved curriculum selection?', description: 'Your unsaved selection will be lost.', variant: 'warning', confirmLabel: 'Discard' })) {
        window.location.href = link.href
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', guard, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', guard, true)
    }
  }, [hasUnsaved, confirm])
  function toggleSubject(s: CatalogSubject, checked: boolean) {
    setSelected((current) => {
      const next = { ...current }
      if (checked) next[s.id] = mode === 'library' ? s.blocks.map((_, i) => i) : []
      else delete next[s.id]
      return next
    })
  }
  function changeDraft(patch: Partial<Draft>) {
    setDraft((d) => (d ? { ...d, ...patch } : null))
    setRequestId(crypto.randomUUID())
  }
  async function save() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const body = draft
        ? {
            mode: 'custom',
            classId,
            requestId,
            draft: {
              ...draft,
              units: draft.units
                .filter((u, i) => (draftSelected.length ? draftSelected.includes(i) : true))
                .filter((u) => u.title.trim()),
            },
          }
        : {
            classId,
            jurisdiction,
            grade,
            selections: chosen
              .filter((s) => selected[s.id].length)
              .map((s) => ({
                id: s.id,
                indices: selected[s.id],
                ...(mode === 'custom' ? { name: names[s.id] || s.name } : {}),
              })),
          }
      const r = await fetch('/api/curriculum/catalog', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
        d = await r.json()
      if (!r.ok) throw Error(d.error)
      if (d.assignedClass) {
        onClassUpdated?.(d.assignedClass)
      }
      const className = classes.find((schoolClass) => schoolClass.id === classId)?.name || 'class'
      onSaved(
        d.subjects,
        d.plans,
        draft
          ? `Custom curriculum saved for ${className} with ${d.topics} topics.`
          : `Curriculum saved for ${className} with ${d.topics} topics.`,
      )
      if (d.assignedClass) {
        const nextPlans = [...(d.plans || []), ...plans]
        const nextClass = classes
          .map((schoolClass) =>
            schoolClass.id === d.assignedClass.id ? d.assignedClass : schoolClass,
          )
          .find((schoolClass) => !hasCurriculum(schoolClass, nextPlans))
        if (nextClass && nextClass.id !== d.assignedClass.id) setClassId(nextClass.id)
      }
      setMode(null)
      setDraft(null)
      setSelected({})
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save curriculum.')
    } finally {
      setBusy(false)
    }
  }
  async function generate() {
    setBusy(true)
    setError('')
    try {
      const r = await fetch('/api/curriculum/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subject: aiSubject,
            level: aiLevel,
            goals: aiGoals,
          }),
        }),
        d = await r.json()
      if (!r.ok) throw Error(d.error)
      setDraft(d.draft)
      setDraftSelected(d.draft.units.map((_: unknown, i: number) => i))
      setRequestId(crypto.randomUUID())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create a draft.')
    } finally {
      setBusy(false)
    }
  }
  const currentClass = classes.find((c) => c.id === classId) || classes[0]
  const currentClassNeedsCurriculum = Boolean(
    currentClass && !hasCurriculum(currentClass, plans),
  )
  const currentAssignments = currentClass?.assignments || []
  const assignedPlans = currentAssignments
    .map((a) => {
      const p = plans.find((plan) => plan.id === a.plan_id) || a.snapshot
      return { assignment: a, plan: p }
    })
    .filter((item) => Boolean(item.plan))

  const assignedPlanIds = new Set(currentAssignments.map((a) => a.plan_id))
  const unassignedPlans = plans.filter((p) => !assignedPlanIds.has(p.id))

  return (
    <section
      aria-label="Choose curriculum"
      className={`${compact ? 'mb-5' : 'mb-8'} ${mode ? 'rounded-xl border border-[var(--line)] bg-white p-5 md:p-6' : ''}`}
    >
      {!mode ? (
        <div className="space-y-6">
          {!classes.length ? (
            <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
              <p className="font-semibold">Set up a class first.</p>
              <p className="mt-1 text-xs text-amber-700">
                You need an active class before assigning subjects and curriculum.
              </p>
              <Link
                className="mt-3 inline-block rounded-lg bg-[var(--navy)] px-3 py-1.5 text-xs font-medium text-white"
                href="/classes"
              >
                Go to class setup →
              </Link>
            </div>
          ) : (
            <>
              {compact && currentClass && currentClassNeedsCurriculum && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
                  <h3 className="font-semibold">{currentClass.name} needs a curriculum.</h3>
                  <p className="mt-1 text-sm text-amber-800">
                    Choose a ready-made curriculum or build your own.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button type="button" onClick={() => start('library')}>
                      Use Doodlepad curriculum
                    </Button>
                    <Button type="button" variant="outline" onClick={() => start('custom')}>
                      Build my own
                    </Button>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
              <div className="min-w-0">
                <label
                  htmlFor="curriculum-class-picker"
                  className="block text-xs font-semibold uppercase tracking-wider text-[var(--slate)]"
                >
                  Selected class
                </label>
                <select
                  id="curriculum-class-picker"
                  className="mt-1 h-10 min-w-[240px] rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)] focus:border-[var(--navy)] focus:outline-none focus:ring-1 focus:ring-[var(--navy)]"
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value)
                    setSuccessNotice('')
                    setError('')
                  }}
                >
                  {classes.map((schoolClass) => (
                    <option key={schoolClass.id} value={schoolClass.id}>
                      {schoolClass.name}
                      {SHOW_CLASS_GROUPING &&
                        ` · ${schoolClass.grouping === 'mixed_age' ? 'Mixed-age' : 'Same-age'}`}
                    </option>
                  ))}
                </select>
              </div>
              {(!compact || !currentClassNeedsCurriculum) && (
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <Button type="button" size="sm" disabled={!classId}>Add curriculum</Button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-44 rounded-xl border border-[var(--line)] bg-white p-1 shadow-[var(--shadow-hover)]">
                      <DropdownMenu.Item onSelect={() => start('library')} className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none data-[highlighted]:bg-[var(--bg-soft)]">
                        Browse catalog
                      </DropdownMenu.Item>
                      <DropdownMenu.Item onSelect={() => start('custom')} className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none data-[highlighted]:bg-[var(--bg-soft)]">
                        Build custom outline
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              )}
              </div>
            </>
          )}

          {successNotice && (
            <p
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
            >
              {successNotice}
            </p>
          )}
          {queueSuccess && (
            <p
              role="status"
              className="rounded-lg border border-sky-200 bg-sky-50 p-3.5 text-sm text-sky-800"
            >
              {queueSuccess}
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          {currentClass && (
            <>
              {assignedPlans.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--navy)]">
                        Subjects & learning blocks for {currentClass.name}
                      </h3>
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                        {assignedPlans.length} {assignedPlans.length === 1 ? 'subject' : 'subjects'} assigned
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const allExpanded = assignedPlans.every(
                          ({ assignment }) => !!expandedPlans[assignment.plan_id],
                        )
                        const nextState: Record<string, boolean> = {}
                        assignedPlans.forEach(({ assignment }) => {
                          nextState[assignment.plan_id] = !allExpanded
                        })
                        setExpandedPlans(nextState)
                      }}
                      className="text-xs font-semibold text-[var(--navy)] hover:text-slate-600 transition-colors"
                    >
                      {assignedPlans.every(({ assignment }) => !!expandedPlans[assignment.plan_id])
                        ? 'Collapse all'
                        : 'Expand all'}
                    </button>
                  </div>

                  <div className="rounded-xl border border-[var(--line)] bg-white shadow-xs divide-y divide-[var(--line)] overflow-hidden">
                    {assignedPlans.map(({ assignment, plan }) => {
                      const subjectName =
                        subjects.find((s) => s.id === plan?.subject_id)?.name || 'Subject'
                      const isExpanded = !!expandedPlans[assignment.plan_id]
                      const units = plan?.units || []
                      const planDetail = stripSubjectPrefix(plan?.title || '', subjectName)
                      return (
                        <div key={assignment.plan_id} className="transition-colors">
                          <div
                            className={`flex flex-wrap items-center justify-between gap-3 p-3.5 transition-colors ${
                              isExpanded ? 'bg-slate-50/70 border-b border-slate-100' : 'hover:bg-slate-50/50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPlans((prev) => ({
                                  ...prev,
                                  [assignment.plan_id]: !isExpanded,
                                }))
                              }
                              aria-expanded={isExpanded}
                              className="flex flex-1 items-center gap-2.5 text-left min-w-0"
                            >
                              <DisclosureChevron open={isExpanded} />
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold text-[var(--navy)]">
                                  {subjectName}
                                </span>
                                {planDetail && (
                                  <span className="block truncate text-xs text-slate-500">
                                    {planDetail}
                                  </span>
                                )}
                              </span>
                              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                                {units.length} {units.length === 1 ? 'block' : 'blocks'}
                              </span>
                            </button>

                            <div className="flex items-center gap-2">
                              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                <span className="text-slate-400">Approach:</span>
                                <select
                                  disabled={busy}
                                  className="h-7 rounded-md border border-[var(--line)] bg-white px-2 text-xs focus:outline-none"
                                  value={assignment.approach}
                                  onChange={(e) =>
                                    updateApproach(assignment.plan_id, e.target.value as Approach)
                                  }
                                >
                                  <option value="together" title="Whole class moves through the blocks on a shared schedule.">Whole class together</option>
                                  <option value="individual" title="Learners move at their own pace.">Learner-led paths</option>
                                  <option value="combination" title="Shared lessons plus individual extension projects.">Shared plus individual</option>
                                  <option value="later">Decide later</option>
                                </select>
                              </label>
                              <DropdownMenu.Root>
                                <DropdownMenu.Trigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    disabled={busy}
                                    aria-label={`More actions for ${subjectName}`}
                                    className="h-7 w-7"
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenu.Trigger>
                                <DropdownMenu.Portal>
                                  <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-40 rounded-xl border border-[var(--line)] bg-white p-1 shadow-[var(--shadow-hover)]">
                                    {onEditPlan && plan && (
                                      <DropdownMenu.Item onSelect={() => onEditPlan(plan)} className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none data-[highlighted]:bg-[var(--bg-soft)]">
                                        Edit outline
                                      </DropdownMenu.Item>
                                    )}
                                    <DropdownMenu.Item
                                      onSelect={async () => {
                                        if (await confirm({ title: `Remove ${subjectName}?`, description: `Remove from ${currentClass.name}? The curriculum stays in your school library.`, variant: 'danger', confirmLabel: 'Remove' }))
                                          removeAssignment(assignment.plan_id)
                                      }}
                                      className="cursor-pointer rounded-md px-3 py-2 text-sm text-red-700 outline-none data-[highlighted]:bg-red-50"
                                    >
                                      Remove from class
                                    </DropdownMenu.Item>
                                  </DropdownMenu.Content>
                                </DropdownMenu.Portal>
                              </DropdownMenu.Root>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="bg-slate-50/40 p-3.5 pl-7 border-l-2 border-emerald-500/40 ml-4 my-2.5 space-y-2">
                              <div className="mb-1 flex items-center justify-between">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                  Learning Blocks ({units.length})
                                </span>
                              </div>
                              {units.length > 0 ? (
                                units.map((unit, unitIdx) => (
                                  <div
                                    key={unitIdx}
                                    className="rounded-lg border border-slate-200/80 bg-white p-3 text-sm shadow-2xs"
                                  >
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="font-medium text-[var(--navy)] text-xs sm:text-sm">
                                        <span className="mr-2 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600 border border-slate-200">
                                          Block {unitIdx + 1}
                                        </span>
                                        {unit.title}
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        {unit.resources?.length ? (
                                          <span className="text-xs text-slate-400">
                                            {unit.resources.length} resource{unit.resources.length > 1 ? 's' : ''}
                                          </span>
                                        ) : null}
                                        {montessoriStudents && montessoriStudents.length > 0 && (
                                          <div className="relative">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setQueuePopover(
                                                  queuePopover?.planId === assignment.plan_id &&
                                                  queuePopover?.unitTitle === unit.title
                                                    ? null
                                                    : { planId: assignment.plan_id, unitTitle: unit.title }
                                                )
                                              }
                                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-sky-700 border border-slate-200 hover:border-sky-300 rounded-md px-2 py-0.5 transition-colors bg-white hover:bg-sky-50"
                                              title="Queue for Child"
                                            >
                                              <UserPlus className="h-3 w-3" />
                                              <span>Queue for Child…</span>
                                            </button>
                                            {queuePopover?.planId === assignment.plan_id &&
                                              queuePopover?.unitTitle === unit.title && (
                                                <div className="absolute right-0 top-full z-20 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                                                  <p className="mb-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                                    Queue for child
                                                  </p>
                                                  <select
                                                    value={queueStudentId}
                                                    onChange={(e) => setQueueStudentId(e.target.value)}
                                                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-400 focus:outline-none mb-2"
                                                  >
                                                    <option value="">Select child…</option>
                                                    {montessoriStudents.map((s) => (
                                                      <option key={s.id} value={s.id}>
                                                        {s.first_name} {s.last_name}
                                                      </option>
                                                    ))}
                                                  </select>
                                                  <div className="flex gap-1.5">
                                                    <button
                                                      type="button"
                                                      onClick={() => {
                                                        setQueuePopover(null)
                                                        setQueueStudentId('')
                                                      }}
                                                      className="flex-1 rounded-lg border border-slate-200 bg-white py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                                                    >
                                                      Cancel
                                                    </button>
                                                    <button
                                                      type="button"
                                                      disabled={!queueStudentId || queueBusy}
                                                      onClick={handleQueueForChild}
                                                      className="flex-1 rounded-lg bg-sky-600 py-1.5 text-[11px] font-medium text-white hover:bg-sky-700 disabled:opacity-50"
                                                    >
                                                      {queueBusy ? 'Queuing…' : 'Queue'}
                                                    </button>
                                                  </div>
                                                </div>
                                              )}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    {unit.goals && unit.goals.length > 0 && (
                                      <ul className="mt-2 ml-1 list-inside list-disc space-y-0.5 text-xs text-slate-600">
                                        {unit.goals.map((g, gIdx) => (
                                          <li key={gIdx}>{g}</li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                ))
                              ) : (
                                <p className="text-xs italic text-slate-400 py-1">
                                  No learning blocks defined in this outline.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {unassignedPlans.length > 0 && (
                <div className="rounded-xl border border-dashed border-[var(--line)] bg-slate-50/60 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Available from school library ({unassignedPlans.length})
                    </h4>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {unassignedPlans.map((plan) => (
                      <div
                        key={plan.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--navy)]">
                            {plan.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {subjects.find((s) => s.id === plan.subject_id)?.name || 'Subject'} · {plan.units.length} blocks
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          disabled={assigningId === plan.id || busy}
                          className="h-7 shrink-0 bg-[var(--navy)] text-xs text-white hover:bg-[var(--navy)]/90"
                          onClick={() => assignPlan(plan.id, 'together')}
                        >
                          {assigningId === plan.id ? 'Adding…' : '+ Add to class'}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {assignedPlans.length === 0 && unassignedPlans.length === 0 && (
                <div className="rounded-xl border border-dashed border-[var(--line)] bg-slate-50/50 p-6 text-center">
                  <h3 className="font-semibold text-[var(--navy)]">No curriculum assigned to {currentClass.name} yet</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Browse our curriculum catalog or build a custom outline to get started.
                  </p>

                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <>
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <p className="mb-1 text-sm text-slate-500">
                For {classes.find((schoolClass) => schoolClass.id === classId)?.name}
              </p>
              <h2 className="text-xl font-semibold">
                {draft
                  ? 'Your custom curriculum draft'
                  : mode === 'library'
                    ? 'Use Doodlepad curriculum'
                    : step === 'subjects'
                      ? '1. Choose your subjects'
                      : '2. Choose topics'}
              </h2>
              {draft && <p className="mt-1 text-sm text-slate-500">Review before saving.</p>}
            </div>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={async () => {
                if ((draft || chosen.length) && !(await confirm({ title: 'Close this unsaved selection?', description: 'Your unsaved selection will be lost.', variant: 'warning', confirmLabel: 'Close' })))
                  return
                setMode(null)
                setError('')
              }}
            >
              Close
            </Button>
          </div>
          <fieldset disabled={busy} className="min-w-0 space-y-5">
            {!draft && (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <label className="grid gap-2 text-sm font-medium">
                    Country
                    <select
                      className={selectClass}
                      value={country}
                      onChange={(e) =>
                        changeLevel(() => {
                          setCountry(e.target.value)
                          setJurisdiction(
                            jurisdictions.find((j) => j.country === e.target.value)?.code ||
                              {
                                US: 'US-CA',
                                CA: 'CA-ON',
                                AU: 'AU-NSW',
                                GB: 'GB-ENG',
                              }[e.target.value] ||
                              '',
                          )
                        })
                      }
                    >
                      {Object.entries(countries).map(([code, name]) => (
                        <option key={code} value={code}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm font-medium">
                    Jurisdiction
                    <select
                      className={selectClass}
                      value={jurisdiction}
                      onChange={(e) => changeLevel(() => setJurisdiction(e.target.value))}
                    >
                      {jurisdictions
                        .filter((j) => j.country === country)
                        .map((j) => (
                          <option key={j.code} value={j.code}>
                            {j.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm font-medium">
                    Curriculum level
                    <select
                      className={selectClass}
                      value={grade}
                      onChange={(e) => changeLevel(() => setGrade(e.target.value))}
                    >
                      {['K', ...Array.from({ length: 12 }, (_, i) => String(i + 1))].map((g) => (
                        <option key={g} value={g}>
                          {g === 'K' ? 'Kindergarten' : `Grade ${g}`}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {loading ? (
                  <p role="status" className="py-5 text-sm text-slate-500">
                    Loading subjects and topics…
                  </p>
                ) : step === 'subjects' ? (
                  <>
                    <Input
                      aria-label="Search subjects"
                      placeholder="Search subjects"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!filtered.length}
                        onClick={() =>
                          setSelected((c) => ({
                            ...c,
                            ...Object.fromEntries(
                              filtered.map((s) => [
                                s.id,
                                mode === 'library' ? s.blocks.map((_, i) => i) : [],
                              ]),
                            ),
                          }))
                        }
                      >
                        {search ? 'Select matching subjects' : 'Select all subjects'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelected({})}
                      >
                        Clear selection
                      </Button>
                      <span className="text-slate-500">{chosen.length} subjects selected</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {filtered.map((s) => (
                        <label
                          key={s.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${Object.hasOwn(selected, s.id) ? 'border-emerald-400 bg-[var(--emerald-tint)]' : 'border-[var(--line)]'}`}
                        >
                          <input
                            type="checkbox"
                            className="mt-1 accent-emerald-600"
                            checked={Object.hasOwn(selected, s.id)}
                            onChange={(e) => toggleSubject(s, e.target.checked)}
                          />
                          <span>
                            <span className="block text-sm font-semibold">{s.name}</span>
                            <span className="mt-1 block text-xs text-slate-500">
                              {s.blocks.length} topics · {s.ready} with lesson text
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                    {!filtered.length && (
                      <p className="text-sm text-slate-500">
                        No subjects found at this level. Try another level or create a custom
                        subject below.
                      </p>
                    )}
                    <div className="flex justify-end">
                      <Button
                        disabled={!chosen.length}
                        onClick={() => {
                          setStep('topics')
                          setSearch('')
                        }}
                      >
                        Choose topics →
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <Input
                      aria-label="Search topics"
                      placeholder="Search across selected subjects"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setSelected((c) => ({
                            ...c,
                            ...Object.fromEntries(
                              chosen.map((s) => [
                                s.id,
                                [
                                  ...new Set([
                                    ...c[s.id],
                                    ...s.blocks.flatMap((b, i) =>
                                      `${b.title} ${b.description}`
                                        .toLowerCase()
                                        .includes(search.toLowerCase())
                                        ? [i]
                                        : [],
                                    ),
                                  ]),
                                ],
                              ]),
                            ),
                          }))
                        }
                      >
                        {search ? 'Select all matching topics' : 'Select all topics'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setSelected((c) =>
                            Object.fromEntries(Object.keys(c).map((id) => [id, []])),
                          )
                        }
                      >
                        Clear all topics
                      </Button>
                      <span className="text-sm text-slate-500" role="status">
                        {topicCount} topics selected
                      </span>
                    </div>
                    <datalist id="school-subject-names">
                      {subjects.map((s) => (
                        <option key={s.id} value={s.name} />
                      ))}
                    </datalist>
                    {chosen.map((s) => {
                      const visible = s.blocks.flatMap((b, i) =>
                        `${b.title} ${b.description}`.toLowerCase().includes(search.toLowerCase())
                          ? [i]
                          : [],
                      )
                      return (
                        <details
                          key={s.id}
                          open
                          className="rounded-lg border border-[var(--line)] p-4"
                        >
                          <summary className="cursor-pointer font-semibold">
                            {names[s.id] || s.name}{' '}
                            <span className="font-normal text-slate-500">
                              · {selected[s.id].length} of {s.blocks.length} topics
                            </span>
                          </summary>
                          {mode === 'custom' && (
                            <label className="mt-4 grid gap-2 text-sm">
                              School subject name
                              <Input
                                list="school-subject-names"
                                maxLength={100}
                                value={names[s.id] ?? s.name}
                                onChange={(e) =>
                                  setNames((c) => ({
                                    ...c,
                                    [s.id]: e.target.value,
                                  }))
                                }
                              />
                            </label>
                          )}
                          <div className="my-3 flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setSelected((c) => ({
                                  ...c,
                                  [s.id]: s.blocks.map((_, i) => i),
                                }))
                              }
                            >
                              Select whole subject
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setSelected((c) => ({ ...c, [s.id]: [] }))}
                            >
                              Clear subject
                            </Button>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {visible.map((i) => (
                              <label
                                key={i}
                                className="flex cursor-pointer gap-3 rounded-lg bg-slate-50 p-3"
                              >
                                <input
                                  type="checkbox"
                                  className="mt-1 accent-emerald-600"
                                  checked={selected[s.id].includes(i)}
                                  onChange={(e) =>
                                    setSelected((c) => ({
                                      ...c,
                                      [s.id]: e.target.checked
                                        ? [...c[s.id], i]
                                        : c[s.id].filter((x) => x !== i),
                                    }))
                                  }
                                />
                                <span>
                                  <span className="text-sm font-medium">{s.blocks[i].title}</span>
                                  <span className="mt-1 block text-xs leading-5 text-slate-500">
                                    {s.blocks[i].description}
                                  </span>
                                </span>
                              </label>
                            ))}
                          </div>
                          {!visible.length && (
                            <p className="text-sm text-slate-500">
                              No matching topics in this subject.
                            </p>
                          )}
                        </details>
                      )
                    })}
                    <div className="flex items-center justify-between gap-3">
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setStep('subjects')
                          setSearch('')
                        }}
                      >
                        ← Subjects
                      </Button>
                      <Button disabled={!topicCount} onClick={save}>
                        Save {topicCount} topics
                      </Button>
                    </div>
                  </>
                )}
                {mode === 'custom' && (
                  <details className="border-t border-[var(--line)] pt-5">
                    <summary className="cursor-pointer text-sm font-semibold">
                      Add a custom subject
                    </summary>
                    <div className="mt-4 space-y-4">
                      <label className="grid gap-2 text-sm">
                        Subject name
                        <Input
                          maxLength={100}
                          value={aiSubject}
                          onChange={(e) => setAiSubject(e.target.value)}
                          placeholder="e.g. Local ecology"
                        />
                      </label>
                      <label className="grid gap-2 text-sm">
                        Learner level
                        <Input
                          maxLength={100}
                          value={aiLevel}
                          onChange={(e) => setAiLevel(e.target.value)}
                        />
                      </label>
                      <label className="grid gap-2 text-sm">
                        What should students learn?
                        <Textarea
                          maxLength={2000}
                          value={aiGoals}
                          onChange={(e) => setAiGoals(e.target.value)}
                          placeholder="Describe your learning goals"
                        />
                      </label>
                      <div className="flex flex-wrap gap-3">
                        <Button disabled={!aiSubject.trim() || !aiGoals.trim()} onClick={generate}>
                          Suggest topics and lessons with AI
                        </Button>
                        <Button
                          variant="outline"
                          disabled={!aiSubject.trim()}
                          onClick={() => {
                            setDraft({
                              name: aiSubject,
                              title: aiSubject,
                              overview: aiGoals,
                              goals: [],
                              units: [],
                            })
                            setDraftSelected([])
                            setRequestId(crypto.randomUUID())
                          }}
                        >
                          Write my own topics
                        </Button>
                      </div>
                    </div>
                  </details>
                )}
              </>
            )}
            {draft && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-2 text-sm">
                    Subject
                    <Input
                      value={draft.name}
                      maxLength={100}
                      onChange={(e) => changeDraft({ name: e.target.value })}
                    />
                  </label>
                  <label className="grid gap-2 text-sm">
                    Curriculum name
                    <Input
                      value={draft.title}
                      maxLength={160}
                      onChange={(e) => changeDraft({ title: e.target.value })}
                    />
                  </label>
                </div>
                <label className="grid gap-2 text-sm">
                  Overview
                  <Textarea
                    value={draft.overview}
                    maxLength={5000}
                    onChange={(e) => changeDraft({ overview: e.target.value })}
                  />
                </label>
                <div className="flex items-center justify-between border-t border-[var(--line)] pt-5">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--navy)]">
                      Curriculum Topics ({draft.units.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Add the topics or units covered in this curriculum.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={draft.units.length >= 60}
                    onClick={() => {
                      const nextUnits = [...draft.units, { title: '', goals: [], instructions: '' }]
                      changeDraft({ units: nextUnits })
                      setDraftSelected(nextUnits.map((_, i) => i))
                    }}
                  >
                    + Add topic
                  </Button>
                </div>
                {draft.units.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                    No topics added yet. Click <strong>+ Add topic</strong> above or paste topics in bulk below.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {draft.units.map((u, i) => (
                      <div key={i} className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Topic {i + 1}
                          </span>
                          <button
                            type="button"
                            className="text-xs text-red-600 hover:text-red-800 transition-colors font-medium"
                            onClick={() => {
                              const nextUnits = draft.units.filter((_, n) => n !== i)
                              changeDraft({ units: nextUnits })
                              setDraftSelected(nextUnits.map((_, n) => n))
                            }}
                          >
                            Delete topic
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Topic Title <span className="text-red-500">*</span>
                          </label>
                          <Input
                            aria-label={`Topic ${i + 1} title`}
                            placeholder="e.g. Plants in our neighbourhood"
                            maxLength={160}
                            value={u.title}
                            onChange={(e) =>
                              changeDraft({
                                units: draft.units.map((x, n) => (n === i ? { ...x, title: e.target.value } : x)),
                              })
                            }
                            className="font-medium"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Lesson Instructions & Notes{' '}
                            <span className="text-xs font-normal text-slate-400">(optional)</span>
                          </label>
                          <Textarea
                            aria-label={`Topic ${i + 1} lesson instructions`}
                            placeholder="Describe activities, key learning goals, or materials needed..."
                            maxLength={100000}
                            rows={3}
                            value={u.instructions}
                            onChange={(e) =>
                              changeDraft({
                                units: draft.units.map((x, n) => (n === i ? { ...x, instructions: e.target.value } : x)),
                              })
                            }
                            className="text-sm"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {draft.units.length > 0 && draft.units.length < 60 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const nextUnits = [...draft.units, { title: '', goals: [], instructions: '' }]
                      changeDraft({ units: nextUnits })
                      setDraftSelected(nextUnits.map((_, i) => i))
                    }}
                  >
                    + Add another topic
                  </Button>
                )}
                <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-700 hover:text-slate-900 select-none">
                    Paste topics in bulk (one per line)
                  </summary>
                  <div className="mt-3 space-y-3">
                    <p className="text-xs text-slate-500">
                      Paste a list of unit titles from an existing syllabus or document. Each line will become a topic.
                    </p>
                    <Textarea
                      maxLength={2000}
                      value={bulk}
                      onChange={(e) => setBulk(e.target.value)}
                      placeholder={'Plants in our neighbourhood\nHabitats and ecosystems\nProtecting local wildlife'}
                      rows={4}
                      className="bg-white text-sm"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!bulk.trim() || draft.units.length >= 60}
                      onClick={() => {
                        const titles = bulk
                          .split('\n')
                          .map((t) => t.trim())
                          .filter(Boolean)
                        if (titles.some((t) => t.length > 160) || draft.units.length + titles.length > 60) {
                          setError('Use up to 60 topics, with titles under 160 characters.')
                          return
                        }
                        const newUnits = titles.map((title) => ({
                          title,
                          goals: [],
                          instructions: `Explore ${title}. Add lesson instructions and materials before scheduling.`,
                        }))
                        const nextUnits = [...draft.units, ...newUnits]
                        changeDraft({ units: nextUnits })
                        setDraftSelected(nextUnits.map((_, i) => i))
                        setBulk('')
                      }}
                    >
                      Add listed topics
                    </Button>
                  </div>
                </details>
                <div className="flex justify-between gap-3">
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      if (mode === 'custom') {
                        if (await confirm({ title: 'Discard this custom draft?', description: 'Your custom curriculum draft will be lost.', variant: 'warning', confirmLabel: 'Discard' })) {
                          setDraft(null)
                          setMode(null)
                          setError('')
                        }
                      } else {
                        if (await confirm({ title: 'Discard this draft?', description: 'Your custom draft will be discarded and you will return to the library.', variant: 'warning', confirmLabel: 'Discard' }))
                          setDraft(null)
                      }
                    }}
                  >
                    {mode === 'custom' ? 'Cancel' : '← Back to subjects'}
                  </Button>
                  <Button
                    disabled={!draft.units.length}
                    onClick={() => {
                      if (!draft.name.trim()) {
                        setError('Please enter a subject name before saving.')
                        return
                      }
                      const validUnits = draft.units.filter((u) => u.title.trim())
                      if (!validUnits.length) {
                        setError('Please provide a title for at least one topic.')
                        return
                      }
                      if (draft.units.some((u) => !u.title.trim())) {
                        setError('All topics need a title before saving. Remove or name any empty topics.')
                        return
                      }
                      const patchedUnits = draft.units.map((u) => ({
                        ...u,
                        title: u.title.trim(),
                        instructions: u.instructions.trim() || `Explore ${u.title.trim()}. Lesson notes and activities.`,
                      }))
                      setDraft({ ...draft, units: patchedUnits })
                      setDraftSelected(patchedUnits.map((_, i) => i))
                      save()
                    }}
                  >
                    Save custom curriculum
                  </Button>
                </div>
              </>
            )}
          </fieldset>
          {busy && (
            <p role="status" className="mt-4 text-sm text-slate-500">
              {draft || step === 'topics' ? 'Saving your curriculum…' : 'Preparing your draft…'}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  )
}
