'use client'

import { useState, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Search, UserPlus, GraduationCap, Users } from 'lucide-react'
import type { ClassPerson } from '@/lib/classes'
import { formatGradeLabel } from '@/lib/grades'

interface AddPeopleDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentStudentIds: string[]
  currentGuideIds: string[]
  allStudents: ClassPerson[]
  allTeachers: ClassPerson[]
  onAddStudents: (ids: string[]) => void
  onAddTeachers: (ids: string[]) => void
}

export default function AddPeopleDialog({
  open,
  onOpenChange,
  currentStudentIds,
  currentGuideIds,
  allStudents,
  allTeachers,
  onAddStudents,
  onAddTeachers,
}: AddPeopleDialogProps) {
  const [roleMode, setRoleMode] = useState<'student' | 'teacher'>('student')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const availableList = useMemo(() => {
    if (roleMode === 'student') {
      return allStudents.filter(
        (s) =>
          !currentStudentIds.includes(s.id) &&
          s.name.toLowerCase().includes(search.toLowerCase())
      )
    }
    return allTeachers.filter(
      (t) =>
        !currentGuideIds.includes(t.id) &&
        (t.name.toLowerCase().includes(search.toLowerCase()) ||
          (t.email && t.email.toLowerCase().includes(search.toLowerCase())))
    )
  }, [roleMode, allStudents, allTeachers, currentStudentIds, currentGuideIds, search])

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const selectAll = () => {
    setSelected(new Set(availableList.map((p) => p.id)))
  }

  const deselectAll = () => {
    setSelected(new Set())
  }

  const handleAdd = () => {
    const ids = Array.from(selected)
    if (!ids.length) return
    if (roleMode === 'student') {
      onAddStudents(ids)
    } else {
      onAddTeachers(ids)
    }
    setSelected(new Set())
    setSearch('')
    onOpenChange(false)
  }

  const handleRoleChange = (mode: 'student' | 'teacher') => {
    setRoleMode(mode)
    setSelected(new Set())
    setSearch('')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-[var(--navy)]">
            <UserPlus className="h-5 w-5 text-[var(--role-operator)]" />
            Add people to class
          </DialogTitle>
          <p className="text-sm text-slate-500">
            Enroll students or assign teachers from your school directory.
          </p>
        </DialogHeader>

        {/* Canvas Role Selector Tabs */}
        <div className="flex rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-1">
          <button
            type="button"
            onClick={() => handleRoleChange('student')}
            className={`flex flex-1 items-center justify-center gap-2 rounded-md py-2 text-sm font-medium transition-all ${
              roleMode === 'student'
                ? 'bg-white text-[var(--navy)] shadow-sm'
                : 'text-slate-500 hover:text-[var(--navy)]'
            }`}
          >
            <GraduationCap className="h-4 w-4" />
            Students ({allStudents.filter((s) => !currentStudentIds.includes(s.id)).length} available)
          </button>
          <button
            type="button"
            onClick={() => handleRoleChange('teacher')}
            className={`flex flex-1 items-center justify-center gap-2 rounded-md py-2 text-sm font-medium transition-all ${
              roleMode === 'teacher'
                ? 'bg-white text-[var(--navy)] shadow-sm'
                : 'text-slate-500 hover:text-[var(--navy)]'
            }`}
          >
            <Users className="h-4 w-4" />
            Teachers ({allTeachers.filter((t) => !currentGuideIds.includes(t.id)).length} available)
          </button>
        </div>

        {/* Search & Bulk selection bar */}
        <div className="space-y-3 pt-2">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder={`Search available ${roleMode === 'student' ? 'students' : 'teachers'}...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              {availableList.length} {roleMode === 'student' ? 'student' : 'teacher'}(s) available
              {selected.size > 0 && ` · ${selected.size} selected`}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={selectAll}
                className="underline hover:text-[var(--navy)]"
                disabled={!availableList.length}
              >
                Select all
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={deselectAll}
                className="underline hover:text-[var(--navy)]"
                disabled={!selected.size}
              >
                Deselect all
              </button>
            </div>
          </div>
        </div>

        {/* List of People with Checkboxes */}
        <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--line)] p-2">
          {availableList.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              {search
                ? `No available ${roleMode === 'student' ? 'students' : 'teachers'} match "${search}".`
                : `All ${roleMode === 'student' ? 'students' : 'teachers'} are already enrolled in this class.`}
            </p>
          ) : (
            availableList.map((person) => {
              const isSelected = selected.has(person.id)
              const initials = person.name
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()

              return (
                <label
                  key={person.id}
                  className={`flex cursor-pointer items-center justify-between rounded-lg p-2.5 transition-colors ${
                    isSelected ? 'bg-emerald-50/70 border border-emerald-200' : 'hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(person.id)}
                      className="h-4 w-4 rounded border-slate-300 accent-[var(--navy)]"
                    />
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${
                        roleMode === 'teacher'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-violet-100 text-violet-800'
                      }`}
                    >
                      {initials}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[var(--navy)]">{person.name}</p>
                      <p className="text-xs text-slate-400">
                        {roleMode === 'student'
                          ? person.gradeLevel
                            ? formatGradeLabel(person.gradeLevel)
                            : 'Student'
                          : person.email || 'Teacher / Guide'}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                    Active
                  </span>
                </label>
              )
            })
          )}
        </div>

        {/* Dialog Actions */}
        <div className="flex justify-end gap-3 pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setSelected(new Set())
              onOpenChange(false)
            }}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleAdd}
            disabled={selected.size === 0}
            className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
          >
            Add to class {selected.size > 0 && `(${selected.size})`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
