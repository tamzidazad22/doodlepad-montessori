'use client'
import { useState } from 'react'
import Link from 'next/link'
import { UserPlus, Users, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import InviteActions from '@/components/InviteActions'
import StudentLoginPanel from '@/components/StudentLoginPanel'
import { GRADE_OPTIONS, childName, type FamilyChild, type FamilyView, type UnassignedStudent } from '@/lib/families'
import { admissionFeeFor, formatMoney, gradeChoiceLabel, matchGrade, type GradeChoice } from '@/lib/grades'
import { Textarea } from '@/components/ui/textarea'

type Actor = 'operator' | 'parent'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

const chip = 'rounded-md px-2 py-0.5 text-xs font-medium'
const label = 'mb-1 block text-sm font-medium text-[var(--navy)]'

type ChildForm = {
  first_name: string
  last_name: string
  grade_level: string
  /** The school's grade the child is placed in, when the school has set up grades. */
  grade_id: string
  date_of_birth: string
}
const emptyChild = (last = ''): ChildForm => ({
  first_name: '',
  last_name: last,
  grade_level: '',
  grade_id: '',
  date_of_birth: '',
})

/**
 * A child's details. A school that has set up grades offers those (each with its admission fee);
 * otherwise the standard grade list is used. `lockGrade` is for a child whose fee was issued for
 * the grade they enrolled in.
 */
function ChildFields({
  form,
  onChange,
  grades = [],
  currency = 'USD',
  lockGrade = false,
  requireGrade = false,
}: {
  form: ChildForm
  onChange: (f: ChildForm) => void
  grades?: GradeChoice[]
  currency?: string
  lockGrade?: boolean
  requireGrade?: boolean
}) {
  const chosen = grades.find((g) => g.id === form.grade_id)
  const fee = admissionFeeFor(chosen)
  const selectedGradeId = grades.some((g) => g.id === form.grade_id) ? form.grade_id : ''
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className={label}>First name</label>
        <Input value={form.first_name} onChange={(e) => onChange({ ...form, first_name: e.target.value })} required />
      </div>
      <div>
        <label className={label}>Last name</label>
        <Input value={form.last_name} onChange={(e) => onChange({ ...form, last_name: e.target.value })} required />
      </div>
      <div>
        <label className={label}>Grade</label>
        {grades.length > 0 ? (
          <select
            className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm disabled:bg-[var(--bg-soft)]"
            value={selectedGradeId}
            disabled={lockGrade}
            required={requireGrade}
            onChange={(e) => {
              const selected = grades.find((g) => g.id === e.target.value)
              onChange({
                ...form,
                grade_id: selected ? selected.id : '',
                grade_level: selected ? selected.name : '',
              })
            }}
          >
            <option value="">{requireGrade ? 'Choose a grade' : 'Not set'}</option>
            {grades.map((g) => (
              <option key={g.id} value={g.id}>
                {gradeChoiceLabel(g, currency)}
              </option>
            ))}
          </select>
        ) : (
          <select
            className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm disabled:bg-[var(--bg-soft)]"
            value={form.grade_level || ''}
            disabled={lockGrade}
            onChange={(e) => onChange({ ...form, grade_level: e.target.value })}
          >
            <option value="">Not set</option>
            {GRADE_OPTIONS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        )}
        {lockGrade && (
          <p className="mt-1 text-xs text-[var(--slate)]">
            The grade can change once the admission fee is paid.
          </p>
        )}
        {!lockGrade && requireGrade && fee != null && (
          <p className="mt-1 text-xs text-[var(--slate)]">
            A one-time admission fee of {formatMoney(fee, currency)} is due before{' '}
            {form.first_name.trim() || 'the child'} joins.
          </p>
        )}
      </div>
      <div>
        <label className={label}>Date of birth</label>
        <Input
          type="date"
          value={form.date_of_birth}
          onChange={(e) => onChange({ ...form, date_of_birth: e.target.value })}
        />
      </div>
    </div>
  )
}

/**
 * One family: the parent, their children and each child's login. The school and the parent use the
 * same component; `actor` only changes what the parent is not allowed to do (change the email).
 */
export default function FamilyManager({
  family,
  actor,
  onChange,
  grades = [],
  currency = 'USD',
  unassignedStudents = [],
  onUnassignedStudentLinked,
}: {
  family: FamilyView
  actor: Actor
  onChange: (family: FamilyView) => void
  /** The school's grades with their admission fees; empty until the school sets them up. */
  grades?: GradeChoice[]
  currency?: string
  unassignedStudents?: UnassignedStudent[]
  onUnassignedStudentLinked?: (studentId: string) => void
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loginFor, setLoginFor] = useState<string | null>(null)
  const [editingFamily, setEditingFamily] = useState(false)
  const [familyForm, setFamilyForm] = useState({
    name: '',
    email: '',
    phone: '',
    secondary_parent_name: '',
    secondary_parent_email: '',
    secondary_parent_phone: '',
  })
  const [childDialog, setChildDialog] = useState<{
    id: string | null
    mode?: 'new' | 'existing'
    selectedStudentId?: string
    form: ChildForm
  } | null>(null)
  const [showRemoved, setShowRemoved] = useState(false)
  const [admitFor, setAdmitFor] = useState<FamilyChild | null>(null)
  const [admitNote, setAdmitNote] = useState('')

  const active = family.children.filter((c) => c.active)
  const removed = family.children.filter((c) => !c.active)
  const base = `/api/families/${family.id}`

  const send = async (url: string, method: string, body?: unknown) => {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.family) {
        setError(data.error || 'That did not save. Please try again.')
        return false
      }
      onChange(data.family)
      return true
    } catch {
      setError('That did not save. Check your connection and try again.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const openFamilyEdit = () => {
    setFamilyForm({
      name: family.name,
      email: family.email,
      phone: family.phone,
      secondary_parent_name: family.secondary_parent_name ?? '',
      secondary_parent_email: family.secondary_parent_email ?? '',
      secondary_parent_phone: family.secondary_parent_phone ?? '',
    })
    setError('')
    setEditingFamily(true)
  }

  const saveFamily = async (e: React.FormEvent) => {
    e.preventDefault()
    const body: Record<string, string> = {
      name: familyForm.name,
      phone: familyForm.phone,
      secondary_parent_name: familyForm.secondary_parent_name,
      secondary_parent_email: familyForm.secondary_parent_email,
      secondary_parent_phone: familyForm.secondary_parent_phone,
    }
    if (actor === 'operator' && !family.joined) body.email = familyForm.email
    if (await send(base, 'PATCH', body)) setEditingFamily(false)
  }

  const admit = async () => {
    if (!admitFor) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/students/${admitFor.id}/admit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: admitNote }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'That did not save. Please try again.')
        return
      }
      setAdmitFor(null)
      setAdmitNote('')
      await send(base, 'GET')
    } catch {
      setError('That did not save. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const openChild = (child: FamilyChild | null) => {
    setError('')
    setChildDialog({
      id: child?.id ?? null,
      mode: 'new',
      selectedStudentId: '',
      form: child
        ? {
            first_name: child.first_name,
            last_name: child.last_name,
            grade_level: child.grade_level,
            grade_id: matchGrade(grades, child.grade_level)?.id ?? '',
            date_of_birth: child.date_of_birth,
          }
        : emptyChild(family.name.split(/\s+/).slice(-1)[0] ?? ''),
    })
  }

  const saveChild = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!childDialog) return
    if (!childDialog.id && childDialog.mode === 'existing') {
      if (!childDialog.selectedStudentId) {
        setError('Please select an unassigned student.')
        return
      }
      const ok = await send(`${base}/children`, 'POST', { student_id: childDialog.selectedStudentId })
      if (ok) {
        onUnassignedStudentLinked?.(childDialog.selectedStudentId)
        setChildDialog(null)
      }
      return
    }
    const ok = childDialog.id
      ? await send(`${base}/children/${childDialog.id}`, 'PATCH', childDialog.form)
      : await send(`${base}/children`, 'POST', childDialog.form)
    if (ok) setChildDialog(null)
  }

  const status = family.joined
    ? { text: 'Joined', cls: 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' }
    : family.invited
      ? { text: 'Invite sent', cls: 'bg-amber-50 text-amber-800' }
      : { text: 'Not invited', cls: 'bg-[var(--bg-soft)] text-[var(--slate)]' }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm text-[var(--slate)]">
            <span>{family.email}</span>
            {family.phone && <span>· {family.phone}</span>}
            {actor === 'operator' && <span className={`${chip} ${status.cls}`}>{status.text}</span>}
          </p>
          {family.secondary_parent_name && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--slate)]">
              <span className="font-semibold text-slate-700">Second guardian:</span>
              <span>{family.secondary_parent_name}</span>
              {family.secondary_parent_email && <span>· {family.secondary_parent_email}</span>}
              {family.secondary_parent_phone && <span>· {family.secondary_parent_phone}</span>}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {actor === 'operator' && !family.joined && (
            <InviteActions
              target={{ kind: 'parent', familyId: family.id }}
              invited={family.invited}
              onInvited={() => onChange({ ...family, invited: true })}
            />
          )}
          <Button variant="outline" size="sm" onClick={openFamilyEdit}>
            Edit {actor === 'parent' ? 'my details' : 'parent'}
          </Button>
        </div>
      </div>

      {error && !editingFamily && !childDialog && !admitFor && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      {active.length === 0 ? (
        <p className="rounded-lg bg-[var(--bg)] px-4 py-3 text-sm text-[var(--slate)]">
          No children yet. Add a child to get started.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
          {active.map((child) => (
            <li key={child.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div
                  aria-hidden
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-soft)] text-xs font-bold text-[var(--slate)]"
                >
                  {initials(childName(child))}
                </div>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate font-semibold text-[var(--navy)]">{childName(child)}</p>
                  <p className="truncate text-sm text-[var(--slate)]">
                    {child.grade_level || 'Grade not set'}
                    {child.admission !== 'pending_payment' && (
                      child.username ? (
                        <span className="ml-1 inline-flex items-center gap-1">
                          <span>· Login: <strong>{child.username}</strong> · PIN: <strong>{(child as { pinHint?: string | null }).pinHint || '----'}</strong></span>
                          <button
                            type="button"
                            className="ml-1 rounded px-1 py-0.5 text-xs font-medium text-[var(--navy)] hover:bg-[var(--bg-soft)]"
                            onClick={() => {
                              void navigator.clipboard.writeText(`${child.username} / ${(child as { pinHint?: string | null }).pinHint || ''}`)
                            }}
                            title="Copy login details"
                          >
                            Copy
                          </button>
                        </span>
                      ) : ' · no login yet'
                    )}
                  </p>
                  {child.admission === 'pending_payment' && (
                    <p className="mt-1 text-sm">
                      <span className={`${chip} bg-amber-50 text-amber-800`}>Awaiting admission fee</span>
                      {actor === 'parent' && (
                        <>
                          {' '}
                          <Link href="/parents/billing" className="font-semibold text-[var(--navy)] underline underline-offset-2">
                            Pay the fee
                          </Link>
                          <span className="text-[var(--slate)]"> to complete admission.</span>
                        </>
                      )}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {child.admission === 'pending_payment' ? (
                    actor === 'operator' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setError('')
                          setAdmitNote('')
                          setAdmitFor(child)
                        }}
                      >
                        Admit without payment
                      </Button>
                    )
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-expanded={loginFor === child.id}
                      onClick={() => setLoginFor(loginFor === child.id ? null : child.id)}
                    >
                      Login
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => openChild(child)}>
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => send(`${base}/children/${child.id}`, 'DELETE')}
                  >
                    Remove
                  </Button>
                </div>
              </div>
              {loginFor === child.id && (
                <div className="mt-3">
                  <StudentLoginPanel
                    studentId={child.id}
                    name={child.first_name}
                    onChanged={() => send(base, 'GET').then(() => undefined)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => openChild(null)}>
          Add a child
        </Button>
        {removed.length > 0 && (
          <button
            type="button"
            className="text-sm text-[var(--slate)] underline underline-offset-2"
            onClick={() => setShowRemoved((v) => !v)}
          >
            {showRemoved ? 'Hide' : 'Show'} removed ({removed.length})
          </button>
        )}
      </div>

      {showRemoved && removed.length > 0 && (
        <ul className="divide-y divide-[var(--line)] rounded-[13px] border border-[var(--line)] bg-[var(--bg)]">
          {removed.map((child) => (
            <li key={child.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span className="text-[var(--slate)]">{childName(child)}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => send(`${base}/children/${child.id}`, 'PATCH', { restore: true })}
              >
                Restore
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={editingFamily} onOpenChange={setEditingFamily}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{actor === 'parent' ? 'My details' : 'Edit parent'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveFamily} className="space-y-3">
            <div>
              <label className={label}>Name</label>
              <Input value={familyForm.name} onChange={(e) => setFamilyForm({ ...familyForm, name: e.target.value })} required />
            </div>
            <div>
              <label className={label}>Email</label>
              <Input
                type="email"
                value={familyForm.email}
                disabled={actor !== 'operator' || family.joined}
                onChange={(e) => setFamilyForm({ ...familyForm, email: e.target.value })}
                required
              />
              {(actor !== 'operator' || family.joined) && (
                <p className="mt-1 text-xs text-[var(--slate)]">
                  {actor === 'parent'
                    ? 'This is your sign-in email. Ask your school if it needs to change.'
                    : 'This parent has joined with this email, so it cannot be changed here.'}
                </p>
              )}
            </div>
            <div>
              <label className={label}>Phone</label>
              <Input type="tel" value={familyForm.phone} onChange={(e) => setFamilyForm({ ...familyForm, phone: e.target.value })} />
            </div>

            <div className="border-t border-[var(--line)] pt-3 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--navy)]">
                Second Parent or Guardian (Optional)
              </p>
              <div>
                <label className={label}>Name</label>
                <Input
                  value={familyForm.secondary_parent_name}
                  onChange={(e) => setFamilyForm({ ...familyForm, secondary_parent_name: e.target.value })}
                  placeholder="Second parent name"
                />
              </div>
              <div>
                <label className={label}>Email</label>
                <Input
                  type="email"
                  value={familyForm.secondary_parent_email}
                  onChange={(e) => setFamilyForm({ ...familyForm, secondary_parent_email: e.target.value })}
                  placeholder="second.parent@example.com"
                />
              </div>
              <div>
                <label className={label}>Phone</label>
                <Input
                  type="tel"
                  value={familyForm.secondary_parent_phone}
                  onChange={(e) => setFamilyForm({ ...familyForm, secondary_parent_phone: e.target.value })}
                  placeholder="Optional phone"
                />
              </div>
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(admitFor)} onOpenChange={(open) => !open && setAdmitFor(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Admit {admitFor?.first_name} without payment?</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-[var(--slate)]">
              {admitFor?.first_name} will join right away and the family will no longer be asked for the
              admission fee. Their open admission invoice is cancelled.
            </p>
            <div>
              <label className={label} htmlFor="admit-note">
                Reason (optional)
              </label>
              <Textarea
                id="admit-note"
                rows={2}
                maxLength={500}
                placeholder="Scholarship, sibling, paid another way…"
                value={admitNote}
                onChange={(e) => setAdmitNote(e.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button disabled={busy} onClick={admit}>
                {busy ? 'Admitting…' : 'Admit without payment'}
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => setAdmitFor(null)}>
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(childDialog)} onOpenChange={(open) => !open && setChildDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{childDialog?.id ? 'Edit child' : 'Add a child'}</DialogTitle>
          </DialogHeader>
          {childDialog && (
            <form onSubmit={saveChild} className="space-y-3">
              {!childDialog.id && actor === 'operator' && (
                <div className="flex items-center gap-1.5 bg-slate-100 p-0.5 rounded-lg text-xs mb-3">
                  <button
                    type="button"
                    onClick={() => setChildDialog({ ...childDialog, mode: 'new' })}
                    className={`flex-1 px-2.5 py-1 rounded-md font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                      childDialog.mode !== 'existing'
                        ? 'bg-white text-[var(--navy)] shadow-xs'
                        : 'text-slate-600 hover:text-[var(--navy)]'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    New student
                  </button>
                  <button
                    type="button"
                    onClick={() => setChildDialog({ ...childDialog, mode: 'existing' })}
                    className={`flex-1 px-2.5 py-1 rounded-md font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                      childDialog.mode === 'existing'
                        ? 'bg-white text-[var(--navy)] shadow-xs'
                        : 'text-slate-600 hover:text-[var(--navy)]'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Select existing student
                    {unassignedStudents.length > 0 && (
                      <span className="rounded-full bg-slate-200 px-1.5 py-0.2 text-[10px] font-bold text-slate-700">
                        {unassignedStudents.length}
                      </span>
                    )}
                  </button>
                </div>
              )}

              {childDialog.mode === 'existing' && !childDialog.id ? (
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">
                      Choose an unassigned student in your school roster
                    </span>
                    {unassignedStudents.length > 0 ? (
                      <select
                        value={childDialog.selectedStudentId || ''}
                        onChange={(e) =>
                          setChildDialog({ ...childDialog, selectedStudentId: e.target.value })
                        }
                        className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)] font-medium"
                        required
                      >
                        <option value="">Select unassigned student…</option>
                        {unassignedStudents.map((s) => (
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

                  {(() => {
                    const picked = unassignedStudents.find((s) => s.id === childDialog.selectedStudentId)
                    if (!picked) return null
                    return (
                      <div className="flex items-center gap-2 rounded-md bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <div>
                          <span className="font-bold">{picked.first_name} {picked.last_name}</span>
                          {picked.grade_level && <span className="ml-1 text-emerald-800">· Grade {picked.grade_level}</span>}
                          <p className="text-[11px] text-emerald-700">
                            This student will be linked to this family.
                          </p>
                        </div>
                      </div>
                    )
                  })()}
                </div>
              ) : (
                <ChildFields
                  form={childDialog.form}
                  onChange={(form) => setChildDialog({ ...childDialog, form })}
                  grades={grades}
                  currency={currency}
                  requireGrade={!childDialog.id}
                  lockGrade={
                    Boolean(childDialog.id) &&
                    family.children.find((c) => c.id === childDialog.id)?.admission === 'pending_payment'
                  }
                />
              )}

              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : childDialog.id ? 'Save' : childDialog.mode === 'existing' ? 'Link student' : 'Add child'}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

export { ChildFields, emptyChild, initials, type ChildForm }
