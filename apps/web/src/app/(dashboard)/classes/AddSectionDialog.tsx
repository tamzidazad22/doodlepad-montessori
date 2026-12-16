'use client'

import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Plus, Users, AlertCircle } from 'lucide-react'
import {
  formatClassSectionName,
  parseGradeAndSection,
  type SchoolClass,
  type ClassPerson,
  type Program,
} from '@/lib/classes'

interface AddSectionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  gradeName: string
  existingClasses: SchoolClass[]
  teachers: ClassPerson[]
  programs?: Program[]
  multiProgramEnabled?: boolean
  onCreated: (newClass: SchoolClass) => void
}

export default function AddSectionDialog({
  open,
  onOpenChange,
  gradeName,
  existingClasses,
  teachers,
  programs = [],
  multiProgramEnabled = false,
  onCreated,
}: AddSectionDialogProps) {
  const [className, setClassName] = useState('')
  const defaultTeacherId = teachers.length === 1 ? teachers[0].id : ''
  const [guideIds, setGuideIds] = useState<string[]>(
    defaultTeacherId ? [defaultTeacherId] : [],
  )
  const [grouping, setGrouping] = useState<'same_age' | 'mixed_age'>('same_age')
  const [programId, setProgramId] = useState<string>('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      // Suggest the next available class name
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
      const existingNames = new Set(existingClasses.map((existingClass) => {
        const name = parseGradeAndSection(existingClass).className.toLowerCase()
        return name.replace(/^section ([a-z])$/, 'class $1')
      }))
      let suggested = 'Class A'
      for (let i = 0; i < letters.length; i++) {
        const candidate = `class ${letters[i].toLowerCase()}`
        if (!existingNames.has(candidate)) {
          suggested = `Class ${letters[i]}`
          break
        }
      }
      setClassName(suggested)
      setGuideIds(defaultTeacherId ? [defaultTeacherId] : [])
      setError('')
      // Inherit grouping from sibling if present
      if (existingClasses.length > 0 && existingClasses[0].grouping !== 'unspecified') {
        setGrouping(existingClasses[0].grouping)
      }
    }
  }, [open, existingClasses, defaultTeacherId])

  const handleToggleTeacher = (tId: string) => {
    setGuideIds((prev) =>
      prev.includes(tId) ? prev.filter((id) => id !== tId) : [...prev, tId],
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedClassName = className.trim()
    if (!trimmedClassName) {
      setError('Please enter a class name.')
      return
    }
    if (guideIds.length === 0) {
      setError('Please assign at least one teacher to this class.')
      return
    }

    setSaving(true)
    setError('')

    try {
      const fullClassName = formatClassSectionName(gradeName, trimmedClassName)
      const payload = {
        name: fullClassName,
        grade_notes: gradeName.trim(),
        grouping,
        archived: false,
        student_ids: [],
        guide_ids: guideIds,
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
        throw new Error(data.error || 'Could not create class. Please try again.')
      }

      onCreated(data.schoolClass as SchoolClass)
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while creating.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[var(--navy)]">
            <Plus className="h-5 w-5 text-emerald-600" />
            Add Class to {gradeName}
          </DialogTitle>
          <p className="text-xs text-slate-500">
            Create a new class under {gradeName} to assign teachers and enroll students.
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-700 border border-red-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--navy)]">
              Class Name *
            </span>
            <Input
              value={className}
              maxLength={60}
              required
              placeholder="e.g. Class B or Afternoon Cohort"
              onChange={(e) => setClassName(e.target.value)}
              className="text-sm font-medium"
            />
            {gradeName && className.trim() && (
              <p className="text-[11px] text-slate-400">
                Full class name:{' '}
                <strong className="text-slate-600">
                  {formatClassSectionName(gradeName, className.trim())}
                </strong>
              </p>
            )}
          </label>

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

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[var(--navy)] flex items-center gap-1">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              Assign Teacher(s) * ({guideIds.length})
            </span>
            <div className="max-h-36 overflow-y-auto rounded-md border border-[var(--line)] p-2 space-y-1">
              {teachers.length === 0 ? (
                <p className="text-xs text-slate-400 p-1">No teachers available</p>
              ) : (
                teachers.map((t) => (
                  <label
                    key={t.id}
                    className="flex items-center gap-2 text-xs p-1 rounded hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={guideIds.includes(t.id)}
                      onChange={() => handleToggleTeacher(t.id)}
                      className="accent-[var(--navy)] h-3.5 w-3.5"
                    />
                    <span className="truncate">{t.name}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="space-y-1 pt-1">
            <span className="block text-xs font-semibold text-[var(--navy)]">
              Cohort Type
            </span>
            <div className="flex gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="radio"
                  name="add-class-cohort-type"
                  checked={grouping === 'same_age'}
                  onChange={() => setGrouping('same_age')}
                  className="accent-[var(--navy)]"
                />
                Same-age cohort
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="radio"
                  name="add-class-cohort-type"
                  checked={grouping === 'mixed_age'}
                  onChange={() => setGrouping('mixed_age')}
                  className="accent-[var(--navy)]"
                />
                Mixed-age cohort
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[var(--line)] pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
            >
              {saving ? 'Adding…' : 'Add Class'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
