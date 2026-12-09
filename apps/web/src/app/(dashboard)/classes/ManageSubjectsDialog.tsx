'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Search,
  BookOpen,
  Check,
  Plus,
  ExternalLink,
  Trash2,
  Calendar,
  Clock,
  User,
  Pencil,
  X,
} from 'lucide-react'
import type { CurriculumPlan, Subject } from '@/lib/curriculum'
import {
  formatCadenceBadge,
  type CustomSubject,
  type SessionCadence,
  type DayOfWeek,
  type ClassPerson,
} from '@/lib/classes'

const COLOR_OPTIONS = [
  { label: 'Emerald', bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300', dot: 'bg-emerald-500' },
  { label: 'Blue', bg: 'bg-blue-100', text: 'text-blue-800', border: 'border-blue-300', dot: 'bg-blue-500' },
  { label: 'Purple', bg: 'bg-purple-100', text: 'text-purple-800', border: 'border-purple-300', dot: 'bg-purple-500' },
  { label: 'Amber', bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300', dot: 'bg-amber-500' },
  { label: 'Rose', bg: 'bg-rose-100', text: 'text-rose-800', border: 'border-rose-300', dot: 'bg-rose-500' },
  { label: 'Navy', bg: 'bg-slate-100', text: 'text-slate-800', border: 'border-slate-300', dot: 'bg-slate-700' },
]

const CADENCE_PRESETS: {
  id: SessionCadence
  label: string
  sublabel: string
  defaultSessions: number
  defaultDays: DayOfWeek[]
}[] = [
  {
    id: 'once_weekly',
    label: 'Once a week',
    sublabel: '1 session',
    defaultSessions: 1,
    defaultDays: ['monday'],
  },
  {
    id: 'twice_weekly',
    label: 'Twice a week',
    sublabel: '2 sessions',
    defaultSessions: 2,
    defaultDays: ['tuesday', 'thursday'],
  },
  {
    id: 'three_times_weekly',
    label: '3x a week',
    sublabel: '3 sessions',
    defaultSessions: 3,
    defaultDays: ['monday', 'wednesday', 'friday'],
  },
  {
    id: 'daily',
    label: 'Daily (Mon–Fri)',
    sublabel: '5 sessions',
    defaultSessions: 5,
    defaultDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
  },
  {
    id: 'custom',
    label: 'Custom',
    sublabel: 'Flexible count',
    defaultSessions: 2,
    defaultDays: ['monday', 'wednesday'],
  },
]

const DAYS_OF_WEEK: { id: DayOfWeek; label: string }[] = [
  { id: 'monday', label: 'Mon' },
  { id: 'tuesday', label: 'Tue' },
  { id: 'wednesday', label: 'Wed' },
  { id: 'thursday', label: 'Thu' },
  { id: 'friday', label: 'Fri' },
]

const DURATION_PRESETS = [30, 45, 60, 90]

const COMMON_SUBJECT_SUGGESTIONS = [
  'Mathematics',
  'Practical Life',
  'Studio Art',
  'Science',
  'Language Arts',
  'Nature Study',
]

interface ManageSubjectsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  assignedPlanIds: string[]
  plans: CurriculumPlan[]
  subjects: Subject[]
  onTogglePlan: (planId: string) => void
  customSubjects?: CustomSubject[]
  onAddCustomSubject?: (subject: CustomSubject) => void
  onUpdateCustomSubject?: (subject: CustomSubject) => void
  onRemoveCustomSubject?: (subjectId: string) => void
  onSubjectCreated?: (subject: Subject, plan?: CurriculumPlan) => void
  assignedTeachers?: ClassPerson[]
  onGenerateSchedule?: () => Promise<void>
  generatingSchedule?: boolean
}

export default function ManageSubjectsDialog({
  open,
  onOpenChange,
  assignedPlanIds,
  plans,
  subjects,
  onTogglePlan,
  customSubjects = [],
  onAddCustomSubject,
  onUpdateCustomSubject,
  onRemoveCustomSubject,
  assignedTeachers = [],
  onGenerateSchedule,
  generatingSchedule = false,
}: ManageSubjectsDialogProps) {
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'all' | 'custom' | 'curriculum'>('all')

  // Subject and cadence builder state
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null)
  const [subjectName, setSubjectName] = useState('')
  const [selectedColor, setSelectedColor] = useState('emerald')
  const [cadence, setCadence] = useState<SessionCadence>('twice_weekly')
  const [sessionsPerWeek, setSessionsPerWeek] = useState<number>(2)
  const [preferredDays, setPreferredDays] = useState<DayOfWeek[]>(['tuesday', 'thursday'])
  const [defaultTime, setDefaultTime] = useState('09:00')
  const [durationMinutes, setDurationMinutes] = useState<number>(45)
  const [guideId, setGuideId] = useState('')

  const handleSelectCadence = (presetId: SessionCadence) => {
    setCadence(presetId)
    const preset = CADENCE_PRESETS.find((p) => p.id === presetId)
    if (preset && presetId !== 'custom') {
      setSessionsPerWeek(preset.defaultSessions)
      setPreferredDays(preset.defaultDays)
    }
  }

  const handleToggleDay = (day: DayOfWeek) => {
    let updated: DayOfWeek[]
    if (preferredDays.includes(day)) {
      updated = preferredDays.filter((d) => d !== day)
    } else {
      updated = [...preferredDays, day]
    }
    setPreferredDays(updated)
    if (cadence === 'custom' || updated.length !== sessionsPerWeek) {
      setSessionsPerWeek(updated.length > 0 ? updated.length : 1)
    }
  }

  const handleResetForm = () => {
    setEditingSubjectId(null)
    setSubjectName('')
    setSelectedColor('emerald')
    setCadence('twice_weekly')
    setSessionsPerWeek(2)
    setPreferredDays(['tuesday', 'thursday'])
    setDefaultTime('09:00')
    setDurationMinutes(45)
    setGuideId('')
  }

  const handleStartEdit = (sub: CustomSubject) => {
    setEditingSubjectId(sub.id)
    setSubjectName(sub.name)
    setSelectedColor(sub.color || 'emerald')
    setCadence(sub.cadence || 'twice_weekly')
    setSessionsPerWeek(sub.sessions_per_week || 2)
    setPreferredDays(sub.preferred_days && sub.preferred_days.length > 0 ? sub.preferred_days : ['tuesday', 'thursday'])
    setDefaultTime(sub.default_time || '09:00')
    setDurationMinutes(sub.duration_minutes || 45)
    setGuideId(sub.guide_id || '')
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const name = subjectName.trim()
    if (!name) return

    const subjectPayload: CustomSubject = {
      id: editingSubjectId || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `subj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
      name,
      color: selectedColor,
      cadence,
      sessions_per_week: sessionsPerWeek,
      preferred_days: preferredDays.length > 0 ? preferredDays : undefined,
      default_time: defaultTime || '09:00',
      duration_minutes: durationMinutes,
      guide_id: guideId || undefined,
    }

    if (editingSubjectId) {
      if (onUpdateCustomSubject) {
        onUpdateCustomSubject(subjectPayload)
      } else {
        onAddCustomSubject?.(subjectPayload)
      }
    } else {
      onAddCustomSubject?.(subjectPayload)
    }

    handleResetForm()
  }

  const filteredPlans = plans.filter((plan) => {
    const sName = subjects.find((s) => s.id === plan.subject_id)?.name || ''
    const term = search.toLowerCase()
    return (
      plan.title.toLowerCase().includes(term) ||
      sName.toLowerCase().includes(term) ||
      (plan.source_name && plan.source_name.toLowerCase().includes(term))
    )
  })

  const filteredCustomSubjects = customSubjects.filter((s) =>
    s.name.toLowerCase().includes(search.toLowerCase()),
  )

  const totalSubjectsCount = customSubjects.length + assignedPlanIds.length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] flex flex-col p-6 overflow-hidden">
        <DialogHeader className="shrink-0 pb-1">
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-[var(--navy)]">
            <BookOpen className="h-5 w-5 text-emerald-600" />
            Class Subjects & Session Cadence
          </DialogTitle>
          <p className="text-xs text-slate-500">
            Define subjects and meeting frequencies for this class, or assign standard curriculum outlines.
          </p>
        </DialogHeader>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto min-h-0 space-y-4 pr-1">
          {/* Step 1 & Step 2 Subject Creator / Editor */}
          <div className="rounded-xl border border-[var(--line)] bg-slate-50/80 p-4 space-y-3.5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--navy)] flex items-center gap-1.5">
                {editingSubjectId ? (
                  <Pencil className="h-3.5 w-3.5 text-blue-600" />
                ) : (
                  <Plus className="h-3.5 w-3.5 text-emerald-600" />
                )}
                {editingSubjectId ? `Edit Subject & Cadence: ${subjectName || 'Selected Subject'}` : 'Add Subject to Class'}
              </span>
              {editingSubjectId ? (
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 underline font-medium"
                >
                  <X className="h-3 w-3" />
                  Cancel editing
                </button>
              ) : (
                <span className="text-[11px] text-slate-400">Independent class subject</span>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Step 1: Subject Name & Color Badge */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Step 1: Subject Name & Badge
                  </span>
                  {!editingSubjectId && !subjectName && (
                    <span className="text-[10px] text-slate-400">Click a popular subject or type any name</span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Input
                    placeholder="e.g. Mathematics, Practical Life, Studio Art, Science..."
                    value={subjectName}
                    onChange={(e) => setSubjectName(e.target.value)}
                    maxLength={100}
                    className="text-xs bg-white h-9"
                  />

                  {/* Suggestion pills */}
                  {!editingSubjectId && !subjectName && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10px] font-medium text-slate-400">Suggestions:</span>
                      {COMMON_SUBJECT_SUGGESTIONS.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => setSubjectName(suggestion)}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600 hover:border-emerald-400 hover:text-emerald-700 transition-colors"
                        >
                          + {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Color Tag Picker */}
                <div className="flex items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-slate-500 mr-1 font-medium">Badge:</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {COLOR_OPTIONS.map((c) => {
                      const isSelected = selectedColor === c.label.toLowerCase()
                      return (
                        <button
                          key={c.label}
                          type="button"
                          onClick={() => setSelectedColor(c.label.toLowerCase())}
                          className={`h-5 px-2 rounded-full text-[10px] font-medium transition-all flex items-center gap-1 border ${c.border} ${c.bg} ${c.text} ${
                            isSelected ? 'ring-2 ring-[var(--navy)] ring-offset-1 font-bold shadow-xs' : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
                          {c.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* Step 2: Session Requirements Prompt */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Step 2: Session Requirements Prompt
                </span>

                {/* Header Prompt */}
                <div className="rounded-lg bg-emerald-50/90 border border-emerald-200 p-2.5">
                  <p className="text-xs font-semibold text-emerald-950">
                    How often does this class meet for {subjectName.trim() ? `"${subjectName.trim()}"` : 'this subject'}?
                  </p>
                  <p className="text-[11px] text-emerald-700 mt-0.5">
                    Configure weekly frequency, preferred meeting days, timing, and lead guide.
                  </p>
                </div>

                {/* Quick Cadence selector buttons */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-[var(--navy)] block">
                    Cadence Selector
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    {CADENCE_PRESETS.map((preset) => {
                      const isSelected = cadence === preset.id
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectCadence(preset.id)}
                          className={`flex flex-col items-center justify-center p-2 rounded-lg border text-center transition-all ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-600 text-white font-semibold shadow-xs'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100/80'
                          }`}
                        >
                          <span className="text-xs">{preset.label}</span>
                          <span className={`text-[10px] ${isSelected ? 'text-emerald-100' : 'text-slate-400'}`}>
                            {preset.sublabel}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Custom numeric input if cadence === 'custom' */}
                {cadence === 'custom' && (
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200">
                    <span className="text-xs font-medium text-slate-700">
                      Required sessions per week:
                    </span>
                    <Input
                      type="number"
                      min={1}
                      max={14}
                      value={sessionsPerWeek}
                      onChange={(e) => setSessionsPerWeek(Math.max(1, Math.min(14, parseInt(e.target.value, 10) || 1)))}
                      className="w-20 text-xs h-7 bg-white"
                    />
                    <span className="text-[11px] text-slate-500">sessions / week</span>
                  </div>
                )}

                {/* Day of Week toggle chips */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[var(--navy)] flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-slate-500" />
                      Meeting Days
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {preferredDays.length} day(s) selected
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {DAYS_OF_WEEK.map((day) => {
                      const isSelected = preferredDays.includes(day.id)
                      return (
                        <button
                          key={day.id}
                          type="button"
                          onClick={() => handleToggleDay(day.id)}
                          className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium border transition-colors flex items-center justify-center gap-1 ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-800 font-bold border-emerald-300 ring-1 ring-emerald-500'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3 text-emerald-600" />}
                          {day.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Time & Duration inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--navy)] flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-500" />
                      Start Time
                    </span>
                    <Input
                      type="time"
                      value={defaultTime}
                      onChange={(e) => setDefaultTime(e.target.value)}
                      className="text-xs bg-white h-8"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--navy)]">
                      <span>Duration</span>
                      <span className="text-[10px] text-slate-400 font-normal">{durationMinutes} min</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {DURATION_PRESETS.map((dur) => (
                        <button
                          key={dur}
                          type="button"
                          onClick={() => setDurationMinutes(dur)}
                          className={`flex-1 text-[11px] py-1 rounded border transition-colors ${
                            durationMinutes === dur
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-bold'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {dur}m
                        </button>
                      ))}
                      <Input
                        type="number"
                        min={5}
                        max={300}
                        step={5}
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(Math.max(5, Math.min(300, parseInt(e.target.value, 10) || 45)))}
                        className="w-14 text-xs h-7 bg-white text-center px-1"
                        title="Custom minutes"
                      />
                    </div>
                  </div>
                </div>

                {/* Optional Guide selector */}
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-[var(--navy)] flex items-center gap-1">
                    <User className="h-3.5 w-3.5 text-slate-500" />
                    Lead Guide / Teacher (Optional)
                  </span>
                  <select
                    value={guideId}
                    onChange={(e) => setGuideId(e.target.value)}
                    className="w-full text-xs rounded-lg border border-[var(--line)] bg-white px-2.5 py-1.5 text-[var(--navy)] focus:outline-none focus:ring-1 focus:ring-[var(--navy)]"
                  >
                    <option value="">Unassigned (Any class teacher)</option>
                    {(assignedTeachers || []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} {t.gradeLevel ? `(${t.gradeLevel})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Save button */}
                <div className="pt-1 flex items-center gap-2">
                  <Button
                    type="submit"
                    disabled={!subjectName.trim()}
                    className="flex-1 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs font-semibold py-2 h-9 flex items-center justify-center gap-1.5"
                  >
                    <Check className="h-4 w-4" />
                    {editingSubjectId ? 'Update Subject Cadence' : 'Assign Subject & Set Cadence'}
                  </Button>
                  {editingSubjectId && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleResetForm}
                      className="text-xs h-9 px-3 border-slate-300 text-slate-700"
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </div>
            </form>
          </div>

          {/* Filter bar & search */}
          <div className="flex items-center gap-2 pt-1">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                placeholder="Filter subjects..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 text-xs h-8"
              />
            </div>
            <div className="flex rounded-lg border border-[var(--line)] bg-slate-100 p-0.5 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  activeTab === 'all' ? 'bg-white text-[var(--navy)] shadow-xs' : 'text-slate-600'
                }`}
              >
                All ({totalSubjectsCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('custom')}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  activeTab === 'custom' ? 'bg-white text-[var(--navy)] shadow-xs' : 'text-slate-600'
                }`}
              >
                Custom ({customSubjects.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('curriculum')}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  activeTab === 'curriculum' ? 'bg-white text-[var(--navy)] shadow-xs' : 'text-slate-600'
                }`}
              >
                Curriculum ({assignedPlanIds.length})
              </button>
            </div>
          </div>

          {/* Subjects List */}
          <div className="space-y-3">
            {/* Section: Custom Class Subjects */}
            {(activeTab === 'all' || activeTab === 'custom') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-1">
                  <span>Class Subjects ({customSubjects.length})</span>
                  <span className="text-[10px] font-normal text-slate-400">Configured with weekly cadence</span>
                </div>

                {filteredCustomSubjects.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                    {customSubjects.length === 0
                      ? 'No custom subjects added yet. Fill in Step 1 and Step 2 above to assign your first subject.'
                      : 'No custom subjects match your filter.'}
                  </div>
                ) : (
                  <div className="grid gap-2">
                    {filteredCustomSubjects.map((sub) => {
                      const colorStyle =
                        COLOR_OPTIONS.find((c) => c.label.toLowerCase() === (sub.color || '').toLowerCase()) ||
                        COLOR_OPTIONS[0]
                      const cadenceText = formatCadenceBadge(sub)
                      const isCurrentlyEditing = editingSubjectId === sub.id
                      const assignedGuide = assignedTeachers?.find((t) => t.id === sub.guide_id)

                      return (
                        <div
                          key={sub.id}
                          className={`rounded-xl border p-3 text-xs transition-all space-y-2 ${
                            isCurrentlyEditing
                              ? 'border-emerald-500 bg-emerald-50/40 ring-1 ring-emerald-500'
                              : 'border-[var(--line)] bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${colorStyle.dot}`} />
                              <span className="font-bold text-sm text-[var(--navy)] truncate">{sub.name}</span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${colorStyle.bg} ${colorStyle.text} ${colorStyle.border}`}
                              >
                                {colorStyle.label}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(sub)}
                                className="px-2 py-1 text-slate-600 hover:text-[var(--navy)] hover:bg-slate-100 rounded-md transition-colors flex items-center gap-1 text-[11px] font-medium border border-slate-200"
                                title="Edit cadence and settings"
                                aria-label={`Edit ${sub.name}`}
                              >
                                <Pencil className="h-3 w-3" />
                                <span>Edit Cadence</span>
                              </button>
                              {onRemoveCustomSubject && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveCustomSubject(sub.id)}
                                  className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                  title="Remove subject from this class"
                                  aria-label={`Remove subject ${sub.name}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Cadence badge display */}
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium text-[11px]">
                              <Calendar className="h-3 w-3 text-emerald-600 shrink-0" />
                              <span>{cadenceText}</span>
                            </div>

                            {assignedGuide && (
                              <div className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-[11px]">
                                <User className="h-3 w-3 text-slate-500 shrink-0" />
                                <span>Guide: {assignedGuide.name}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Section: Assigned / Available Curriculum Plans */}
            {(activeTab === 'all' || activeTab === 'curriculum') && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-1">
                  <span>Curriculum Outlines ({filteredPlans.length})</span>
                  <Link
                    href="/curriculum"
                    className="text-[10px] text-emerald-700 hover:underline flex items-center gap-1 font-medium"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Curriculum Studio
                  </Link>
                </div>

                {filteredPlans.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 space-y-1">
                    <p className="font-medium text-slate-700">No curriculum outlines available.</p>
                    <p className="text-[11px] text-slate-400">
                      You can operate classes completely with custom subjects, or create shared curriculum in Curriculum Studio.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {filteredPlans.map((plan) => {
                      const isAssigned = assignedPlanIds.includes(plan.id)
                      const planSubjectName =
                        subjects.find((s) => s.id === plan.subject_id)?.name || plan.title

                      return (
                        <div
                          key={plan.id}
                          onClick={() => onTogglePlan(plan.id)}
                          className={`flex cursor-pointer items-start justify-between rounded-lg p-2.5 transition-colors border ${
                            isAssigned
                              ? 'border-emerald-300 bg-emerald-50/70'
                              : 'border-[var(--line)] bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <div
                              className={`mt-0.5 flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                                isAssigned
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isAssigned && <Check className="h-3 w-3 stroke-[3]" />}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-xs text-[var(--navy)]">
                                  {planSubjectName}
                                </span>
                                {plan.title !== planSubjectName && (
                                  <span className="text-[11px] text-slate-500">· {plan.title}</span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500">
                                {plan.units?.length || 0} unit(s)
                                {plan.source_name && ` · ${plan.source_name}`}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                              isAssigned
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {isAssigned ? 'Assigned' : 'Available'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-[var(--line)] mt-1">
          <span className="text-xs text-slate-500">
            {customSubjects.length} custom subject(s) · {assignedPlanIds.length} curriculum plan(s)
          </span>
          <div className="flex items-center gap-2">
            {onGenerateSchedule && customSubjects.some((s) => s.preferred_days?.length && s.default_time) && (
              <Button
                type="button"
                variant="outline"
                disabled={generatingSchedule}
                onClick={onGenerateSchedule}
                className="text-xs flex items-center gap-1.5 border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-semibold"
              >
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                {generatingSchedule ? 'Generating sessions...' : 'Generate weekly sessions on calendar'}
              </Button>
            )}
            <Button
              type="button"
              onClick={() => onOpenChange(false)}
              className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
            >
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
