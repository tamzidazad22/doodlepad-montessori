'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  PICKUP_RELATIONSHIP_VALUES,
  PICKUP_RELATIONSHIPS,
  pickupRelationshipLabel,
  type AuthorizedPickup,
  type PickupRelationship,
} from '@/lib/authorized-pickups'

const label = 'mb-1 block text-sm font-medium text-[var(--navy)]'
const selectClass =
  'h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[var(--emerald)]'

type ChildOption = { id: string; name: string }

type PickupForm = {
  name: string
  relationship: PickupRelationship
  phone: string
  notes: string
  is_emergency_contact: boolean
  student_ids: string[]
}

const emptyForm = (): PickupForm => ({
  name: '',
  relationship: 'grandparent',
  phone: '',
  notes: '',
  is_emergency_contact: false,
  student_ids: [],
})

export default function AuthorizedPickupsCard({
  familyId,
  familyName,
  children = [],
}: {
  familyId: string
  familyName?: string
  children?: ChildOption[]
}) {
  const [pickups, setPickups] = useState<AuthorizedPickup[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<{ id: string | null; form: PickupForm } | null>(null)

  const childName = new Map(children.map((c) => [c.id, c.name]))

  const load = async () => {
    try {
      const res = await fetch(`/api/parents/pickups?family_id=${encodeURIComponent(familyId)}`)
      if (res.ok) {
        const data = await res.json()
        setPickups(Array.isArray(data.pickups) ? data.pickups : [])
      }
    } catch {
      // Quiet fail; the card simply shows no pickups.
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [familyId])

  const openAdd = () => {
    setError('')
    setDialog({ id: null, form: emptyForm() })
  }

  const openEdit = (pickup: AuthorizedPickup) => {
    setError('')
    setDialog({
      id: pickup.id,
      form: {
        name: pickup.name,
        relationship: pickup.relationship,
        phone: pickup.phone,
        notes: pickup.notes,
        is_emergency_contact: pickup.is_emergency_contact,
        student_ids: pickup.student_ids || [],
      },
    })
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dialog) return
    setBusy(true)
    setError('')
    try {
      const body = { ...dialog.form, family_id: familyId, id: dialog.id || undefined }
      const res = await fetch('/api/parents/pickups', {
        method: dialog.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.pickup) {
        setError(data.error || 'That did not save. Please try again.')
        return
      }
      setPickups((prev) => {
        const next = prev.filter((p) => p.id !== data.pickup.id)
        return [data.pickup, ...next]
      })
      setDialog(null)
    } catch {
      setError('That did not save. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id: string) => {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/parents/pickups?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        setPickups((prev) => prev.filter((p) => p.id !== id))
      } else {
        const data = await res.json().catch(() => ({}))
        setError(data.error || 'That could not be removed.')
      }
    } catch {
      setError('That could not be removed. Check your connection.')
    } finally {
      setBusy(false)
    }
  }

  const toggleChild = (childId: string) => {
    if (!dialog) return
    const has = dialog.form.student_ids.includes(childId)
    setDialog({
      ...dialog,
      form: {
        ...dialog.form,
        student_ids: has
          ? dialog.form.student_ids.filter((id) => id !== childId)
          : [...dialog.form.student_ids, childId],
      },
    })
  }

  return (
    <section
      className="rounded-[13px] border border-[var(--line)] bg-white p-5"
      aria-label={familyName ? `${familyName} authorized pickups` : 'Authorized pickups'}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-[var(--navy)]">Authorized pickups</h2>
          <p className="text-sm text-[var(--slate)]">
            Trusted adults your school may release your children to.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={openAdd}>
          + Add Authorized Pickup
        </Button>
      </div>

      {error && !dialog && (
        <p role="alert" className="mb-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-[var(--slate)]">Loading authorized pickups…</p>
      ) : pickups.length === 0 ? (
        <p className="rounded-lg bg-[var(--bg)] px-4 py-3 text-sm text-[var(--slate)]">
          No authorized pickups yet. Add a grandparent, nanny, or trusted friend so your school knows
          who may collect your children.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)]">
          {pickups.map((pickup) => (
            <li key={pickup.id} className="px-4 py-3">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--navy)]">{pickup.name}</span>
                    <span className="rounded-md bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-medium text-[var(--slate)]">
                      {pickupRelationshipLabel(pickup.relationship)}
                    </span>
                    {pickup.is_emergency_contact && (
                      <span className="rounded-md bg-[var(--emerald-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--emerald-dark)]">
                        Emergency Contact
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-[var(--slate)]">
                    {pickup.phone || 'No phone on file'}
                    {pickup.student_ids && pickup.student_ids.length > 0 && childName.size > 0 && (
                      <>
                        {' · for '}
                        {pickup.student_ids
                          .map((id) => childName.get(id))
                          .filter(Boolean)
                          .join(', ')}
                      </>
                    )}
                  </p>
                  {pickup.notes && (
                    <p className="mt-1 text-xs text-[var(--slate)]">{pickup.notes}</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => openEdit(pickup)}>
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => remove(pickup.id)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={Boolean(dialog)} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{dialog?.id ? 'Edit authorized pickup' : 'Add authorized pickup'}</DialogTitle>
          </DialogHeader>
          {dialog && (
            <form onSubmit={save} className="space-y-3">
              <div>
                <label className={label} htmlFor="pickup-name">
                  Name
                </label>
                <Input
                  id="pickup-name"
                  value={dialog.form.name}
                  onChange={(e) => setDialog({ ...dialog, form: { ...dialog.form, name: e.target.value } })}
                  required
                  placeholder="e.g. Alice Johnson"
                />
              </div>
              <div>
                <label className={label} htmlFor="pickup-relationship">
                  Relationship
                </label>
                <select
                  id="pickup-relationship"
                  className={selectClass}
                  value={dialog.form.relationship}
                  onChange={(e) =>
                    setDialog({
                      ...dialog,
                      form: { ...dialog.form, relationship: e.target.value as PickupRelationship },
                    })
                  }
                >
                  {PICKUP_RELATIONSHIP_VALUES.map((value) => (
                    <option key={value} value={value}>
                      {PICKUP_RELATIONSHIPS[value]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={label} htmlFor="pickup-phone">
                  Phone
                </label>
                <Input
                  id="pickup-phone"
                  type="tel"
                  value={dialog.form.phone}
                  onChange={(e) => setDialog({ ...dialog, form: { ...dialog.form, phone: e.target.value } })}
                  placeholder="e.g. 555-0192"
                />
              </div>
              {children.length > 0 && (
                <div>
                  <span className={label}>For which children? (optional)</span>
                  <div className="flex flex-wrap gap-3">
                    {children.map((child) => (
                      <label
                        key={child.id}
                        className="flex items-center gap-2 text-sm text-[var(--navy)]"
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-[var(--line)]"
                          checked={dialog.form.student_ids.includes(child.id)}
                          onChange={() => toggleChild(child.id)}
                        />
                        {child.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label className={label} htmlFor="pickup-notes">
                  Notes
                </label>
                <Textarea
                  id="pickup-notes"
                  rows={2}
                  maxLength={500}
                  value={dialog.form.notes}
                  onChange={(e) => setDialog({ ...dialog, form: { ...dialog.form, notes: e.target.value } })}
                  placeholder="e.g. Only on Fridays; drives a blue sedan"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-[var(--navy)]">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-[var(--line)]"
                  checked={dialog.form.is_emergency_contact}
                  onChange={(e) =>
                    setDialog({
                      ...dialog,
                      form: { ...dialog.form, is_emergency_contact: e.target.checked },
                    })
                  }
                />
                Emergency contact
              </label>
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : dialog.id ? 'Save' : 'Add pickup'}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
