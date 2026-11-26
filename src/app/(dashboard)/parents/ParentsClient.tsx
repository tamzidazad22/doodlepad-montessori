'use client'

import { useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MessageSquare, Plus, Pin, Trash2 } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { BODY_MAX, TITLE_MAX, isExpired } from '@/lib/announcements'
import TemplateTools from '@/components/messaging/TemplateTools'
import { RichContentEditor } from '@/components/ui/RichContentEditor'
import { RichContentRenderer } from '@/components/ui/RichContentRenderer'

interface Announcement {
  id: string
  title: string
  body: string
  audience: 'all' | 'parents' | 'students'
  is_pinned: boolean
  expires_at?: string | null
  class_id?: string | null
  created_at: string
}
const AUDIENCE_OPTIONS = [
  { value: 'all', label: 'Everyone' },
  { value: 'parents', label: 'Parents Only' },
  { value: 'students', label: 'Students Only' },
]
type AudienceType = 'all' | 'parents' | 'students'
const WHOLE_SCHOOL = 'school'
type FormState = {
  title: string
  body: string
  audience: AudienceType
  /** 'school' for everyone, or the id of the one class this is for */
  class_id: string
  is_pinned: boolean
  /** yyyy-mm-dd, empty for no end date */
  ends_on: string
  /** also email the families when this is first posted */
  notify: boolean
}
const emptyForm: FormState = {
  title: '',
  body: '',
  audience: 'all',
  class_id: WHOLE_SCHOOL,
  is_pinned: false,
  ends_on: '',
  notify: false,
}
const localDate = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** An announcement ends at the close of the chosen day, in the operator's own time zone. */
const endOfDayIso = (day: string) => new Date(`${day}T23:59:59`).toISOString()
interface Props {
  initialAnnouncements: Announcement[]
  classes: { id: string; name: string }[]
  /** 'class' is for a teacher: they post only to their own classes and edit only those posts. */
  scope?: 'school' | 'class'
}

