'use client'

import InviteActions from '@/components/InviteActions'
import { useState } from 'react'
import { Mail, Plus, Trash2, UserRoundCheck, UsersRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getArchetypeVocabulary } from '@/lib/archetype-taxonomy'
import type { SchoolArchetype } from '@/lib/modules'
import type { StaffMember } from '@/lib/staff'

const emptyForm = { name: '', email: '' }

export default function StaffClient({
  initialStaff,
  classNames = {},
  compact = false,
  linkedRecordId,
  schoolModel = 'custom',
}: {
  initialStaff: StaffMember[]
  // Class names each teacher teaches, by staff member id.
  classNames?: Record<string, string[]>
  compact?: boolean
  linkedRecordId?: string
  schoolModel?: SchoolArchetype
}) {
  const vocabulary = getArchetypeVocabulary(schoolModel)
  const educator = vocabulary.educatorSingular.toLowerCase()
  const educators = vocabulary.educatorPlural.toLowerCase()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | StaffMember['status']>('all')
  const [staff, setStaff] = useState(initialStaff)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [removeTarget, setRemoveTarget] = useState<StaffMember | null>(null)
  const [removing, setRemoving] = useState(false)

  const refreshStaff = async () => {
    const res = await fetch('/api/staff')
    const data = await res.json()
    setStaff(data.staff || [])
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')

    const res = await fetch('/api/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Could not add staff member.')
      setSaving(false)
      return
    }

    const savedEmail = form.email.trim()
    await refreshStaff()
    setForm(emptyForm)
    setShowModal(false)
    setSaving(false)
    setActionError('')
    setNotice(`Guide added and invitation emailed to ${savedEmail}`)
  }

  const updateStatus = async (id: string, status: StaffMember['status']) => {
    setActionError('')
    const res = await fetch('/api/staff', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setActionError(data.error || 'Could not update this teacher. Please try again.')
      return false
    }
    setStaff((current) => current.map((member) => member.id === id ? { ...member, status } : member))
    return true
  }

  const deleteStaff = async (id: string) => {
    setRemoving(true)
    setActionError('')
    const res = await fetch(`/api/staff?id=${id}`, { method: 'DELETE' })
    setRemoving(false)
    setRemoveTarget(null)
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setActionError(data.error || 'Could not delete this teacher. Please try again.')
      return
    }
    setStaff((current) => current.filter((member) => member.id !== id))
  }

  const term = search.trim().toLowerCase()
  const filteredStaff = staff.filter((member) =>
    (status === 'all' || member.status === status) &&
    (!term || `${member.name || ''} ${member.email}`.toLowerCase().includes(term)),
  )

  return (
    <div className={compact ? 'space-y-4' : 'mx-auto max-w-6xl space-y-6 p-4 md:p-8'}>
      {!compact && (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[var(--navy)]">{vocabulary.educatorPlural}</h1>
            <p className="mt-1 text-sm text-[var(--slate)]">
              {staff.filter((member) => member.status === 'active').length} active
              {staff.some((member) => member.status === 'invited') &&
                ` · ${staff.filter((member) => member.status === 'invited').length} invited`}
              {staff.some((member) => member.status === 'inactive') &&
                ` · ${staff.filter((member) => member.status === 'inactive').length} inactive`}
            </p>
          </div>
          <Button onClick={() => setShowModal(true)}><Plus className="mr-2 h-4 w-4" />Add {educator}</Button>
        </div>
      )}

      {actionError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {actionError}
        </p>
      )}

      {notice && (
        <p
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-soft)] px-4 py-2.5 text-sm text-[var(--navy)]"
        >
          <span>{notice}</span>
          <button
            type="button"
            className="text-xs text-[var(--slate)] hover:text-[var(--navy)]"
            onClick={() => setNotice('')}
          >
            Dismiss
          </button>
        </p>
      )}

      {compact && (
        <div className="flex items-center justify-between pb-2">
          <div>
            <h3 className="font-semibold text-[var(--navy)]">{vocabulary.educatorPlural}</h3>
            <p className="text-xs text-slate-500">
              {staff.length} {staff.length === 1 ? educator : educators} linked or invited to this school
            </p>
          </div>
          <Button onClick={() => setShowModal(true)} size="sm" className="bg-[var(--navy)] text-white hover:bg-[var(--navy)]/90">
            <Plus className="mr-1.5 h-4 w-4" />
            Add {educator}
          </Button>
        </div>
      )}

      {!compact && staff.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="space-y-1">
            <span className="block text-xs font-semibold">Search</span>
            <Input type="search" placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="block text-xs font-semibold">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm">
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="invited">Invited</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
        </div>
      )}
      {staff.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center">
            <UsersRound className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">No {educators} linked yet</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">Add a {educator} by email. If they already have an account, Doodlepad will link it to this school.</p>
            <Button className="mt-5" onClick={() => setShowModal(true)}><Plus className="mr-2 h-4 w-4" />Add first {educator}</Button>
          </CardContent>
        </Card>
      ) : filteredStaff.length === 0 ? (
        <p className="rounded-[13px] border border-[var(--line)] bg-white p-5 text-sm text-[var(--slate)]">No matching {educators}.</p>
      ) : (
        <div className="space-y-3">
          {filteredStaff.map((member) => (
            <Card
              key={member.id}
              id={`record-${member.id}`}
              className={`scroll-mt-4 ${member.id === linkedRecordId ? 'ring-2 ring-[var(--emerald)] ring-offset-2' : ''}`}
            >
              <CardContent className="p-5">
                <div className="flex items-center gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--role-teacher)]">
                    <UserRoundCheck className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="font-bold text-[var(--navy)]">{member.name || 'Teacher'}</h2>
                      <Badge variant={member.status === 'active' ? 'success' : 'secondary'}>{member.status}</Badge>
                    </div>
                    <p className="mt-1 flex items-center gap-2 text-sm text-[var(--slate)]"><Mail className="h-3.5 w-3.5" />{member.email}</p>
                    {!compact && (
                      <p className="mt-1 text-sm text-[var(--slate)]">
                        {classNames[member.id]?.length
                          ? `Teaches: ${classNames[member.id].join(', ')}`
                          : 'Not assigned to a class yet'}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {member.status === 'invited' && (
                      <InviteActions target={{ kind: 'teacher', staffId: member.id }} invited />
                    )}
                    {member.status !== 'active' && <Button size="sm" variant="outline" onClick={() => updateStatus(member.id, 'active')}>Mark active</Button>}
                    {member.status !== 'inactive' && <Button size="sm" variant="outline" onClick={() => updateStatus(member.id, 'inactive')}>Deactivate</Button>}
                    <button aria-label={`Delete ${member.name || member.email}`} onClick={() => setRemoveTarget(member)} className="rounded-md p-2 text-[var(--slate-light)] transition-colors hover:text-red-500">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={Boolean(removeTarget)} onOpenChange={(open) => !open && setRemoveTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Delete {removeTarget?.name || removeTarget?.email}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm leading-6 text-[var(--slate)]">
            This removes the teacher from your school, and any classes they teach will need a new teacher.
            It can’t be undone. To keep their record and just pause access, deactivate them instead.
          </p>
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setRemoveTarget(null)} disabled={removing}>Cancel</Button>
            {removeTarget && removeTarget.status !== 'inactive' && (
              <Button
                variant="outline"
                disabled={removing}
                onClick={async () => {
                  const target = removeTarget
                  setRemoveTarget(null)
                  await updateStatus(target.id, 'inactive')
                }}
              >
                Deactivate instead
              </Button>
            )}
            <Button variant="destructive" disabled={removing} onClick={() => removeTarget && deleteStaff(removeTarget.id)}>
              {removing ? 'Deleting…' : 'Delete permanently'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add teacher</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Name</label>
              <Input value={form.name} onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))} placeholder="Teacher name" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Email *</label>
              <Input type="email" value={form.email} onChange={(e) => setForm((current) => ({ ...current, email: e.target.value }))} placeholder="teacher@example.com" required />
            </div>
            {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-4 text-sm leading-6 text-[var(--slate)]">
              An invitation email with a 14-day join link is sent automatically. You can also resend or copy the link from the list anytime.
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setShowModal(false)}>Cancel</Button>
              <Button type="submit" className="flex-1" disabled={saving}>{saving ? 'Saving...' : 'Add teacher'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
