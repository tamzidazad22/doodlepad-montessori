'use client'

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  ABSENCE_REASON_VALUES,
  ABSENCE_REASONS,
  ABSENCE_TYPE_VALUES,
  ABSENCE_TYPES,
  type AdvanceAbsence,
  type AdvanceAbsenceReason,
  type AdvanceAbsenceType,
} from '@/lib/advance-absences'

const label = 'mb-1 block text-sm font-medium text-[var(--navy)]'
const selectClass =
  'h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[var(--emerald)]'

type ChildOption = { id: string; name: string }

const todayStr = () => new Date().toISOString().slice(0, 10)

type AbsenceForm = {
  student_id: string
  type: AdvanceAbsenceType
  start_date: string
  end_date: string
  reason: AdvanceAbsenceReason
  note: string
}

const emptyForm = (children: ChildOption[]): AbsenceForm => ({
  student_id: children[0]?.id || '',
  type: 'absence',
  start_date: todayStr(),
  end_date: todayStr(),
  reason: 'illness',
  note: '',
})

function formatRange(absence: AdvanceAbsence): string {
  const fmt = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    })
  if (!absence.end_date || absence.end_date === absence.start_date) return fmt(absence.start_date)
  return `${fmt(absence.start_date)} – ${fmt(absence.end_date)}`
}

/** The full-screen reporting dialog, exported for reuse/testing. */
export function AdvanceAbsenceModal({
  open,
  onOpenChange,
  children,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ChildOption[]
  onCreated: (absence: AdvanceAbsence) => void
}) {
  const [form, setForm] = useState<AbsenceForm>(() => emptyForm(children))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setForm(emptyForm(children))
      setError('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const isFullDay = form.type === 'absence'

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const body = {
        student_id: form.student_id,
        type: form.type,
        start_date: form.start_date,
        // Late arrivals and early pickups are single-day events.
        end_date: isFullDay ? form.end_date : form.start_date,
        reason: form.reason,
        note: form.note,
      }
      const res = await fetch('/api/parents/absences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.absence) {
        setError(data.error || 'That did not save. Please try again.')
        return
      }
      onCreated(data.absence)
      onOpenChange(false)
    } catch {
      setError('That did not save. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Report absence or late arrival</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className={label} htmlFor="absence-child">
              Child
            </label>
            <select
              id="absence-child"
              className={selectClass}
              value={form.student_id}
              onChange={(e) => setForm({ ...form, student_id: e.target.value })}
              required
            >
              {children.length === 0 && <option value="">No children</option>}
              {children.map((child) => (
                <option key={child.id} value={child.id}>
                  {child.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={label} htmlFor="absence-type">
              Type
            </label>
            <select
              id="absence-type"
              className={selectClass}
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as AdvanceAbsenceType })}
            >
              {ABSENCE_TYPE_VALUES.map((value) => (
                <option key={value} value={value}>
                  {ABSENCE_TYPES[value].label}
                </option>
              ))}
            </select>
          </div>

          <div className={isFullDay ? 'grid gap-3 sm:grid-cols-2' : ''}>
            <div>
              <label className={label} htmlFor="absence-start">
                {isFullDay ? 'Start date' : 'Date'}
              </label>
              <Input
                id="absence-start"
                type="date"
                value={form.start_date}
                onChange={(e) => {
                  const start = e.target.value
                  setForm((f) => ({
                    ...f,
                    start_date: start,
                    end_date: f.end_date < start ? start : f.end_date,
                  }))
                }}
                required
              />
            </div>
            {isFullDay && (
              <div>
                <label className={label} htmlFor="absence-end">
                  End date
                </label>
                <Input
                  id="absence-end"
                  type="date"
                  min={form.start_date}
                  value={form.end_date}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                  required
                />
              </div>
            )}
          </div>

          <div>
            <label className={label} htmlFor="absence-reason">
              Reason
            </label>
            <select
              id="absence-reason"
              className={selectClass}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value as AdvanceAbsenceReason })}
            >
              {ABSENCE_REASON_VALUES.map((value) => (
                <option key={value} value={value}>
                  {ABSENCE_REASONS[value].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={label} htmlFor="absence-note">
              Note (optional)
            </label>
            <Textarea
              id="absence-note"
              rows={2}
              maxLength={500}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Anything the school should know"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy || !form.student_id}>
            {busy ? 'Submitting…' : 'Submit notice'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The card families see on their family/schedule screen: report button + upcoming notices. */
export default function AdvanceAbsenceSection({ children = [] }: { children?: ChildOption[] }) {
  const [absences, setAbsences] = useState<AdvanceAbsence[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const childName = useMemo(() => new Map(children.map((c) => [c.id, c.name])), [children])

  const load = async () => {
    try {
      const res = await fetch('/api/parents/absences')
      if (res.ok) {
        const data = await res.json()
        setAbsences(Array.isArray(data.absences) ? data.absences : [])
      }
    } catch {
      // Quiet fail; the section simply shows no upcoming notices.
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const today = todayStr()
  const upcoming = absences
    .filter((a) => a.status !== 'cancelled' && (a.end_date || a.start_date) >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))

  const cancel = async (id: string) => {
    setBusyId(id)
    setError('')
    try {
      const res = await fetch(`/api/parents/absences?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        setAbsences((prev) => prev.filter((a) => a.id !== id))
      } else {
        const data = await res.json().catch(() => ({}))
        setError(data.error || 'That could not be cancelled.')
      }
    } catch {
      setError('That could not be cancelled. Check your connection.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section
      className="rounded-[13px] border border-[var(--line)] bg-white p-5"
      aria-label="Absence and late arrival notices"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-[var(--navy)]">Absences &amp; late arrivals</h2>
          <p className="text-sm text-[var(--slate)]">
            Let your school know in advance when a child will be out, late, or leaving early.
          </p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)} disabled={children.length === 0}>
          Report Absence or Late Arrival
        </Button>
      </div>

      {error && (
        <p role="alert" className="mb-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-[var(--slate)]">Loading notices…</p>
      ) : upcoming.length === 0 ? (
        <p className="rounded-lg bg-[var(--bg)] px-4 py-3 text-sm text-[var(--slate)]">
          No upcoming notices. Use the button above to report one.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)]">
          {upcoming.map((absence) => (
            <li
              key={absence.id}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[var(--navy)]">
                  {childName.get(absence.student_id) || 'Child'}
                  <span className="font-normal text-[var(--slate)]">
                    {' · '}
                    {ABSENCE_TYPES[absence.type]?.label || 'Absence'}
                  </span>
                </p>
                <p className="text-sm text-[var(--slate)]">
                  {formatRange(absence)} · {ABSENCE_REASONS[absence.reason]?.label || 'Other'}
                  {absence.note ? ` · ${absence.note}` : ''}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={busyId === absence.id}
                onClick={() => cancel(absence.id)}
              >
                {busyId === absence.id ? 'Cancelling…' : 'Cancel'}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <AdvanceAbsenceModal
        open={open}
        onOpenChange={setOpen}
        children={children}
        onCreated={(absence) => setAbsences((prev) => [absence, ...prev])}
      />
    </section>
  )
}