/** The school's announcements: write, edit, pin, set an end date, and optionally email families. */
export default function ParentsClient({ initialAnnouncements, classes, scope = 'school' }: Props) {
  const classOnly = scope === 'class'
  /** The operator manages everything; a teacher manages only posts for their own classes. */
  const canManage = (ann: Announcement) => !classOnly || Boolean(ann.class_id)
  const [announcements, setAnnouncements] = useState<Announcement[]>(initialAnnouncements)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)

  const fetchAnnouncements = useCallback(async () => {
    const res = await fetch('/api/announcements')
    const data = await res.json()
    setAnnouncements(data.announcements || [])
  }, [])

  const [editingId, setEditingId] = useState<string | null>(null)
  const [announcementError, setAnnouncementError] = useState('')
  const [sentNote, setSentNote] = useState('')

  const openAnnouncement = (ann: Announcement | null) => {
    setAnnouncementError('')
    setEditingId(ann?.id ?? null)
    setForm(
      ann
        ? {
            title: ann.title,
            body: ann.body,
            audience: ann.audience,
            class_id: ann.class_id ?? WHOLE_SCHOOL,
            is_pinned: ann.is_pinned,
            ends_on: ann.expires_at ? localDate(ann.expires_at) : '',
            notify: false,
          }
        : { ...emptyForm, class_id: classOnly ? (classes[0]?.id ?? WHOLE_SCHOOL) : WHOLE_SCHOOL },
    )
    setShowModal(true)
  }

  const saveAnnouncement = async (id: string | null, body: Record<string, unknown>) => {
    const res = await fetch(id ? `/api/announcements?id=${id}` : '/api/announcements', {
      method: id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.announcement) return data.error || 'That did not save. Please try again.'
    await fetchAnnouncements()
    if (data.emailNote) setSentNote(data.emailNote)
    else if (data.emailed)
      setSentNote(
        `Announcement posted. Emailing ${data.emailed} ${data.emailed === 1 ? 'family' : 'families'}.`,
      )
    else setSentNote('')
    return ''
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setAnnouncementError('')
    const { ends_on, notify, class_id, ...fields } = form
    // Only send an end date when one is set or is being cleared, so the field stays optional.
    const body: Record<string, unknown> = { ...fields }
    // The class is chosen when posting and cannot be changed afterwards.
    if (!editingId && class_id !== WHOLE_SCHOOL) body.class_id = class_id
    if (ends_on) body.expires_at = endOfDayIso(ends_on)
    else if (editingId) body.expires_at = null
    setSentNote('')
    // Emails go out only when an announcement is first posted, never when it is edited.
    if (!editingId && notify) body.notify = true
    const error = await saveAnnouncement(editingId, body).catch(
      () => 'That did not save. Check your connection and try again.',
    )
    setSaving(false)
    if (error) return setAnnouncementError(error)
    setShowModal(false)
    setForm(emptyForm)
  }

  const togglePin = async (ann: Announcement) => {
    const error = await saveAnnouncement(ann.id, {
      is_pinned: !ann.is_pinned,
    }).catch(() => 'That did not save. Check your connection and try again.')
    if (error) alert(error)
  }

  const handleDelete = async (id: string) => {
    await fetch(`/api/announcements?id=${id}`, { method: 'DELETE' })
    setAnnouncements((prev) => prev.filter((a) => a.id !== id))
  }

  const audienceColors: Record<string, 'default' | 'secondary' | 'outline'> = {
    all: 'default',
    parents: 'secondary',
    students: 'outline',
  }
  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {classOnly ? 'Messages' : 'Announcements'}
          </h1>
          <p className="text-gray-500 mt-1">
            {classOnly
              ? 'School announcements, and updates you send to the families of your classes.'
              : 'Share updates with your school community.'}
          </p>
        </div>
        <Button disabled={classOnly && classes.length === 0} onClick={() => openAnnouncement(null)}>
          <Plus className="h-4 w-4 mr-2" />
          New Announcement
        </Button>
      </div>

      {sentNote && (
        <p
          role="status"
          className="mb-4 rounded-lg bg-[var(--emerald-tint)] px-4 py-3 text-sm text-[var(--emerald-dark)]"
        >
          {sentNote}
        </p>
      )}

      {announcements.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
          <MessageSquare className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">No announcements yet</p>
          <p className="text-gray-400 text-sm mt-1">
            {classOnly
              ? classes.length
                ? 'Send an update to the families of one of your classes.'
                : 'You can message families once you are assigned to a class.'
              : 'Send updates to parents and students.'}
          </p>
          {(!classOnly || classes.length > 0) && (
            <Button className="mt-4" onClick={() => openAnnouncement(null)}>
              <Plus className="h-4 w-4 mr-2" />
              Create First Announcement
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.map((ann) => (
            <Card
              key={ann.id}
              className={ann.is_pinned ? 'border-[var(--emerald)] bg-[var(--emerald-tint)]' : ''}
            >
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      {ann.is_pinned && (
                        <Pin className="h-3.5 w-3.5 flex-shrink-0 text-[var(--emerald-dark)]" />
                      )}
                      <h3 className="font-semibold text-gray-900">{ann.title}</h3>
                      {ann.is_pinned && <Badge variant="warning">Important</Badge>}
                      {ann.class_id ? (
                        <Badge variant="secondary" className="text-xs">
                          {classes.find((c) => c.id === ann.class_id)?.name ?? 'A class'} · parents
                        </Badge>
                      ) : (
                        <Badge variant={audienceColors[ann.audience]} className="text-xs">
                          {AUDIENCE_OPTIONS.find((o) => o.value === ann.audience)?.label}
                        </Badge>
                      )}
                      {isExpired(ann) && <Badge variant="secondary">Ended</Badge>}
                    </div>
                    <RichContentRenderer content={ann.body} className="mb-3" />
                    <p className="text-xs text-gray-400">
                      {formatDistanceToNow(new Date(ann.created_at), {
                        addSuffix: true,
                      })}
                      {ann.expires_at && !isExpired(ann)
                        ? ` · ends ${new Date(ann.expires_at).toLocaleDateString()}`
                        : ''}
                    </p>
                  </div>
                  {canManage(ann) && (
                  <div className="flex flex-shrink-0 items-center gap-1">
                    <Button variant="outline" size="sm" onClick={() => togglePin(ann)}>
                      {ann.is_pinned ? 'Unpin' : 'Pin'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openAnnouncement(ann)}>
                      Edit
                    </Button>
                    <button
                      aria-label={`Delete ${ann.title}`}
                      onClick={() => handleDelete(ann.id)}
                      className="text-gray-400 hover:text-red-500 transition-colors p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit announcement' : 'New Announcement'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            {!editingId && !classOnly && (
              <TemplateTools
                kind="announcement"
                current={{ title: form.title, body: form.body }}
                audience={form.audience}
                onApply={(t) =>
                  setForm((f) => ({
                    ...f,
                    title: t.title.slice(0, TITLE_MAX),
                    body: t.body,
                    audience: f.class_id === WHOLE_SCHOOL && t.audience ? t.audience : f.audience,
                  }))
                }
              />
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
              <Input
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. No school Friday, Field trip reminder..."
                maxLength={TITLE_MAX}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Message *</label>
              <RichContentEditor
                value={form.body}
                onChange={(body) => setForm((f) => ({ ...f, body }))}
                maxLength={BODY_MAX}
                placeholder="Write your announcement here..."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Send To</label>
                {form.class_id === WHOLE_SCHOOL ? (
                  <Select
                    value={form.audience}
                    onValueChange={(v) => setForm((f) => ({ ...f, audience: v as AudienceType }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {AUDIENCE_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="flex h-10 items-center text-sm text-gray-600">Parents of the class</p>
                )}
              </div>
              <div className="flex items-end pb-0.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_pinned}
                    onChange={(e) => setForm((f) => ({ ...f, is_pinned: e.target.checked }))}
                    className="h-4 w-4 rounded accent-[var(--emerald)]"
                  />
                  <span className="text-sm font-medium text-gray-700">Mark as important</span>
                </label>
              </div>
            </div>
            {(classes.length > 0 || form.class_id !== WHOLE_SCHOOL) && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">For</label>
                {editingId ? (
                  <p className="text-sm text-gray-600">
                    {form.class_id === WHOLE_SCHOOL
                      ? 'The whole school'
                      : (classes.find((c) => c.id === form.class_id)?.name ?? 'One class')}
                    . Who it is for cannot be changed after posting.
                  </p>
                ) : (
                  <Select
                    value={form.class_id}
                    onValueChange={(v) => setForm((f) => ({ ...f, class_id: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {!classOnly && <SelectItem value={WHOLE_SCHOOL}>The whole school</SelectItem>}
                      {classes.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Stop showing after (optional)
              </label>
              <Input
                type="date"
                value={form.ends_on}
                min={localDate(new Date().toISOString())}
                onChange={(e) => setForm((f) => ({ ...f, ends_on: e.target.value }))}
              />
            </div>
            {!editingId && form.audience !== 'students' && (
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.notify}
                  onChange={(e) => setForm((f) => ({ ...f, notify: e.target.checked }))}
                  className="h-4 w-4 rounded accent-[var(--emerald)]"
                />
                <span className="text-sm font-medium text-gray-700">Also email families</span>
              </label>
            )}
            {announcementError && (
              <p role="alert" className="text-sm text-red-700">
                {announcementError}
              </p>
            )}
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setShowModal(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={saving}>
                {saving ? 'Saving...' : editingId ? 'Save changes' : 'Send Announcement'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
