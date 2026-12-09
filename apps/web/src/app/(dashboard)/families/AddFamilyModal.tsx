'use client'

import { useState } from 'react'
import { Plus, Trash2, UserPlus, Users, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ChildFields, emptyChild, type ChildForm } from '@/components/FamilyManager'
import { type FamilyView, type UnassignedStudent } from '@/lib/families'
import { type GradeChoice } from '@/lib/grades'

const label = 'mb-1 block text-sm font-medium text-[var(--navy)]'

export type AddChildRow = {
  mode: 'new' | 'existing'
  student_id?: string
  first_name: string
  last_name: string
  grade_level: string
  grade_id: string
  date_of_birth: string
}

const emptyChildRow = (lastName = ''): AddChildRow => ({
  mode: 'new',
  student_id: '',
  first_name: '',
  last_name: lastName,
  grade_level: '',
  grade_id: '',
  date_of_birth: '',
})

interface AddFamilyFormProps {
  onCreated: (family: FamilyView, linkedStudentIds: string[]) => void
  onCancel?: () => void
  grades?: GradeChoice[]
  currency?: string
  unassignedStudents?: UnassignedStudent[]
}

export function AddFamilyForm({
  onCreated,
  onCancel,
  grades = [],
  currency = 'USD',
  unassignedStudents = [],
}: AddFamilyFormProps) {
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    secondary_parent_name: '',
    secondary_parent_email: '',
    secondary_parent_phone: '',
  })
  const [showSecondary, setShowSecondary] = useState(false)
  const [kids, setKids] = useState<AddChildRow[]>([emptyChildRow()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const setKid = (index: number, patch: Partial<AddChildRow>) => {
    setKids((current) =>
      current.map((k, i) => (i === index ? { ...k, ...patch } : k)),
    )
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')

    try {
      const lastName = form.name.trim().split(/\s+/).slice(-1)[0] ?? ''

      const childrenPayload: Array<{
        student_id?: string
        first_name?: string
        last_name?: string
        grade_level?: string
        grade_id?: string
        date_of_birth?: string
      }> = []

      const linkedStudentIds: string[] = []

      for (const k of kids) {
        if (k.mode === 'existing') {
          if (!k.student_id) {
            setError('Please select an unassigned student or switch to "New student".')
            setBusy(false)
            return
          }
          childrenPayload.push({ student_id: k.student_id })
          linkedStudentIds.push(k.student_id)
        } else {
          if (k.first_name.trim() || k.last_name.trim()) {
            if (grades.length > 0 && !k.grade_id) {
              setError('Please choose a grade for each child.')
              setBusy(false)
              return
            }
            childrenPayload.push({
              first_name: k.first_name.trim(),
              last_name: k.last_name.trim() || lastName,
              grade_level: k.grade_level.trim() || undefined,
              grade_id: k.grade_id || undefined,
              date_of_birth: k.date_of_birth || undefined,
            })
          }
        }
      }

      if (childrenPayload.length === 0) {
        setError('Please add at least one child to this family.')
        setBusy(false)
        return
      }

      const res = await fetch('/api/families', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, children: childrenPayload }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.family) {
        setError(data.error || 'The family could not be saved. Please try again.')
        setBusy(false)
        return
      }

      onCreated(data.family, linkedStudentIds)
    } catch {
      setError('The family could not be saved. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={create} className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-[var(--navy)]">Parent or guardian</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={label}>Name</label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div>
            <label className={label}>Email</label>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>
          <div>
            <label className={label}>Phone (optional)</label>
            <Input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
        </div>
        <p className="text-xs text-[var(--slate)]">
          The email is where the parent’s invitation goes. They use it to sign in.
        </p>

        <div>
          <button
            type="button"
            className="text-xs font-semibold text-[var(--navy)] hover:underline inline-flex items-center gap-1"
            onClick={() => setShowSecondary(!showSecondary)}
          >
            {showSecondary
              ? '− Remove second parent or guardian'
              : '+ Add second parent or guardian (optional)'}
          </button>
        </div>

        {showSecondary && (
          <div className="rounded-lg border border-[var(--line)] bg-slate-50/60 p-3.5 space-y-3">
            <p className="text-xs font-semibold text-[var(--navy)]">Second Parent or Guardian</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={label}>Name</label>
                <Input
                  value={form.secondary_parent_name}
                  onChange={(e) =>
                    setForm({ ...form, secondary_parent_name: e.target.value })
                  }
                  placeholder="Second parent name"
                />
              </div>
              <div>
                <label className={label}>Email</label>
                <Input
                  type="email"
                  value={form.secondary_parent_email}
                  onChange={(e) =>
                    setForm({ ...form, secondary_parent_email: e.target.value })
                  }
                  placeholder="second.parent@example.com"
                />
              </div>
              <div>
                <label className={label}>Phone (optional)</label>
                <Input
                  type="tel"
                  value={form.secondary_parent_phone}
                  onChange={(e) =>
                    setForm({ ...form, secondary_parent_phone: e.target.value })
                  }
                  placeholder="Optional phone"
                />
              </div>
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-3">
        <div className="flex items-center justify-between">
          <legend className="text-sm font-semibold text-[var(--navy)]">Children</legend>
          {unassignedStudents.length > 0 && (
            <span className="text-xs text-slate-500">
              {unassignedStudents.length} unassigned student
              {unassignedStudents.length === 1 ? '' : 's'} available
            </span>
          )}
        </div>

        {kids.map((kid, i) => {
          // Exclude students selected in other rows
          const selectedElsewhere = kids
            .map((k, j) => (j !== i && k.mode === 'existing' ? k.student_id : null))
            .filter(Boolean)
          const selectableStudents = unassignedStudents.filter(
            (s) => !selectedElsewhere.includes(s.id),
          )
          const chosenStudent = unassignedStudents.find((s) => s.id === kid.student_id)

          return (
            <div key={i} className="rounded-lg border border-[var(--line)] p-3 space-y-3 bg-white">
              {/* Tab Selector: New vs Select Existing */}
              <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                <div className="flex items-center gap-1.5 bg-slate-100 p-0.5 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setKid(i, { mode: 'new' })}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors flex items-center gap-1.5 ${
                      kid.mode === 'new'
                        ? 'bg-white text-[var(--navy)] shadow-xs'
                        : 'text-slate-600 hover:text-[var(--navy)]'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    New student
                  </button>
                  <button
                    type="button"
                    onClick={() => setKid(i, { mode: 'existing' })}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors flex items-center gap-1.5 ${
                      kid.mode === 'existing'
                        ? 'bg-white text-[var(--navy)] shadow-xs'
                        : 'text-slate-600 hover:text-[var(--navy)]'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Select existing student
                    {unassignedStudents.length > 0 && (
                      <span className="rounded-full bg-slate-200 px-1.5 py-0.2 text-[10px] font-bold text-slate-700">
                        {selectableStudents.length}
                      </span>
                    )}
                  </button>
                </div>

                {kids.length > 1 && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs text-[var(--slate)] hover:text-red-600"
                    onClick={() => setKids((current) => current.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                  </button>
                )}
              </div>

              {kid.mode === 'new' ? (
                <ChildFields
                  form={kid as ChildForm}
                  onChange={(next) => setKid(i, next)}
                  grades={grades}
                  currency={currency}
                  requireGrade
                />
              ) : (
                <div className="space-y-2 pt-1">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">
                      Choose an unassigned student in your school roster
                    </span>
                    {selectableStudents.length > 0 ? (
                      <select
                        value={kid.student_id || ''}
                        onChange={(e) => setKid(i, { student_id: e.target.value })}
                        className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)] font-medium"
                        required
                      >
                        <option value="">Select unassigned student…</option>
                        {selectableStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.first_name} {s.last_name}
                            {s.grade_level ? ` (Grade: ${s.grade_level})` : ' (Grade not set)'}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-xs text-slate-500 italic bg-slate-50 p-2.5 rounded-md border border-slate-200">
                        No unassigned students available. Switch to &quot;New student&quot; to add a new child.
                      </p>
                    )}
                  </label>

                  {chosenStudent && (
                    <div className="flex items-center gap-2 rounded-md bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="font-bold">
                          {chosenStudent.first_name} {chosenStudent.last_name}
                        </span>
                        {chosenStudent.grade_level && (
                          <span className="ml-1 text-emerald-800">
                            · Grade {chosenStudent.grade_level}
                          </span>
                        )}
                        <p className="text-[11px] text-emerald-700">
                          This student will be linked to this family upon saving.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}

        {kids.length < 12 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setKids((c) => [
                ...c,
                emptyChildRow(form.name.trim().split(/\s+/).slice(-1)[0] ?? ''),
              ])
            }
          >
            <Plus className="mr-1 h-4 w-4" aria-hidden /> Add another child
          </Button>
        )}
        <p className="text-xs text-[var(--slate)]">You can add or change children later.</p>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          disabled={busy}
          className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
        >
          {busy ? 'Saving…' : 'Save family'}
        </Button>
      </div>
    </form>
  )
}

interface AddFamilyModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (family: FamilyView, linkedStudentIds: string[]) => void
  grades?: GradeChoice[]
  currency?: string
  unassignedStudents?: UnassignedStudent[]
}

export default function AddFamilyModal({
  open,
  onOpenChange,
  onCreated,
  grades,
  currency,
  unassignedStudents,
}: AddFamilyModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add family</DialogTitle>
        </DialogHeader>
        <AddFamilyForm
          onCreated={(family, linkedIds) => {
            onCreated(family, linkedIds)
            onOpenChange(false)
          }}
          onCancel={() => onOpenChange(false)}
          grades={grades}
          currency={currency}
          unassignedStudents={unassignedStudents}
        />
      </DialogContent>
    </Dialog>
  )
}
