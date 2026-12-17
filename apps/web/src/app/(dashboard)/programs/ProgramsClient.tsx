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
  CreditCard,
  ShoppingBag,
  Coins,
  ArrowRight,
  GraduationCap,
  Sparkles,
  Layers,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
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
    badgeColor?: string
    accentColor: string
    policyHighlight?: 'caregiver' | 'deposit' | 'guest' | 'work_trade'
  }
> = {
  'Wild Willow': {
    icon: TreePine,
    accentColor: 'border-emerald-500 bg-emerald-50/50 text-emerald-900',
  },
  'Farm & Forest': {
    icon: Sprout,
    accentColor: 'border-amber-500 bg-amber-50/50 text-amber-900',
  },
  'Little Willows': {
    icon: HeartHandshake,
    badge: 'Caregiver Attending',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-200',
    accentColor: 'border-rose-500 bg-rose-50/50 text-rose-900',
    policyHighlight: 'caregiver',
  },
  'Teen Collective': {
    icon: Compass,
    accentColor: 'border-sky-500 bg-sky-50/50 text-sky-900',
  },
  'Summer Camps': {
    icon: Sun,
    badge: '$14 Deposit',
    badgeColor: 'bg-orange-100 text-orange-800 border-orange-200',
    accentColor: 'border-orange-500 bg-orange-50/50 text-orange-900',
    policyHighlight: 'deposit',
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
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <header className="rounded-2xl border border-[var(--line)] bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Multi-Program Operations</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--navy)]">
              Campus Programs
            </h1>
            <p className="text-sm sm:text-base text-[var(--slate)] max-w-2xl">
              Manage multi-program offerings, age cohorts, meeting locations, and enrollment policies.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/classes"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-slate-50 text-xs font-medium text-[var(--navy)] hover:bg-slate-100 transition-colors"
            >
              <GraduationCap className="h-4 w-4 text-slate-500" />
              <span>All Classrooms ({classes.length})</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Program Selector Grid / Tabs */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Select Active Program
          </h2>
          <span className="text-xs text-slate-400">{programs.length} programs active</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {programs.map((program) => {
            const isSelected = program.id === selectedProgramId
            const pMeta = PROGRAM_METADATA[program.name]
            const Icon = pMeta?.icon || Layers

            return (
              <button
                key={program.id}
                type="button"
                onClick={() => setSelectedProgramId(program.id)}
                className={`flex flex-col justify-between text-left p-4 rounded-xl border transition-all ${
                  isSelected
                    ? 'border-emerald-600 bg-white ring-2 ring-emerald-500/20 shadow-md'
                    : 'border-[var(--line)] bg-white hover:border-slate-300 hover:bg-slate-50/50 shadow-sm'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`p-2 rounded-lg ${
                        isSelected ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    {pMeta?.badge && (
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${pMeta.badgeColor}`}
                      >
                        {pMeta.badge}
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--navy)] line-clamp-1">
                      {program.name}
                    </h3>
                    <p className="text-xs font-medium text-emerald-700 mt-0.5 line-clamp-1">
                      {program.age_band || 'All Ages'}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500 line-clamp-2">
                    {program.description}
                  </p>
                </div>

                <div className="mt-4 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-slate-400" />
                    <span className="truncate max-w-[110px]">{program.meeting_location || 'Campus'}</span>
                  </span>
                  <span className="font-semibold text-slate-700">
                    {classes.filter((c) => c.program_id === program.id).length} cohorts
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Program Details View */}
      {activeProgram && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Details & Cohorts */}
          <div className="lg:col-span-2 space-y-6">
            {/* Overview Card */}
            <div className="rounded-xl border border-[var(--line)] bg-white p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-lg bg-emerald-100 text-emerald-800">
                      <ActiveIcon className="h-5 w-5" />
                    </div>
                    <h2 className="text-xl font-bold text-[var(--navy)]">
                      {activeProgram.name}
                    </h2>
                  </div>
                  <p className="text-sm text-[var(--slate)] pt-1">
                    {activeProgram.description}
                  </p>
                </div>
                {meta?.badge && (
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full border ${meta.badgeColor}`}
                  >
                    {meta.badge}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                  <span className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Age Cohort
                  </span>
                  <span className="text-sm font-bold text-[var(--navy)]">
                    {activeProgram.age_band || 'Open enrollment'}
                  </span>
                </div>
                <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                  <span className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Meeting Location
                  </span>
                  <span className="text-sm font-bold text-[var(--navy)] flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>{activeProgram.meeting_location || 'Campus'}</span>
                  </span>
                </div>
                <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                  <span className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Total Learners
                  </span>
                  <span className="text-sm font-bold text-emerald-700">
                    {totalLearnersInProgram} enrolled
                  </span>
                </div>
              </div>
            </div>

            {/* Cohorts & Rosters */}
            <div className="rounded-xl border border-[var(--line)] bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[var(--navy)]">
                    Cohorts & Rosters
                  </h3>
                  <p className="text-xs text-[var(--slate)]">
                    Classrooms and cohorts dedicated to {activeProgram.name}.
                  </p>
                </div>
                {isOperator && (
                  <Button
                    onClick={() => {
                      setCohortError('')
                      setNewCohortName(`${activeProgram.name} Cohort ${programClasses.length + 1}`)
                      setNewCohortGradeNotes(activeProgram.age_band)
                      setIsAddCohortOpen(true)
                    }}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-sm"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add Cohort</span>
                  </Button>
                )}
              </div>

              {programClasses.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-slate-200 p-8 text-center space-y-3">
                  <div className="mx-auto w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                    <Users className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[var(--navy)]">
                      No cohorts assigned yet
                    </p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Create an age cohort or classroom roster specifically for {activeProgram.name}.
                    </p>
                  </div>
                  {isOperator && (
                    <Button
                      onClick={() => {
                        setCohortError('')
                        setNewCohortName(`${activeProgram.name} Cohort 1`)
                        setNewCohortGradeNotes(activeProgram.age_band)
                        setIsAddCohortOpen(true)
                      }}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Add First Cohort
                    </Button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border rounded-xl overflow-hidden">
                  {programClasses.map((c) => {
                    const guide = teachers.find((t) => c.guide_ids?.includes(t.id))
                    const studentCount = c.student_ids?.length || 0

                    return (
                      <div
                        key={c.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[var(--navy)]">
                              {c.name}
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 uppercase">
                              {c.grouping === 'same_age' ? 'Same Age' : 'Mixed Age'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                            {c.grade_notes && (
                              <span className="text-emerald-700 font-medium">
                                {c.grade_notes}
                              </span>
                            )}
                            <span>Guide: {guide?.name || 'Unassigned'}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 self-end sm:self-center">
                          <div className="text-right">
                            <span className="text-sm font-bold text-[var(--navy)]">
                              {studentCount}
                            </span>
                            <span className="text-xs text-slate-400 ml-1">students</span>
                          </div>
                          <Link
                            href="/classes"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-slate-100 transition-colors"
                            title="Open in Classroom Workspace"
                          >
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Col: Program Policies Card */}
          <div className="space-y-6">
            <div className="rounded-xl border border-[var(--line)] bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                <h3 className="text-sm font-bold text-[var(--navy)]">
                  Program Policies & Governance
                </h3>
              </div>

              <div className="space-y-3">
                {/* 1. Caregiver Attendance Policy */}
                <div
                  className={`rounded-xl p-3.5 border transition-all ${
                    activeProgram.name === 'Little Willows'
                      ? 'border-rose-300 bg-rose-50/60 ring-1 ring-rose-200'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <HeartHandshake
                      className={`h-4 w-4 mt-0.5 shrink-0 ${
                        activeProgram.name === 'Little Willows'
                          ? 'text-rose-600'
                          : 'text-slate-500'
                      }`}
                    />
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs font-bold text-[var(--navy)]">
                          Caregiver Attendance Policy
                        </h4>
                        {activeProgram.name === 'Little Willows' && (
                          <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.2 rounded">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Attending caregiver/parent must accompany learner on roster with signed liability waiver (required for Little Willows parent-child cohort).
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2. Camp Deposits Policy */}
                <div
                  className={`rounded-xl p-3.5 border transition-all ${
                    activeProgram.name === 'Summer Camps'
                      ? 'border-orange-300 bg-orange-50/60 ring-1 ring-orange-200'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <CreditCard
                      className={`h-4 w-4 mt-0.5 shrink-0 ${
                        activeProgram.name === 'Summer Camps'
                          ? 'text-orange-600'
                          : 'text-slate-500'
                      }`}
                    />
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs font-bold text-[var(--navy)]">
                          $14 Camp Deposit & Scheduled Balance
                        </h4>
                        {activeProgram.name === 'Summer Camps' && (
                          <span className="text-[10px] font-bold text-orange-700 bg-orange-100 px-1.5 py-0.2 rounded">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Requires $14 non-refundable reservation deposit at checkout with automated scheduled balance invoicing prior to camp session start.
                      </p>
                    </div>
                  </div>
                </div>

                {/* 3. Drop-in Guest Checkout */}
                <div className="rounded-xl p-3.5 border border-slate-200 bg-slate-50/50">
                  <div className="flex items-start gap-2.5">
                    <ShoppingBag className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-[var(--navy)]">
                        1-Page Drop-In Guest Checkout
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Quick public registration link for adult evening workshops, drop-in community guest passes, and seasonal events without full enrollment contract overhead.
                      </p>
                    </div>
                  </div>
                </div>

                {/* 4. Work-Trade Volunteer Credits */}
                <div className="rounded-xl p-3.5 border border-slate-200 bg-slate-50/50">
                  <div className="flex items-start gap-2.5">
                    <Coins className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-[var(--navy)]">
                        Work-Trade Credits & Grant Tiers
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        $10/hour volunteer work-trade credit invoice line items and DEKKO foundation financial aid adjustments applied to monthly tuition ledger.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Cohort Dialog */}
      <Dialog open={isAddCohortOpen} onOpenChange={setIsAddCohortOpen}>
        <DialogContent className="sm:max-w-md">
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
              <div className="rounded-lg bg-rose-50 p-3 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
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
                  className={`p-2.5 rounded-lg border text-xs font-semibold text-center transition-colors ${
                    newCohortGrouping === 'same_age'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Same Age
                </button>
                <button
                  type="button"
                  onClick={() => setNewCohortGrouping('mixed_age')}
                  className={`p-2.5 rounded-lg border text-xs font-semibold text-center transition-colors ${
                    newCohortGrouping === 'mixed_age'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Mixed Age (Multi-Grade)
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
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] font-medium shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="">No Guide (assign later)</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddCohortOpen(false)}
                disabled={creatingCohort}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={creatingCohort}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                {creatingCohort ? 'Creating...' : 'Create Cohort'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
