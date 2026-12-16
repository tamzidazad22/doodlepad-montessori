'use client'

import { useEffect, useState, useMemo } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/ConfirmProvider'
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
  FolderPlus,
  ChevronDown,
  MoreVertical,
  Trash2,
} from 'lucide-react'
import {
  cleanClassRoster,
  currentPersonIds,
  validateClass,
  parseGradeAndSection,
  groupClassesByGrade,
  type ClassDraft,
  type SchoolClass,
  type ClassPerson,
  type ClassUnitActivity,
  type Program,
} from '@/lib/classes'
import { getArchetypeVocabulary } from '@/lib/archetype-taxonomy'
import type { SchoolArchetype } from '@/lib/modules'
import type { CurriculumPlan, Subject } from '@/lib/curriculum'
import ClassWorkspace from './ClassWorkspace'
import CreateGradeDialog from './CreateGradeDialog'
import AddSectionDialog from './AddSectionDialog'
import DeleteClassDialog from './DeleteClassDialog'

const blank = (): ClassDraft => ({
  name: '',
  grouping: 'same_age',
  grade_notes: '',
  archived: false,
  student_ids: [],
  guide_ids: [],
  assignments: [],
  custom_subjects: [],
  materials: [],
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
  schoolGrades = [],
  schoolModel = 'microschool',
  dailyCareEnabled = false,
  loadError,
  isOperator = true,
  currentStaffId = null,
  multiProgramEnabled = false,
  programs = [],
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
  schoolGrades?: string[]
  schoolModel?: SchoolArchetype
  dailyCareEnabled?: boolean
  loadError?: string
  isOperator?: boolean
  currentStaffId?: string | null
  multiProgramEnabled?: boolean
  programs?: Program[]
}) {
  const confirm = useConfirm()
  const vocabulary = getArchetypeVocabulary(schoolModel)
  const groupName = vocabulary.classGroupSingular.toLowerCase()
  const groupNames = vocabulary.classGroupPlural.toLowerCase()
  const [classes, setClasses] = useState<SchoolClass[]>(initialClasses)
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
  const [status, setStatus] = useState<'active' | 'archived' | 'all'>('active')
  const [viewMode, setViewMode] = useState<'grouped' | 'list'>(schoolModel === 'elementary' ? 'grouped' : 'list')
  const [teacherFilter, setTeacherFilter] = useState<string>(
    isOperator ? 'all' : (currentStaffId ?? 'all')
  )
  const [selectedProgramId, setSelectedProgramId] = useState<string>('all')

  // Dialog States
  const [createGradeOpen, setCreateGradeOpen] = useState(false)
  const [addClassOpen, setAddClassOpen] = useState(false)
  const [selectedGradeForClass, setSelectedGradeForClass] = useState('')
  const [classToDelete, setClassToDelete] = useState<SchoolClass | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)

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
    const guard = async (e: MouseEvent) => {
      const link = (e.target as Element).closest('a[href]') as HTMLAnchorElement | null
      if (!link) return
      e.preventDefault()
      e.stopPropagation()
      if (await confirm({ title: 'Discard unsaved class changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' })) {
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

  // Extract all existing unique grades
  const availableGrades = useMemo(() => {
    const fromClasses = classes
      .map((c) => parseGradeAndSection(c).grade)
      .filter((g) => g && g.toLowerCase() !== 'general')
    return Array.from(new Set([...schoolGrades, ...fromClasses]))
  }, [classes, schoolGrades])

  const update = (patch: Partial<ClassDraft>) => {
    setEditor((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : null))
    setDirty(true)
    setNotice('')
  }

  const close = async () => {
    if (saving) return
    if (dirty && !(await confirm({ title: 'Discard unsaved class changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
    setEditor(null)
    setDirty(false)
    setError('')
  }

  const openNew = () => {
    if (compact) {
      setCreateGradeOpen(true)
      return
    }
    setEditor({ draft: blank() })
    setDirty(false)
    setError('')
    setNotice('')
  }

  const openAddClassToGrade = (gradeName: string) => {
    setSelectedGradeForClass(gradeName)
    setAddClassOpen(true)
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

  const handleGradeCreated = (newClasses: SchoolClass[]) => {
    setClasses((prev) => {
      const newIds = new Set(newClasses.map((c) => c.id))
      return [...prev.filter((c) => !newIds.has(c.id)), ...newClasses].sort((a, b) =>
        a.name.localeCompare(b.name),
      )
    })
    if (newClasses.length === 1) {
      openEdit(newClasses[0])
    }
  }

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  const handleArchiveToggle = async (target: SchoolClass) => {
    try {
      const nextArchived = !target.archived
      const payload = validateClass({ ...target, archived: nextArchived })
      const res = await fetch('/api/classes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          id: target.id,
          version: target.version,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to update class archive status.')
      const updated = data.schoolClass as SchoolClass
      setClasses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))
      setNotice(nextArchived ? 'Class archived.' : 'Class restored.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update class archive status.')
    }
  }

  const handleClassCreated = (newClass: SchoolClass) => {
    setClasses((prev) => {
      return [...prev.filter((c) => c.id !== newClass.id), newClass].sort((a, b) =>
        a.name.localeCompare(b.name),
      )
    })
    openEdit(newClass)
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
      if (!editor.draft.name.trim())
        throw new Error(`Enter a ${groupName} name.`)
      if (!editor.draft.archived && !editor.draft.guide_ids.length)
        throw new Error(`Assign at least one ${vocabulary.educatorSingular.toLowerCase()} to an active ${groupName}.`)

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
  const filteredClasses = useMemo(() => {
    return classes.filter((c) => {
      const matchesArchive = status === 'all' || c.archived === (status === 'archived')
      if (!matchesArchive) return false
      if (teacherFilter !== 'all' && !c.guide_ids.includes(teacherFilter)) return false
      if (multiProgramEnabled && selectedProgramId !== 'all') {
        if (c.program_id !== selectedProgramId) return false
      }
      const term = search.toLowerCase()
      if (!term) return true
      const { grade, className } = parseGradeAndSection(c)
      const matchesName = c.name.toLowerCase().includes(term)
      const matchesClassName = className.toLowerCase().includes(term)
      const matchesGrade = grade.toLowerCase().includes(term)
      const matchesCohort = (c.grade_notes || '').toLowerCase().includes(term)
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
      return (
        matchesName ||
        matchesClassName ||
        matchesGrade ||
        matchesCohort ||
        matchesTeacher ||
        matchesSubject
      )
    })
  }, [classes, status, search, teachers, plans, subjects, teacherFilter, multiProgramEnabled, selectedProgramId])

  // Grade grouped list
  const gradeGroups = useMemo(() => {
    return groupClassesByGrade(filteredClasses)
  }, [filteredClasses])

  const composedClasses = classes.filter(
    (schoolClass) =>
      !schoolClass.archived &&
      schoolClass.grouping !== 'unspecified' &&
      (compact || currentPersonIds(schoolClass.student_ids, students, true).length > 0) &&
      (compact ? teachers.some((teacher) => ['active', 'invited'].includes(teacher.status) && schoolClass.guide_ids.includes(teacher.id)) : currentPersonIds(schoolClass.guide_ids, teachers, true).length > 0),
  )

  // If in Editor / Workspace mode (Full Dashboard)
  if (editor?.id && !compact) {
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
        availableGrades={availableGrades}
        allClasses={classes}
        programs={programs}
        multiProgramEnabled={multiProgramEnabled}
        onSwitchClass={(classId) => {
          const target = classes.find((c) => c.id === classId)
          if (target) openEdit(target)
        }}
        onAddSiblingClass={(gradeName) => openAddClassToGrade(gradeName)}
        onUpdate={update}
        onSave={save}
        onClose={close}
        onDeleteClass={(deletedClass) => {
          setClasses((prev) => prev.filter((item) => item.id !== deletedClass.id))
          setNotice('Class deleted successfully.')
          close()
        }}
      />
    )
  }

  const renderClassCard = (c: SchoolClass) => {
    const { grade, className } = parseGradeAndSection(c)
    const hasGrade = Boolean(grade) && grade.toLowerCase() !== 'general'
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
        className="relative flex flex-col justify-between rounded-[13px] border border-[var(--line)] bg-white p-5 shadow-xs hover:shadow-md transition-all hover:border-slate-300"
      >
        <div className="space-y-3.5">
          {/* Card Top Title & Grade Badge */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[var(--navy)]">
                {isOperator ? (
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="text-left hover:text-emerald-700 transition-colors after:absolute after:inset-0 after:rounded-[13px] after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[var(--navy)]"
                  >
                    {c.name}
                  </button>
                ) : (
                  <span>{c.name}</span>
                )}
              </h3>
              {(c.grouping === 'mixed_age' || (c.grade_notes && /multi[- ]?age/i.test(c.grade_notes))) && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                  <Layers className="h-3 w-3" />
                  Multi-Age Studio
                </span>
              )}
              {multiProgramEnabled && c.program_id && (
                (() => {
                  const prog = programs.find((p) => p.id === c.program_id)
                  return prog ? (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 border border-blue-200">
                      {prog.name}
                    </span>
                  ) : null
                })()
              )}
              {hasGrade && grade.length <= 40 && grade !== c.name && (
                <p className="mt-0.5 text-xs text-slate-400 font-medium">{grade}</p>
              )}
            </div>

            <div className="relative z-10 flex items-center gap-1.5 shrink-0">
              {c.archived && (
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                  Archived
                </span>
              )}
              {isOperator && (
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      aria-label={`Options for ${c.name}`}
                      className="rounded-md p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--navy)]"
                    >
                      <MoreVertical className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align="end"
                      sideOffset={4}
                      className="z-50 min-w-44 rounded-xl border border-[var(--line)] bg-white p-1.5 shadow-lg text-xs"
                    >
                      <DropdownMenu.Item
                        onSelect={() => openEdit(c)}
                        className="flex items-center gap-2 cursor-pointer rounded-md px-2.5 py-1.5 font-medium text-slate-700 outline-none data-[highlighted]:bg-[var(--bg-soft)] data-[highlighted]:text-[var(--navy)]"
                      >
                        Edit class
                      </DropdownMenu.Item>
                      <DropdownMenu.Item asChild>
                        <Link
                          href={`/sessions?class=${c.id}`}
                          className="flex items-center gap-2 cursor-pointer rounded-md px-2.5 py-1.5 font-medium text-slate-700 outline-none data-[highlighted]:bg-[var(--bg-soft)] data-[highlighted]:text-[var(--navy)]"
                        >
                          View schedule
                        </Link>
                      </DropdownMenu.Item>
                      <DropdownMenu.Separator className="my-1 h-px bg-[var(--line)]" />
                      <DropdownMenu.Item
                        onSelect={() => handleArchiveToggle(c)}
                        className="flex items-center gap-2 cursor-pointer rounded-md px-2.5 py-1.5 font-medium text-slate-700 outline-none data-[highlighted]:bg-[var(--bg-soft)] data-[highlighted]:text-[var(--navy)]"
                      >
                        {c.archived ? 'Restore class' : 'Archive class'}
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        onSelect={() => {
                          setClassToDelete(c)
                          setDeleteDialogOpen(true)
                        }}
                        className="flex items-center gap-2 cursor-pointer rounded-md px-2.5 py-1.5 font-medium text-red-600 outline-none data-[highlighted]:bg-red-50 data-[highlighted]:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete class
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              )}
            </div>
          </div>

          {/* Quick Stats */}
          <div className="space-y-2 border-t border-[var(--line)] pt-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[var(--role-student)] shrink-0" />
              <span>
                <strong className="text-[var(--navy)]">{enrolledStudentCount}</strong> student
                {enrolledStudentCount === 1 ? '' : 's'} enrolled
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

        {/* Card Actions: whole card opens the roster; secondary links stay quiet */}
        {!compact && (schoolModel === 'childcare' ? dailyCareEnabled && !c.archived : true) && (
          <div className="relative z-10 mt-5 flex items-center justify-end gap-4 border-t border-[var(--line)] pt-3 text-xs font-semibold">
            {schoolModel === 'childcare' ? (
              <Link href={`/classes/${c.id}/daily-feed`} className="text-slate-600 hover:text-[var(--navy)] hover:underline">
                Room log
              </Link>
            ) : (
              <Link href={`/sessions?class=${c.id}`} className="text-slate-600 hover:text-[var(--navy)] hover:underline">
                Schedule
              </Link>
            )}
          </div>
        )}
      </article>
    )
  }

  return (
    <div className={compact ? 'space-y-5' : 'mx-auto max-w-6xl space-y-6 p-4 md:p-8'}>
      {/* Dashboard Top Header */}
      {!compact && !editor && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <h1 className="text-2xl font-bold text-[var(--navy)]">
              {vocabulary.classGroupPlural === 'Classes' ? 'Classes and Cohort Management' : `${vocabulary.classGroupPlural} and Cohort Management`}
            </h1>
          </div>
          {isOperator && (
            <div className="flex items-center gap-2">
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <Button type="button" variant="secondary" disabled={!!loadError}>
                    Actions <ChevronDown className="ml-2 h-4 w-4" aria-hidden />
                  </Button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-48 rounded-[12px] border border-[var(--line)] bg-white p-1 shadow-[var(--shadow-hover)]">
                    <DropdownMenu.Item
                      onSelect={() => setCreateGradeOpen(true)}
                      className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                    >
                      New grade and classes
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      onSelect={() => openAddClassToGrade(availableGrades[0] || '')}
                      className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                    >
                      Add class
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
              <Button type="button" disabled={!!loadError} onClick={openNew}>
                <Plus className="mr-2 h-4 w-4" aria-hidden /> New {groupName}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Global Load Error */}
      {notice && !editor && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-emerald-600 hover:text-emerald-900 ml-2"
          >
            &times;
          </button>
        </div>
      )}

      {error && !editor && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-lg bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-medium text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            className="text-red-600 hover:text-red-900 ml-2"
          >
            &times;
          </button>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-lg bg-red-50 p-4 text-sm text-red-700 border border-red-200"
        >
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
              <span className="block max-w-xs text-xs font-normal text-slate-500">
                Set the number, then create each class. You choose same-age or mixed-age when you create it.
              </span>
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
      {editor && (compact || !editor.id) ? (
        <form
          onSubmit={save}
          className="space-y-5 rounded-[13px] border border-[var(--line)] bg-white p-5"
        >
          <h2 className="text-lg font-bold text-[var(--navy)]">
            {editor.id ? `Edit ${groupName}` : `New ${groupName}`}
          </h2>

          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--navy)]">{vocabulary.classGroupSingular} name</span>
              <Input
                value={editor.draft.name}
                maxLength={100}
                required
                placeholder={schoolModel === 'childcare' ? 'e.g. Sunflowers' : 'e.g. Grade 1 - Class A'}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--navy)]">Grade or cohort (optional)</span>
              <Input
                value={editor.draft.grade_notes}
                maxLength={300}
                placeholder="e.g. Grade 1 or Kindergarten"
                onChange={(e) => update({ grade_notes: e.target.value })}
              />
            </label>

            {multiProgramEnabled && programs.length > 0 && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--navy)]">Program (optional)</span>
                <select
                  value={editor.draft.program_id || ''}
                  onChange={(e) => update({ program_id: e.target.value || null })}
                  className="h-10 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)] font-medium shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="">None (General school program)</option>
                  {programs.map((prog) => (
                    <option key={prog.id} value={prog.id}>
                      {prog.name}{prog.age_band ? ` (${prog.age_band})` : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="grid gap-4 md:grid-cols-2 pt-2">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--navy)]">
                  Assign {vocabulary.educatorPlural.toLowerCase()} ({editor.draft.guide_ids.length})
                </span>
                <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--line)] p-2 space-y-1">
                  {teachers.map((t) => (
                    <label
                      key={t.id}
                      className="flex items-center gap-2 text-xs cursor-pointer p-1 rounded hover:bg-slate-50"
                    >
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
                  Add {vocabulary.learnerPlural.toLowerCase()} ({editor.draft.student_ids.length})
                </span>
                <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--line)] p-2 space-y-1">
                  {students.map((s) => (
                    <label
                      key={s.id}
                      className="flex items-center gap-2 text-xs cursor-pointer p-1 rounded hover:bg-slate-50"
                    >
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

          {error && (
            <p role="alert" className="text-xs text-red-700">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-3">
            <Button
              type="submit"
              disabled={saving}
              className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
            >
              {saving ? 'Saving…' : `Save ${groupName}`}
            </Button>
            <Button type="button" variant="outline" onClick={close} disabled={saving}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {/* Full Dashboard Classes & Grades Directory */}
      {!editor && (
        <div className="space-y-6">
          {multiProgramEnabled && programs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--line)] pb-3">
              <span className="text-xs font-semibold text-[var(--navy)] mr-2">Program:</span>
              <button
                type="button"
                onClick={() => setSelectedProgramId('all')}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedProgramId === 'all'
                    ? 'bg-[var(--navy)] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All Programs
              </button>
              {programs.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedProgramId(p.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    selectedProgramId === p.id
                      ? 'bg-[var(--navy)] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
            <label className="space-y-1">
              <span className="block text-xs font-semibold text-[var(--navy)]">Search</span>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
                <Input
                  type="search"
                  placeholder={`Search ${groupNames}`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-semibold text-[var(--navy)]">View</span>
              <select
                value={viewMode}
                onChange={(e) => setViewMode(e.target.value as typeof viewMode)}
                className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
              >
                <option value="list">All {groupNames}</option>
                <option value="grouped">By grade</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-semibold text-[var(--navy)]">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as typeof status)}
                className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
              >
                <option value="active">Active</option>
                <option value="archived">Archived</option>
                <option value="all">All statuses</option>
              </select>
            </label>
          </div>
          {isOperator && teachers.length > 0 && (
            <label className="flex items-end gap-2">
              <div className="space-y-1">
                <span className="block text-xs font-semibold text-[var(--navy)]">Teacher</span>
                <select
                  value={teacherFilter}
                  onChange={(e) => setTeacherFilter(e.target.value)}
                  className="h-10 rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
                  aria-label="Filter by teacher"
                >
                  <option value="all">All Teachers</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </label>
          )}

          {/* Grouped by Grade View */}
          {viewMode === 'grouped' && (
            <div className="space-y-8">
              {gradeGroups.map((group) => {
                const totalStudents = group.classes.reduce(
                  (sum, s) => sum + currentPersonIds(s.student_ids, students, true).length,
                  0,
                )
                const uniqueTeacherIds = Array.from(
                  new Set(
                    group.classes.flatMap((s) =>
                      currentPersonIds(s.guide_ids, teachers, true),
                    ),
                  ),
                )

                const isGeneral = group.grade.toLowerCase() === 'general'

                return (
                  <section
                    key={group.grade}
                    className="rounded-[16px] border border-[var(--line)] bg-slate-50/50 p-5 space-y-4"
                  >
                    {/* Grade Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--navy)] text-white shadow-xs">
                          <GraduationCap className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-lg font-bold text-[var(--navy)]">
                              {isGeneral ? 'General / Ungrouped' : group.grade}
                            </h2>
                            <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              {group.classes.length} {group.classes.length === 1 ? 'class' : 'classes'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {totalStudents} total student{totalStudents === 1 ? '' : 's'} ·{' '}
                            {uniqueTeacherIds.length} teacher{uniqueTeacherIds.length === 1 ? '' : 's'}
                          </p>
                        </div>
                      </div>

                      {isOperator && !isGeneral && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openAddClassToGrade(group.grade)}
                          className="flex items-center gap-1.5 text-xs font-semibold text-[var(--navy)] hover:bg-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Class to {group.grade}
                        </Button>
                      )}
                    </div>

                    {/* Class Cards Grid */}
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {group.classes.map((c) => renderClassCard(c))}
                    </div>
                  </section>
                )
              })}
            </div>
          )}

          {/* All Classes Grid */}
          {viewMode === 'list' && (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {filteredClasses.map((c) => renderClassCard(c))}
            </div>
          )}

          {/* Empty State */}
          {filteredClasses.length === 0 && !loadError && (
            <div className="rounded-[13px] border border-dashed border-slate-300 p-12 text-center bg-white">
              <Layers className="mx-auto h-10 w-10 text-slate-400" />
              <h3 className="mt-2 text-base font-semibold text-[var(--navy)]">
                {classes.length ? `No matching ${groupNames}` : `No ${groupNames} yet`}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {classes.length
                  ? 'Try adjusting your search terms or filter criteria.'
                  : `Create your first ${groupName} to start a roster.`}
              </p>
              {isOperator && !classes.length && (
                <Button
                  onClick={openNew}
                  className="mt-4 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
                  size="sm"
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Create first {groupName}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Dialogs */}
      <DeleteClassDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          setDeleteDialogOpen(open)
          if (!open) setClassToDelete(null)
        }}
        schoolClass={classToDelete}
        onDeleted={(deletedId) => {
          setClasses((prev) => prev.filter((item) => item.id !== deletedId))
          setNotice('Class deleted successfully.')
        }}
        onArchiveInstead={(classId) => {
          const target = classes.find((c) => c.id === classId)
          if (target) handleArchiveToggle(target)
        }}
      />

      <CreateGradeDialog
        open={createGradeOpen}
        onOpenChange={setCreateGradeOpen}
        availableGrades={availableGrades}
        teachers={teachers}
        programs={programs}
        multiProgramEnabled={multiProgramEnabled}
        onCreated={handleGradeCreated}
      />

      <AddSectionDialog
        open={addClassOpen}
        onOpenChange={setAddClassOpen}
        gradeName={selectedGradeForClass}
        existingClasses={classes.filter(
          (c) => parseGradeAndSection(c).grade.toLowerCase() === selectedGradeForClass.toLowerCase(),
        )}
        teachers={teachers}
        programs={programs}
        multiProgramEnabled={multiProgramEnabled}
        onCreated={handleClassCreated}
      />
    </div>
  )
}
