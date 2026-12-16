'use client'

import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  GraduationCap,
  Plus,
  Trash2,
  Users,
  AlertCircle,
} from 'lucide-react'
import {
  formatClassSectionName,
  type SchoolClass,
  type ClassPerson,
  type Program,
  STANDARD_COHORT_GROUPS,
  ALL_COHORT_PRESETS,
} from '@/lib/classes'

interface ClassEntry {
  id: string
  name: string
  guideIds: string[]
}

interface CreateGradeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  availableGrades: string[]
  teachers: ClassPerson[]
  programs?: Program[]
  multiProgramEnabled?: boolean
  onCreated: (newClasses: SchoolClass[]) => void
}

export default function CreateGradeDialog({
  open,
  onOpenChange,
  availableGrades,
  teachers,
  programs = [],
  multiProgramEnabled = false,
  onCreated,
}: CreateGradeDialogProps) {
  const [gradeName, setGradeName] = useState('')
  const [isCustom, setIsCustom] = useState(false)
  const [grouping, setGrouping] = useState<'same_age' | 'mixed_age'>('same_age')
  const [programId, setProgramId] = useState<string>('')
  const defaultTeacherId = teachers.length === 1 ? teachers[0].id : ''
  const [classes, setClasses] = useState<ClassEntry[]>([
    { id: '1', name: 'Class A', guideIds: defaultTeacherId ? [defaultTeacherId] : [] },
  ])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const presetLabels = new Set(ALL_COHORT_PRESETS.map((p) => p.label.toLowerCase()))
  const customSchoolGrades = availableGrades.filter(
    (g) => g.trim() && !presetLabels.has(g.toLowerCase()),
  )

  const handleAddClass = () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    const nextIndex = classes.length
    const suggestedLetter = letters[nextIndex] || String(nextIndex + 1)
    const suggestedName = `Class ${suggestedLetter}`

    setClasses((prev) => [
      ...prev,
      {
        id: String(Date.now() + Math.random()),
        name: suggestedName,
        guideIds: defaultTeacherId ? [defaultTeacherId] : [],
      },
    ])
  }

  const handleRemoveClass = (index: number) => {
    if (classes.length <= 1) return
    setClasses((prev) => prev.filter((_, i) => i !== index))
  }

  const handleUpdateClassName = (index: number, name: string) => {
    setClasses((prev) =>
      prev.map((s, i) => (i === index ? { ...s, name } : s)),
    )
  }

  const handleToggleClassTeacher = (index: number, teacherId: string) => {
    setClasses((prev) =>
      prev.map((s, i) => {
        if (i !== index) return s
        const exists = s.guideIds.includes(teacherId)
        const updated = exists
          ? s.guideIds.filter((id) => id !== teacherId)
          : [...s.guideIds, teacherId]
        return { ...s, guideIds: updated }
      }),
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedGrade = gradeName.trim()
    if (!trimmedGrade) {
      setError('Please enter or select a Grade name.')
      return
    }

    if (classes.length === 0) {
      setError('Please add at least one class.')
      return
    }

    // Validation
    for (let i = 0; i < classes.length; i++) {
      const s = classes[i]
      if (!s.name.trim()) {
        setError(`Please enter a name for class #${i + 1}.`)
        return
      }
      if (s.guideIds.length === 0) {
        setError(
          `Please assign at least one teacher to ${s.name || `Class #${i + 1}`}.`,
        )
        return
      }
    }

    setSaving(true)
    setError('')

    try {
      const createdList: SchoolClass[] = []

      // Create each class in sequence
      for (const s of classes) {
        const fullClassName = formatClassSectionName(trimmedGrade, s.name.trim())
        const payload = {
          name: fullClassName,
          grade_notes: trimmedGrade,
          grouping,
          archived: false,
          student_ids: [],
          guide_ids: s.guideIds,
          assignments: [],
          ...(multiProgramEnabled && programId ? { program_id: programId } : {}),
        }

        const res = await fetch('/api/classes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })

        const data = await res.json()
        if (!res.ok) {
          throw new Error(
            data.error || `Could not create class "${s.name}". Please try again.`,
          )
        }
        createdList.push(data.schoolClass as SchoolClass)
      }

      onCreated(createdList)
      // Reset
      setGradeName('')
      setIsCustom(false)
      setClasses([
        { id: '1', name: 'Class A', guideIds: defaultTeacherId ? [defaultTeacherId] : [] },
      ])
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while creating.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-[var(--navy)]">
            <GraduationCap className="h-5 w-5 text-emerald-600" />
            Create Grade & Classes
          </DialogTitle>
          <p className="text-xs text-slate-500">
            Define a grade or age cohort and add one or multiple classes under it.
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-2">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-700 border border-red-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Grade / Cohort Dropdown */}
          <div className="space-y-2">
            <label htmlFor="dialog-cohort-select" className="block text-xs font-semibold text-[var(--navy)]">
              Grade / Cohort *
            </label>
            <select
              id="dialog-cohort-select"
              value={isCustom ? '__custom__' : gradeName}
              onChange={(e) => {
                const val = e.target.value
                if (val === '__custom__') {
                  setIsCustom(true)
                  const match = ALL_COHORT_PRESETS.find(
                    (p) => p.label.toLowerCase() === gradeName.toLowerCase(),
                  )
                  if (match) setGradeName('')
                } else {
                  setIsCustom(false)
                  setGradeName(val)
                  const preset = ALL_COHORT_PRESETS.find((p) => p.label === val)
                  if (preset) {
                    setGrouping(preset.grouping)
                  }
                }
              }}
              className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] font-medium shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="" disabled>
                Select a grade or cohort...
              </option>
              {STANDARD_COHORT_GROUPS.map((group) => (
                <optgroup key={group.category} label={group.category}>
                  {group.options.map((opt) => (
                    <option key={opt.label} value={opt.label}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              ))}
              {customSchoolGrades.length > 0 && (
                <optgroup label="School Cohorts">
                  {customSchoolGrades.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Custom">
                <option value="__custom__">+ Build your own / Custom cohort...</option>
              </optgroup>
            </select>

            {isCustom && (
              <div className="space-y-1 pt-1">
                <label className="block text-[11px] font-medium text-slate-600">
                  Custom Cohort Name *
                </label>
                <Input
                  value={gradeName}
                  maxLength={60}
                  required
                  autoFocus
                  placeholder="e.g. Forest Pod, Mixed Studio, or STEM Explorers"
                  onChange={(e) => setGradeName(e.target.value)}
                  className="text-sm font-medium"
                />
              </div>
            )}
          </div>

          {/* Program Selection */}
          {multiProgramEnabled && programs.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--navy)]">
                Program (optional)
              </label>
              <select
                value={programId}
                onChange={(e) => setProgramId(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] font-medium shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="">None (General school program)</option>
                {programs.map((prog) => (
                  <option key={prog.id} value={prog.id}>
                    {prog.name}{prog.age_band ? ` (${prog.age_band})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Cohort Composition */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--navy)]">
              Cohort Type
            </span>
            <div className="flex gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                <input
                  type="radio"
                  name="dialog-cohort-type"
                  checked={grouping === 'same_age'}
                  onChange={() => setGrouping('same_age')}
                  className="accent-[var(--navy)]"
                />
                Same-age cohort
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                <input
                  type="radio"
                  name="dialog-cohort-type"
                  checked={grouping === 'mixed_age'}
                  onChange={() => setGrouping('mixed_age')}
                  className="accent-[var(--navy)]"
                />
                Mixed-age cohort
              </label>
            </div>
          </div>

          {/* Multiple Classes under this Grade */}
          <div className="space-y-3 border-t border-[var(--line)] pt-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="block text-xs font-semibold text-[var(--navy)]">
                  Classes under this Grade ({classes.length})
                </span>
                <p className="text-[11px] text-slate-500">
                  Each class gets its own student roster and scheduled sessions.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddClass}
                className="flex items-center gap-1.5 text-xs text-[var(--navy)] border-[var(--line)] hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-600" />
                Add another class
              </Button>
            </div>

            <div className="space-y-3">
              {classes.map((classEntry, idx) => (
                <div
                  key={classEntry.id}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500">
                      Class {idx + 1}
                    </span>
                    {classes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveClass(idx)}
                        className="text-slate-400 hover:text-red-600 transition-colors p-1"
                        title="Remove class"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-[11px] font-medium text-slate-600">
                        Class Name *
                      </span>
                      <Input
                        value={classEntry.name}
                        placeholder="e.g. Class A or Morning Cohort"
                        required
                        onChange={(e) => handleUpdateClassName(idx, e.target.value)}
                        className="bg-white text-xs h-8"
                      />
                    </label>

                    <div className="space-y-1">
                      <span className="text-[11px] font-medium text-slate-600 flex items-center gap-1">
                        <Users className="h-3 w-3 text-slate-400" />
                        Assign Teacher(s) *
                      </span>
                      <div className="max-h-24 overflow-y-auto rounded-md border border-[var(--line)] bg-white p-1.5 space-y-1">
                        {teachers.length === 0 ? (
                          <p className="text-[11px] text-slate-400 p-1">No teachers found</p>
                        ) : (
                          teachers.map((t) => (
                            <label
                              key={t.id}
                              className="flex items-center gap-2 text-xs p-1 rounded hover:bg-slate-50 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={classEntry.guideIds.includes(t.id)}
                                onChange={() => handleToggleClassTeacher(idx, t.id)}
                                className="accent-[var(--navy)] h-3.5 w-3.5"
                              />
                              <span className="truncate">{t.name}</span>
                            </label>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {gradeName.trim() && (
                    <p className="text-[10px] text-slate-400 pt-0.5">
                      Full class identifier:{' '}
                      <strong className="text-slate-600">
                        {formatClassSectionName(gradeName.trim(), classEntry.name.trim() || `Class ${idx + 1}`)}
                      </strong>
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[var(--line)] pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
            >
              {saving
                ? 'Creating…'
                : `Create Grade & ${classes.length} ${classes.length === 1 ? 'Class' : 'Classes'}`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
