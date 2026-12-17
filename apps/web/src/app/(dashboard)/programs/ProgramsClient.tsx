'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import {
  Compass,
  MapPin,
  Users,
  Plus,
  TreePine,
  Sprout,
  HeartHandshake,
  Sun,
  ShieldCheck,
  Layers,
  AlertCircle,
  ExternalLink,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import type { Program, SchoolClass, ClassPerson } from '@/lib/classes'

interface ProgramsClientProps {
  schoolName: string
  programs: Program[]
  initialClasses: SchoolClass[]
  teachers: ClassPerson[]
  isOperator: boolean
  schoolId: string
}

const PROGRAM_METADATA: Record<
  string,
  {
    icon: typeof TreePine
    badge?: string
    policyNote?: string
  }
> = {
  'Wild Willow': {
    icon: TreePine,
  },
  'Farm & Forest': {
    icon: Sprout,
  },
  'Little Willows': {
    icon: HeartHandshake,
    badge: 'Caregiver Required',
    policyNote: 'Caregiver attendance and liability waiver required for all sessions',
  },
  'Teen Collective': {
    icon: Compass,
  },
  'Summer Camps': {
    icon: Sun,
    badge: '$14 Deposit',
    policyNote: '$14 deposit required at checkout with scheduled balance invoicing',
  },
}

