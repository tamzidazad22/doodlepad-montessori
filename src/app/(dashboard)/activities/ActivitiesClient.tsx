'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  GraduationCap,
  Info,
  Layers,
  Plus,
  Search,
  Tag,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ResourceEditor, ResourceLinks } from '@/components/LearningResources'
import {
  ACTIVITY_AGE_GROUPS,
  ACTIVITY_SUBJECTS,
  STARTER_ACTIVITY_PRESETS,
  extractActivityTags,
} from '@/lib/starter-activities'
import type { LearningActivity, LearningResource } from '@/lib/learning-workflow'
import type { CurriculumPlan } from '@/lib/curriculum'
import type { SchoolClass } from '@/lib/classes'

type Person = { id: string; name?: string; first_name?: string; last_name?: string; status: string }
type Legacy = {
  id: string
  title: string
  description?: string
  objectives?: string[]
  materials?: string[]
  introduction?: string
  main_activity?: string
  homework?: string
}

type WorkspaceData = {
  role: string
  classes: SchoolClass[]
  plans: CurriculumPlan[]
  activities: LearningActivity[]
  students: Person[]
  teachers: Person[]
  lessons: Legacy[]
  courses: Legacy[]
  files: { id: string; name: string }[]
}

type ActivityDraft = {
  id?: string
  version: number
  plan_id: string
  unit_index: number
  title: string
  subject: string
  ageGroup: string
  learningFocus: string
  instructions: string
  goalText: string
  materials: string
  resources: LearningResource[]
  archived: boolean
  legacy_type?: 'lesson' | 'course'
  legacy_id?: string
}

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-xs focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'
const selectClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-xs focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'

