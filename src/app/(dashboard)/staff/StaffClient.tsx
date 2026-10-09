'use client'

import { useState } from 'react'
import { Check, Copy, Mail, Plus, Trash2, UserRoundCheck, UsersRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { StaffMember } from '@/lib/staff'

const emptyForm = { name: '', email: '' }

export default function StaffClient({
  initialStaff,
  compact = false,
}: {
  initialStaff: StaffMember[]
  compact?: boolean
}) {
  const [staff, setStaff] = useState(initialStaff)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)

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

    await refreshStaff()
    setForm(emptyForm)
    setShowModal(false)
    setSaving(false)
  }

  const updateStatus = async (id: string, status: StaffMember['status']) => {
    await fetch('/api/staff', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
    setStaff((current) => current.map((member) => member.id === id ? { ...member, status } : member))
  }

  const deleteStaff = async (id: string) => {
    await fetch(`/api/staff?id=${id}`, { method: 'DELETE' })
    setStaff((current) => current.filter((member) => member.id !== id))
  }

  const copyInviteLink = async (member: StaffMember) => {
    const link = `${window.location.origin}/guide-signup?invite=${member.id}`
    await navigator.clipboard.writeText(link)
    setCopiedId(member.id)
    setTimeout(() => setCopiedId(null), 2500)
  }

  return (
    <div className={compact ? 'space-y-4' : 'p-8'}>
      {!compact && (
        <>
          <div className="mb-8 flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-operator)]">Operator workspace</p>
              <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Staff</h1>
              <p className="mt-2 max-w-2xl text-[var(--slate)]">Link teacher/guide accounts to your school so they can plan lessons and publish assignments.</p>
            </div>
            <Button onClick={() => setShowModal(true)}><Plus className="mr-2 h-4 w-4" />Add guide</Button>
          </div>

          <div className="grid grid-cols-3 gap-4 mb-6">
            {[
              { label: 'Total staff', value: staff.length },
              { label: 'Active guides', value: staff.filter((member) => member.status === 'active').length },
              { label: 'Invited', value: staff.filter((member) => member.status === 'invited').length },
            ].map((stat) => (
              <Card key={stat.label}>
                <CardContent className="p-4">
                  <p className="mb-1 text-xs text-[var(--slate)]">{stat.label}</p>
                  <p className="text-2xl font-bold text-[var(--navy)]">{stat.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      {compact && (
        <div className="flex items-center justify-between pb-2">
          <div>
            <h3 className="font-semibold text-[var(--navy)]">Guides & teachers</h3>
            <p className="text-xs text-slate-500">
              {staff.length} guide{staff.length === 1 ? '' : 's'} linked or invited to this school
            </p>
          </div>
          <Button onClick={() => setShowModal(true)} size="sm" className="bg-[var(--navy)] text-white hover:bg-[var(--navy)]/90">
            <Plus className="mr-1.5 h-4 w-4" />
            Add guide
          </Button>
        </div>
      )}

      {staff.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center">
            <UsersRound className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">No guides linked yet</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">Add a teacher or guide by email. If they already have an account, Doodlepad will link it to this school.</p>
            <Button className="mt-5" onClick={() => setShowModal(true)}><Plus className="mr-2 h-4 w-4" />Add first guide</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {staff.map((member) => (
            <Card key={member.id}>
              <CardContent className="p-5">
                <div className="flex items-center gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--role-guide)]">
                    <UserRoundCheck className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="font-bold text-[var(--navy)]">{member.name || 'Guide'}</h2>
                      <Badge variant={member.status === 'active' ? 'success' : 'secondary'}>{member.status}</Badge>
                    </div>
                    <p className="mt-1 flex items-center gap-2 text-sm text-[var(--slate)]"><Mail className="h-3.5 w-3.5" />{member.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => copyInviteLink(member)}>
                      {copiedId === member.id ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
                      {copiedId === member.id ? 'Copied' : 'Invite link'}
                    </Button>
                    {member.status !== 'active' && <Button size="sm" variant="outline" onClick={() => updateStatus(member.id, 'active')}>Mark active</Button>}
                    {member.status !== 'inactive' && <Button size="sm" variant="outline" onClick={() => updateStatus(member.id, 'inactive')}>Deactivate</Button>}
                    <button onClick={() => deleteStaff(member.id)} className="rounded-md p-2 text-[var(--slate-light)] transition-colors hover:text-red-500">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add teacher / guide</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Name</label>
              <Input value={form.name} onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))} placeholder="Guide name" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Email *</label>
              <Input type="email" value={form.email} onChange={(e) => setForm((current) => ({ ...current, email: e.target.value }))} placeholder="guide@example.com" required />
            </div>
            {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-4 text-sm leading-6 text-[var(--slate)]">
              After adding the guide, copy their invite link from the staff list and send it to them. If this email already has an account, it will be linked as an active guide.
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setShowModal(false)}>Cancel</Button>
              <Button type="submit" className="flex-1" disabled={saving}>{saving ? 'Saving...' : 'Add guide'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