export default function ProgramsClient({
  schoolName,
  programs,
  initialClasses,
  teachers,
  isOperator,
}: ProgramsClientProps) {
  const [selectedProgramId, setSelectedProgramId] = useState<string>(
    programs[0]?.id || '',
  )
  const [classes, setClasses] = useState<SchoolClass[]>(initialClasses)
  const [isAddCohortOpen, setIsAddCohortOpen] = useState(false)
  const [newCohortName, setNewCohortName] = useState('')
  const [newCohortGrouping, setNewCohortGrouping] = useState<'same_age' | 'mixed_age'>('same_age')
  const [newCohortGradeNotes, setNewCohortGradeNotes] = useState('')
  const [newCohortGuideId, setNewCohortGuideId] = useState<string>(
    teachers[0]?.id || '',
  )
  const [creatingCohort, setCreatingCohort] = useState(false)
  const [cohortError, setCohortError] = useState('')

  const activeProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) || programs[0],
    [programs, selectedProgramId],
  )

  const programClasses = useMemo(() => {
    if (!activeProgram) return []
    return classes.filter((c) => c.program_id === activeProgram.id)
  }, [classes, activeProgram])

  const totalLearnersInProgram = useMemo(() => {
    return programClasses.reduce(
      (sum, c) => sum + (c.student_ids?.length || 0),
      0,
    )
  }, [programClasses])

  const handleCreateCohort = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeProgram) return
    const trimmed = newCohortName.trim()
    if (!trimmed) {
      setCohortError('Please enter a cohort name.')
      return
    }

    setCreatingCohort(true)
    setCohortError('')

    try {
      const payload = {
        name: trimmed,
        grouping: newCohortGrouping,
        grade_notes: newCohortGradeNotes.trim() || activeProgram.age_band,
        guide_ids: newCohortGuideId ? [newCohortGuideId] : [],
        student_ids: [],
        assignments: [],
        archived: false,
        program_id: activeProgram.id,
      }

      const res = await fetch('/api/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || 'Failed to create cohort.')
      }

      const created: SchoolClass = await res.json()
      setClasses((prev) => [...prev, created])
      setIsAddCohortOpen(false)
      setNewCohortName('')
      setNewCohortGradeNotes('')
    } catch (err) {
      setCohortError(err instanceof Error ? err.message : 'Failed to create cohort.')
    } finally {
      setCreatingCohort(false)
    }
  }

  const meta = activeProgram ? PROGRAM_METADATA[activeProgram.name] : undefined
  const ActiveIcon = meta?.icon || Layers

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--navy)]">
            Programs
          </h1>
          <p className="text-sm text-[var(--slate)]">
            Manage multi-program offerings, age cohorts, and enrollment for {schoolName}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/newsletters"
            className="inline-flex items-center rounded-[7px] border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-sm transition-colors hover:bg-slate-50"
          >
            Newsletters &amp; Updates
          </Link>
          <Link
            href="/programs/finance"
            className="inline-flex items-center rounded-[7px] border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-sm transition-colors hover:bg-slate-50"
          >
            Finance &amp; Aid
          </Link>
        </div>
      </header>

      {/* Segmented Program Switcher */}
      <nav aria-label="Program switcher" className="flex items-center gap-1 overflow-x-auto rounded-[9px] border border-slate-200/80 bg-slate-100/80 p-1 scrollbar-none">
        {programs.map((program) => {
          const isSelected = program.id === activeProgram?.id
          const pMeta = PROGRAM_METADATA[program.name]
          const Icon = pMeta?.icon || Layers
          const cohortCount = classes.filter((c) => c.program_id === program.id).length

          return (
            <button
              key={program.id}
              type="button"
              onClick={() => setSelectedProgramId(program.id)}
              className={`inline-flex items-center gap-2 rounded-[7px] px-3.5 py-1.5 text-xs font-medium transition-all shrink-0 ${
                isSelected
                  ? 'bg-white font-semibold text-[var(--navy)] shadow-sm'
                  : 'text-slate-600 hover:bg-white/50 hover:text-[var(--navy)]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${isSelected ? 'text-[var(--navy)]' : 'text-slate-400'}`} />
              <span>{program.name}</span>
              {cohortCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                    isSelected ? 'bg-slate-100 text-slate-700' : 'bg-slate-200/70 text-slate-500'
                  }`}
                >
                  {cohortCount}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Unified Master Card */}
      {activeProgram && (
        <section className="rounded-[13px] border border-[var(--line)] bg-white p-6 sm:p-8 shadow-sm space-y-7">
          {/* Program Header */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between border-b border-slate-100 pb-6">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-[7px] bg-slate-100 text-[var(--navy)]">
                  <ActiveIcon className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-[var(--navy)]">
                    {activeProgram.name}
                  </h2>
                </div>
                {meta?.badge && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    {meta.badge}
                  </span>
                )}
              </div>

              {activeProgram.description && (
                <p className="max-w-2xl text-xs sm:text-sm text-[var(--slate)] leading-relaxed">
                  {activeProgram.description}
                </p>
              )}

              {/* Quiet inline metadata line */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-slate-500">
                <span className="font-medium text-slate-700">
                  {activeProgram.age_band || 'Open enrollment'}
                </span>
                <span className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  <span>{activeProgram.meeting_location || 'Campus'}</span>
                </span>
                <span className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  <span>{totalLearnersInProgram} enrolled</span>
                </span>
                {meta?.policyNote && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                      <span>{meta.policyNote}</span>
                    </span>
                  </>
                )}
              </div>

              {/* Public registration links */}
              <div className="flex items-center gap-3 pt-1 text-xs">
                <Link
                  href={`/programs/apply/${activeProgram.id}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 font-medium text-slate-500 transition-colors hover:text-[var(--navy)]"
                >
                  <span>Apply page</span>
                  <ExternalLink className="h-3 w-3 text-slate-400" />
                </Link>
                <span className="text-slate-300">·</span>
                <Link
                  href={`/programs/checkout/${activeProgram.id}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 font-medium text-slate-500 transition-colors hover:text-[var(--navy)]"
                >
                  <span>Drop-in checkout</span>
                  <ExternalLink className="h-3 w-3 text-slate-400" />
                </Link>
              </div>
            </div>

            {isOperator && (
              <button
                type="button"
                onClick={() => {
                  setCohortError('')
                  setNewCohortName(`${activeProgram.name} Cohort ${programClasses.length + 1}`)
                  setNewCohortGradeNotes(activeProgram.age_band)
                  setIsAddCohortOpen(true)
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-[7px] bg-[var(--navy)] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[var(--navy-hover)] shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Cohort</span>
              </button>
            )}
          </div>

          {/* Cohort list */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Cohorts ({programClasses.length})
              </h3>
            </div>

            {programClasses.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-slate-200 py-12 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-50 text-slate-400">
                  <Users className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[var(--navy)]">
                  No cohorts assigned yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Add an age cohort or classroom roster for {activeProgram.name}.
                </p>
                {isOperator && (
                  <button
                    type="button"
                    onClick={() => {
                      setCohortError('')
                      setNewCohortName(`${activeProgram.name} Cohort 1`)
                      setNewCohortGradeNotes(activeProgram.age_band)
                      setIsAddCohortOpen(true)
                    }}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[var(--navy-hover)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add First Cohort</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-[10px] border border-[var(--line)] overflow-hidden">
                {programClasses.map((c) => {
                  const guide = teachers.find((t) => c.guide_ids?.includes(t.id))
                  const studentCount = c.student_ids?.length || 0

                  return (
                    <div
                      key={c.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/50"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--navy)]">
                            {c.name}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            {c.grouping === 'same_age' ? 'Same Age' : 'Mixed Age'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          {c.grade_notes && (
                            <span className="font-medium text-slate-700">{c.grade_notes}</span>
                          )}
                          {c.grade_notes && <span className="text-slate-300">·</span>}
                          <span>Guide: {guide?.name || 'Unassigned'}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-center">
                        <Link
                          href={`/programs/content?program=${activeProgram.id}&cohort=${c.id}`}
                          className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--line)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--navy)] shadow-sm transition-colors hover:bg-slate-50"
                        >
                          Content Studio
                        </Link>
                        <span className="text-xs text-slate-500">
                          <strong className="font-semibold text-[var(--navy)]">{studentCount}</strong>{' '}
                          {studentCount === 1 ? 'learner' : 'learners'}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Add Cohort Dialog */}
      <Dialog open={isAddCohortOpen} onOpenChange={setIsAddCohortOpen}>
        <DialogContent className="sm:max-w-md rounded-[13px]">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[var(--navy)]">
              Add Cohort to {activeProgram?.name}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Create a classroom cohort scoped to {activeProgram?.name}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateCohort} className="space-y-4 pt-2">
            {cohortError && (
              <div className="flex items-center gap-2 rounded-[7px] border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{cohortError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--navy)]">
                Cohort Name
              </label>
              <Input
                value={newCohortName}
                onChange={(e) => setNewCohortName(e.target.value)}
                placeholder="e.g. Wild Willow Morning Cohort"
                required
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--navy)]">
                Grouping
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewCohortGrouping('same_age')}
                  className={`rounded-[7px] border p-2 text-xs font-semibold text-center transition-colors ${
                    newCohortGrouping === 'same_age'
                      ? 'border-[var(--navy)] bg-slate-100/80 text-[var(--navy)] font-bold'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Same Age
                </button>
                <button
                  type="button"
                  onClick={() => setNewCohortGrouping('mixed_age')}
                  className={`rounded-[7px] border p-2 text-xs font-semibold text-center transition-colors ${
                    newCohortGrouping === 'mixed_age'
                      ? 'border-[var(--navy)] bg-slate-100/80 text-[var(--navy)] font-bold'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Mixed Age
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--navy)]">
                Age / Stage Notes (optional)
              </label>
              <Input
                value={newCohortGradeNotes}
                onChange={(e) => setNewCohortGradeNotes(e.target.value)}
                placeholder="e.g. Ages 3-4, Lower Primary"
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--navy)]">
                Assigned Guide / Teacher
              </label>
              <select
                value={newCohortGuideId}
                onChange={(e) => setNewCohortGuideId(e.target.value)}
                className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-[var(--navy)] shadow-sm outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
              >
                <option value="">No Guide (assign later)</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setIsAddCohortOpen(false)}
                disabled={creatingCohort}
                className="rounded-[7px] border border-[var(--line)] bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingCohort}
                className="rounded-[7px] bg-[var(--navy)] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--navy-hover)] disabled:opacity-50"
              >
                {creatingCohort ? 'Creating...' : 'Create Cohort'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