export default function ActivitiesClient({ role }: { role: string }) {
  const [data, setData] = useState<WorkspaceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Search and filters
  const [query, setQuery] = useState('')
  const [planFilter, setPlanFilter] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [openActivityId, setOpenActivityId] = useState<string | null>(null)

  // Editor modal/drawer state
  const [editor, setEditor] = useState<ActivityDraft | null>(null)
  const [legacyRef, setLegacyRef] = useState('')
  const [showPresetsBar, setShowPresetsBar] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/learning-workspace', { cache: 'no-store' })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not load activities.')
      setData(body)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load activities.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  async function handleGenerateStarter(presetId?: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/learning-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'starter_pack', presetId }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not generate starter activities.')
      await refresh()
      setNotice(
        presetId
          ? 'Starter activity added! Schedule it on the calendar whenever ready.'
          : 'Starter activity pack generated! 4 foundational activities are ready to schedule.',
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not generate starter activities.')
    } finally {
      setBusy(false)
    }
  }

  function openNewActivity() {
    if (!data?.plans.length) {
      setError('Please create or generate a curriculum plan before adding activities.')
      return
    }
    const defaultPlan = data.plans[0]
    setEditor({
      version: 0,
      plan_id: defaultPlan?.id || '',
      unit_index: 0,
      title: '',
      subject: ACTIVITY_SUBJECTS[0],
      ageGroup: ACTIVITY_AGE_GROUPS[4],
      learningFocus: '',
      instructions: '',
      goalText: defaultPlan?.units[0]?.goals.join('\n') || '',
      materials: '',
      resources: [],
      archived: false,
    })
    setLegacyRef('')
    setError('')
  }

  function openEditActivity(act: LearningActivity) {
    const plan = data?.plans.find((p) => p.id === act.plan_id)
    const { tags, cleanGoals } = extractActivityTags(act, plan?.title)
    setEditor({
      id: act.id,
      version: act.version,
      plan_id: act.plan_id,
      unit_index: act.unit_index ?? 0,
      title: act.title,
      subject: tags.subject,
      ageGroup: tags.ageGroup,
      learningFocus: tags.learningFocus,
      instructions: act.instructions,
      goalText: cleanGoals.join('\n'),
      materials: act.materials,
      resources: act.resources || [],
      archived: act.archived,
      legacy_type: act.legacy_type || undefined,
      legacy_id: act.legacy_id || undefined,
    })
    setLegacyRef('')
    setError('')
  }

  async function handleSaveActivity(e: React.FormEvent) {
    e.preventDefault()
    if (!editor) return
    setBusy(true)
    setError('')
    setNotice('')

    try {
      const userGoals = editor.goalText
        .split('\n')
        .map((g) => g.trim())
        .filter(Boolean)

      // Store structured tags cleanly in goals array so any client can parse them
      const goalsWithTags = [
        `Subject: ${editor.subject}`,
        `Age group: ${editor.ageGroup}`,
        `Learning focus: ${editor.learningFocus || editor.title}`,
        ...userGoals,
      ]

      const payload = {
        action: 'activity',
        id: editor.id,
        version: editor.version,
        plan_id: editor.plan_id,
        unit_index: editor.unit_index,
        title: editor.title.trim(),
        instructions: editor.instructions.trim(),
        goals: goalsWithTags,
        materials: editor.materials.trim(),
        resources: editor.resources,
        archived: editor.archived,
        legacy_id: editor.legacy_id,
        legacy_type: editor.legacy_type,
      }

      const res = await fetch('/api/learning-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not save activity.')

      await refresh()
      setEditor(null)
      setNotice(editor.id ? 'Activity updated successfully.' : 'New activity created! Ready to schedule on calendar.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save activity.')
    } finally {
      setBusy(false)
    }
  }

  // Filtered activities
  const filteredActivities = useMemo(() => {
    if (!data?.activities) return []
    return data.activities.filter((act) => {
      if (!showArchived && act.archived) return false
      if (planFilter && act.plan_id !== planFilter) return false

      const plan = data.plans.find((p) => p.id === act.plan_id)
      const { tags } = extractActivityTags(act, plan?.title)

      if (subjectFilter && tags.subject !== subjectFilter) return false

      if (query.trim()) {
        const q = query.toLowerCase()
        const matchTitle = act.title.toLowerCase().includes(q)
        const matchSubject = tags.subject.toLowerCase().includes(q)
        const matchFocus = tags.learningFocus.toLowerCase().includes(q)
        const matchAge = tags.ageGroup.toLowerCase().includes(q)
        const matchInstructions = act.instructions?.toLowerCase().includes(q)
        const matchGoals = act.goals?.some((g) => g.toLowerCase().includes(q))
        return matchTitle || matchSubject || matchFocus || matchAge || matchInstructions || matchGoals
      }
      return true
    })
  }, [data?.activities, data?.plans, showArchived, planFilter, subjectFilter, query])

  // Extract all subjects present in current activities
  const availableSubjects = useMemo(() => {
    if (!data?.activities) return []
    const set = new Set<string>()
    data.activities.forEach((act) => {
      const plan = data.plans.find((p) => p.id === act.plan_id)
      const { tags } = extractActivityTags(act, plan?.title)
      if (tags.subject) set.add(tags.subject)
    })
    return Array.from(set).sort()
  }, [data?.activities, data?.plans])

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="text-sm font-medium text-slate-500">Loading curriculum activities…</p>
      </div>
    )
  }

  const selectedPlan = data?.plans.find((p) => p.id === editor?.plan_id)
  const totalActivitiesCount = data?.activities.length || 0

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--navy)]">
              Curriculum Activities
            </h1>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {totalActivitiesCount} {totalActivitiesCount === 1 ? 'activity' : 'activities'}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Design and organize WHAT learners experience. Activities connect curriculum units to calendar sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/sessions"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50 transition-colors"
          >
            <Calendar className="h-3.5 w-3.5 text-slate-600" />
            Sessions Calendar →
          </Link>

          <Button
            onClick={openNewActivity}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--navy)] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[var(--navy)]/90"
          >
            <Plus className="h-3.5 w-3.5" />
            New Activity
          </Button>
        </div>
      </div>

      {/* Pedagogical Architecture Guide */}
      <section
        aria-label="Pedagogical Model Guidance"
        className="rounded-2xl border border-blue-200/90 bg-gradient-to-br from-blue-50/70 via-indigo-50/30 to-emerald-50/30 p-4 sm:p-5 text-slate-900 shadow-xs"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-800">
            <Compass className="h-5 w-5" />
          </div>
          <div className="space-y-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Understanding Doodlepad's Microschool Structure
              </h2>
              <p className="text-xs text-slate-700 leading-relaxed">
                In Doodlepad, scheduling flows through four synchronized elements:
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 pt-1">
              <div className="rounded-xl border border-blue-100 bg-white/90 p-2.5 shadow-2xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1">
                  <Users className="h-3 w-3" /> Class
                </span>
                <p className="mt-0.5 text-xs text-slate-600">
                  <strong>WHO is learning:</strong> The cohort, studio, or mixed-age group (e.g. Primary Studio).
                </p>
              </div>
              <div className="rounded-xl border border-blue-100 bg-white/90 p-2.5 shadow-2xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1">
                  <GraduationCap className="h-3 w-3" /> Guide
                </span>
                <p className="mt-0.5 text-xs text-slate-600">
                  <strong>WHO facilitates:</strong> The lead guide, teacher, or mentor guiding the experience.
                </p>
              </div>
              <div className="rounded-xl border border-blue-100 bg-white/90 p-2.5 shadow-2xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1">
                  <BookOpen className="h-3 w-3" /> Activity
                </span>
                <p className="mt-0.5 text-xs text-slate-600">
                  <strong>WHAT is experienced:</strong> The hands-on curriculum block, goals, and materials.
                </p>
              </div>
              <div className="rounded-xl border border-blue-100 bg-white/90 p-2.5 shadow-2xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Session
                </span>
                <p className="mt-0.5 text-xs text-slate-600">
                  <strong>WHEN on schedule:</strong> The timetable event uniting Class + Guide + Activity.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Notifications & Error alerts */}
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-[var(--emerald-dark)] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--emerald)]" />
          {notice}
        </div>
      )}

      {/* Quick 1-Click Starter Presets Generator */}
      {totalActivitiesCount === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/50 p-6 md:p-8 text-center space-y-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
            <BookOpen className="h-6 w-6" />
          </div>
          <div className="max-w-xl mx-auto space-y-1.5">
            <h3 className="text-lg font-bold text-slate-900">
              No Activities Created Yet
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Before scheduling sessions on the calendar, add learning activities for your guides. You can generate our 1-click starter pack or add foundational presets below:
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <Button
              disabled={busy}
              onClick={() => void handleGenerateStarter()}
              className="rounded-xl bg-[var(--navy)] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[var(--navy)]/90 disabled:opacity-60"
            >
              {busy ? 'Generating starter pack…' : 'Generate Starter Activity Pack (All 4 Presets)'}
            </Button>
            <Button
              variant="outline"
              onClick={openNewActivity}
              className="rounded-xl border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
            >
              Create custom activity
            </Button>
          </div>

          <div className="pt-4 max-w-4xl mx-auto">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Included in the 1-Click Starter Activity Pack:
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-left">
              {STARTER_ACTIVITY_PRESETS.map((preset) => (
                <div
                  key={preset.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs flex flex-col justify-between"
                >
                  <div className="space-y-1">
                    <span className="inline-block rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                      {preset.subject}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 leading-snug">
                      {preset.title}
                    </h4>
                    <p className="text-xs text-slate-500 line-clamp-2">
                      {preset.instructions}
                    </p>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                    <span className="text-[11px] text-slate-400 truncate">
                      {preset.ageGroup}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleGenerateStarter(preset.id)}
                      className="rounded-lg bg-[var(--emerald-tint)] px-2 py-1 text-xs font-bold text-[var(--emerald-dark)] hover:bg-[var(--emerald)] hover:text-white transition-colors disabled:opacity-60"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowPresetsBar(!showPresetsBar)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900"
            >
              {showPresetsBar ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              {showPresetsBar ? 'Hide Starter Activity Presets' : '+ Explore 1-Click Starter Activity Presets'}
            </button>
          </div>

          {showPresetsBar && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-blue-950 uppercase tracking-wide">
                  Quick Starter Activity Presets
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGenerateStarter()}
                  className="rounded-lg bg-[var(--navy)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--navy)]/90 disabled:opacity-60"
                >
                  Add All 4 Starter Presets
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {STARTER_ACTIVITY_PRESETS.map((preset) => (
                  <div
                    key={preset.id}
                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex flex-col justify-between"
                  >
                    <div>
                      <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                        {preset.subject}
                      </span>
                      <h4 className="mt-1 text-xs font-bold text-slate-900">
                        {preset.title}
                      </h4>
                      <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                        {preset.learningFocus}
                      </p>
                    </div>
                    <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-[10px] text-slate-400">
                        {preset.ageGroup}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleGenerateStarter(preset.id)}
                        className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800 hover:bg-emerald-600 hover:text-white transition-colors"
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search, Filter and Controls Toolbar */}
      {totalActivitiesCount > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search activities by title, tag, or focus"
              placeholder="Search by title, subject, focus, or age…"
              className="pl-9 text-sm"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {availableSubjects.length > 0 && (
            <select
              aria-label="Filter by Subject"
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
            >
              <option value="">All Subjects</option>
              {availableSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}

          {data && data.plans.length > 1 && (
            <select
              aria-label="Filter by Curriculum Plan"
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
            >
              <option value="">All Curriculum Plans</option>
              {data.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          )}

          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Show archived
          </label>
        </div>
      )}

      {/* Editor Modal / Drawer */}
      {editor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl my-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editor.id ? 'Edit Curriculum Activity' : 'Create New Curriculum Activity'}
                </h2>
                <p className="text-xs text-slate-500">
                  Define the subject, target age, pedagogical focus, instructions, and materials.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveActivity} className="space-y-4">
              {/* Curriculum Plan & Unit */}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">
                  Curriculum Plan *
                  <select
                    required
                    className={selectClass}
                    value={editor.plan_id}
                    onChange={(e) => {
                      const p = data?.plans.find((plan) => plan.id === e.target.value)
                      setEditor({
                        ...editor,
                        plan_id: e.target.value,
                        unit_index: 0,
                        goalText: p?.units[0]?.goals.join('\n') || '',
                      })
                    }}
                  >
                    <option value="">Select a curriculum plan</option>
                    {data?.plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Curriculum Unit *
                  <select
                    required
                    className={selectClass}
                    value={editor.unit_index}
                    onChange={(e) => {
                      const idx = Number(e.target.value)
                      setEditor({
                        ...editor,
                        unit_index: idx,
                        goalText: selectedPlan?.units[idx]?.goals.join('\n') || editor.goalText,
                      })
                    }}
                  >
                    {selectedPlan?.units.map((u, i) => (
                      <option key={i} value={i}>
                        {i + 1}. {u.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Title */}
              <label className="block text-xs font-bold text-slate-700">
                Activity Title *
                <Input
                  required
                  maxLength={160}
                  placeholder='e.g., "Montessori Practical Life: Pouring & Spooning" or "Botany: Seed Germination"'
                  className="mt-1"
                  value={editor.title}
                  onChange={(e) => setEditor({ ...editor, title: e.target.value })}
                />
              </label>

              {/* Clarified Terminology & Tags: Subject, Age Group, Learning Focus */}
              <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Tag className="h-3.5 w-3.5 text-blue-600" />
                  Activity Tags & Pedagogical Categorization
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Subject / Domain *
                    <select
                      className={selectClass}
                      value={editor.subject}
                      onChange={(e) => setEditor({ ...editor, subject: e.target.value })}
                    >
                      {ACTIVITY_SUBJECTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs font-semibold text-slate-700">
                    Target Age Group *
                    <select
                      className={selectClass}
                      value={editor.ageGroup}
                      onChange={(e) => setEditor({ ...editor, ageGroup: e.target.value })}
                    >
                      {ACTIVITY_AGE_GROUPS.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block text-xs font-semibold text-slate-700">
                  Learning Focus / Pedagogical Core
                  <Input
                    maxLength={140}
                    placeholder='e.g., "Fine Motor Precision, Sensory Refinement, and Independence"'
                    className="mt-1 text-xs"
                    value={editor.learningFocus}
                    onChange={(e) => setEditor({ ...editor, learningFocus: e.target.value })}
                  />
                  <span className="mt-0.5 block text-[11px] text-slate-500">
                    Highlights the main developmental outcome or skill targeted in this activity.
                  </span>
                </label>
              </div>

              {/* Student Instructions */}
              <label className="block text-xs font-bold text-slate-700">
                Instructions & Lesson Flow *
                <Textarea
                  required
                  maxLength={100000}
                  rows={4}
                  placeholder="Step-by-step guidance for the guide and learners, invitation prompt, work cycle guidelines, and wrap-up."
                  className="mt-1 font-mono text-xs"
                  value={editor.instructions}
                  onChange={(e) => setEditor({ ...editor, instructions: e.target.value })}
                />
              </label>

              {/* Learning Goals */}
              <label className="block text-xs font-bold text-slate-700">
                Learning Goals & Milestones (one per line)
                <Textarea
                  maxLength={50000}
                  rows={3}
                  placeholder="Master pincer grasp and bilateral hand control&#10;Articulate observations with descriptive vocabulary"
                  className="mt-1 text-xs"
                  value={editor.goalText}
                  onChange={(e) => setEditor({ ...editor, goalText: e.target.value })}
                />
              </label>

              {/* Materials */}
              <label className="block text-xs font-bold text-slate-700">
                Materials & Equipment
                <Textarea
                  maxLength={5000}
                  rows={2}
                  placeholder="Tray, ceramic pouring pitcher, small glass, dried lentils, sponge"
                  className="mt-1 text-xs"
                  value={editor.materials}
                  onChange={(e) => setEditor({ ...editor, materials: e.target.value })}
                />
              </label>

              {/* Resources */}
              <ResourceEditor
                items={editor.resources}
                onChange={(resources) => setEditor({ ...editor, resources })}
                files={data?.files || []}
              />

              {/* Archived toggle */}
              {editor.id && (
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={editor.archived}
                    onChange={(e) => setEditor({ ...editor, archived: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Archive this activity (hides from new session dropdowns)
                </label>
              )}

              {/* Form buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditor(null)}
                  disabled={busy}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={busy}
                  className="bg-[var(--navy)] text-white hover:bg-[var(--navy)]/90"
                >
                  {busy ? 'Saving activity…' : editor.id ? 'Save Changes' : 'Create Activity'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Activity Cards List */}
      <div className="space-y-3">
        {filteredActivities.length === 0 && totalActivitiesCount > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm font-medium text-slate-600">No activities match your current search and filters.</p>
            <Button
              variant="outline"
              className="mt-3 text-xs"
              onClick={() => {
                setQuery('')
                setSubjectFilter('')
                setPlanFilter('')
              }}
            >
              Clear filters
            </Button>
          </div>
        )}

        {filteredActivities.map((act) => {
          const plan = data?.plans.find((p) => p.id === act.plan_id)
          const { tags, cleanGoals } = extractActivityTags(act, plan?.title)
          const isOpen = openActivityId === act.id

          return (
            <article
              key={act.id}
              className={`rounded-2xl border transition-all ${
                act.archived
                  ? 'border-slate-200 bg-slate-50/60 opacity-75'
                  : 'border-slate-200 bg-white shadow-2xs hover:border-slate-300 hover:shadow-xs'
              } p-4 sm:p-5 space-y-3`}
            >
              {/* Header Row */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1 min-w-[260px]">
                  {/* Tag Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800">
                      <Tag className="h-3 w-3" />
                      {tags.subject}
                    </span>

                    <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800">
                      <Users className="h-3 w-3" />
                      {tags.ageGroup}
                    </span>

                    {tags.learningFocus && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 truncate max-w-xs">
                        <Compass className="h-3 w-3" />
                        {tags.learningFocus}
                      </span>
                    )}

                    {act.archived && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                        Archived
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug">
                    {act.title}
                  </h3>

                  <p className="text-xs text-slate-500">
                    {plan?.title || 'Core Curriculum'} · {act.unit_title}
                  </p>
                </div>

                {/* Primary Actions: Schedule on Calendar & Edit */}
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/sessions?scheduleActivity=${act.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--navy)] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--navy)]/90 transition-all hover:gap-2"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Schedule this activity on calendar →
                  </Link>

                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-xl text-xs font-semibold text-slate-700"
                    onClick={() => openEditActivity(act)}
                  >
                    Edit
                  </Button>
                </div>
              </div>

              {/* Goals & Materials Snapshot */}
              <div className="grid gap-2 sm:grid-cols-2 pt-1 border-t border-slate-100 text-xs text-slate-600">
                <div>
                  <span className="font-semibold text-slate-700">Learning Goals: </span>
                  {cleanGoals.length > 0 ? (
                    <span>{cleanGoals.slice(0, 2).join(' · ')}{cleanGoals.length > 2 ? ` (+${cleanGoals.length - 2} more)` : ''}</span>
                  ) : (
                    <span className="italic text-slate-400">Goals aligned with unit outcomes</span>
                  )}
                </div>

                {act.materials && (
                  <div>
                    <span className="font-semibold text-slate-700">Materials: </span>
                    <span className="truncate">{act.materials}</span>
                  </div>
                )}
              </div>

              {/* Expandable Details Button */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setOpenActivityId(isOpen ? null : act.id)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                  {isOpen ? 'Hide instructions & resources' : 'View full instructions & resources'}
                </button>
              </div>

              {/* Expanded Panel */}
              {isOpen && (
                <div className="rounded-xl bg-slate-50/80 p-4 space-y-3 border border-slate-200/80 text-xs">
                  {act.instructions?.trim() && (
                    <div>
                      <p className="font-bold uppercase tracking-wider text-slate-500 text-[10px]">
                        Student & Guide Instructions
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-slate-700 leading-relaxed font-sans text-xs">
                        {act.instructions}
                      </p>
                    </div>
                  )}

                  {cleanGoals.length > 0 && (
                    <div>
                      <p className="font-bold uppercase tracking-wider text-slate-500 text-[10px]">
                        Targeted Milestones
                      </p>
                      <ul className="mt-1 list-disc list-inside space-y-0.5 text-slate-700">
                        {cleanGoals.map((g, idx) => (
                          <li key={idx}>{g}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {act.resources && act.resources.length > 0 && (
                    <div>
                      <p className="font-bold uppercase tracking-wider text-slate-500 text-[10px] mb-1">
                        Attached Resources
                      </p>
                      <ResourceLinks items={act.resources} />
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-200 flex justify-end">
                    <Link
                      href={`/sessions?scheduleActivity=${act.id}`}
                      className="text-xs font-bold text-[var(--navy)] hover:underline inline-flex items-center gap-1"
                    >
                      Ready to schedule this activity? Open Sessions Calendar →
                    </Link>
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </div>
    </div>
  )
}
