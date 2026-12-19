'use client'

import { useState, useCallback, useEffect, useMemo } from 'react'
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
import { MessageSquare, Plus, Pin, Trash2, Check, X } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { BODY_MAX, TITLE_MAX, isExpired, type Audience } from '@/lib/announcements'
import TemplateTools from '@/components/messaging/TemplateTools'
import { RichContentEditor } from '@/components/ui/RichContentEditor'
import { RichContentRenderer } from '@/components/ui/RichContentRenderer'
import { cn } from '@/lib/utils'

interface Announcement {
  id: string
  title: string
  body: string
  audience: Audience
  is_pinned: boolean
  expires_at?: string | null
  class_id?: string | null
  created_at: string
}
const AUDIENCE_OPTIONS: { value: Audience; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'parents', label: 'Parents Only' },
  { value: 'students', label: 'Students Only' },
  { value: 'staff', label: 'Staff & Teachers' },
]
type AudienceType = Audience
const WHOLE_SCHOOL = 'school'

export const PRESET_ANNOUNCEMENT_CATEGORIES = [
  'General',
  'Voucher Families',
  'Tuition Aid',
  'Field Trip',
] as const

export function parseTitleAndCategory(rawTitle: string): { category: string | null; cleanTitle: string } {
  const match = rawTitle.match(/^\[([^\]]+)\]\s*(.*)$/)
  if (match) {
    return { category: match[1].trim(), cleanTitle: match[2].trim() }
  }
  return { category: null, cleanTitle: rawTitle }
}

type FormState = {
  title: string
  category: string
  customCategory: string
  body: string
  audience: AudienceType
  /** IDs of classes selected for class-targeted broadcasting */
  selected_class_ids: string[]
  is_pinned: boolean
  /** yyyy-mm-dd, empty for no end date */
  ends_on: string
  /** also email the families or staff when this is first posted */
  notify: boolean
}
const emptyForm: FormState = {
  title: '',
  category: 'General',
  customCategory: '',
  body: '',
  audience: 'all',
  selected_class_ids: [],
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
  classes: Array<{ id: string; name: string; program_id?: string | null }>
  programs?: Array<{ id: string; name: string }>
  isMultiProgramEnabled?: boolean
  /** 'class' is for a teacher: they post only to their own classes and edit only those posts. */
  scope?: 'school' | 'class'
}

/** The school's announcements: write, edit, pin, set an end date, and optionally email families. */
export default function ParentsClient({ initialAnnouncements, classes, programs = [], isMultiProgramEnabled: isMultiProgEnabled = false, scope = 'school' }: Props) {
  const classOnly = scope === 'class'
  /** The operator manages everything; a teacher manages only posts for their own classes. */
  const canManage = (ann: Announcement) => !classOnly || Boolean(ann.class_id)
  const [announcements, setAnnouncements] = useState<Announcement[]>(initialAnnouncements)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [targetModeRaw, setTargetModeRaw] = useState<'school' | 'program' | 'classes'>('school')
  const targetMode = !isMultiProgEnabled && targetModeRaw === 'program' ? 'school' : targetModeRaw
  const setTargetMode = setTargetModeRaw
  const [selectedProgramIds, setSelectedProgramIds] = useState<string[]>([])

  const fetchAnnouncements = useCallback(async () => {
    const res = await fetch('/api/announcements')
    const data = await res.json()
    setAnnouncements(data.announcements || [])
  }, [])

  const [editingId, setEditingId] = useState<string | null>(null)
  const [announcementError, setAnnouncementError] = useState('')
  const [sentNote, setSentNote] = useState('')
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all')

  useEffect(() => {
    if (sentNote) {
      const timer = setTimeout(() => {
        setSentNote('')
      }, 2000)
      return () => clearTimeout(timer)
    }
  }, [sentNote])

  const openAnnouncement = (ann: Announcement | null) => {
    setAnnouncementError('')
    setEditingId(ann?.id ?? null)
    if (ann) {
      const parsed = parseTitleAndCategory(ann.title)
      const isPreset = PRESET_ANNOUNCEMENT_CATEGORIES.some(
        (c) => c.toLowerCase() === (parsed.category || '').toLowerCase()
      )
      setTargetMode(ann.class_id ? 'classes' : 'school')
      setSelectedProgramIds([])
      setForm({
        title: parsed.cleanTitle,
        category: parsed.category ? (isPreset ? parsed.category : 'custom') : 'General',
        customCategory: parsed.category && !isPreset ? parsed.category : '',
        body: ann.body,
        audience: ann.audience,
        selected_class_ids: ann.class_id ? [ann.class_id] : [],
        is_pinned: ann.is_pinned,
        ends_on: ann.expires_at ? localDate(ann.expires_at) : '',
        notify: false,
      })
    } else {
      setTargetMode(classOnly ? 'classes' : 'school')
      setSelectedProgramIds([])
      setForm({
        ...emptyForm,
        selected_class_ids: classOnly ? (classes.length > 0 ? [classes[0].id] : []) : [],
      })
    }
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
        `Announcement posted. Emailing ${data.emailed} ${form.audience === 'staff' ? (data.emailed === 1 ? 'staff member' : 'staff members') : (data.emailed === 1 ? 'family' : 'families')}.`,
      )
    else setSentNote('')
    return ''
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setAnnouncementError('')
    const { ends_on, notify, selected_class_ids, category, customCategory, title, ...fields } = form

    if (!editingId && classOnly && selected_class_ids.length === 0) {
      setSaving(false)
      return setAnnouncementError('Please select at least one class.')
    }

    if (!editingId && !classOnly && targetMode === 'program') {
      if (selectedProgramIds.length === 0) {
        setSaving(false)
        return setAnnouncementError('Please select at least one program.')
      }
      if (selected_class_ids.length === 0) {
        setSaving(false)
        return setAnnouncementError('Please select at least one cohort in the selected program(s).')
      }
    }

    const finalCategory = category === 'custom' ? customCategory.trim() : category
    const formattedTitle =
      finalCategory && finalCategory !== 'General'
        ? `[${finalCategory}] ${title.trim()}`
        : title.trim()

    // Only send an end date when one is set or is being cleared, so the field stays optional.
    const body: Record<string, unknown> = { ...fields, title: formattedTitle }
    // Target classes are chosen when posting and cannot be changed afterwards.
    if (!editingId) {
      if (form.audience === 'staff') {
        body.audience = 'staff'
      } else if (selected_class_ids.length > 0) {
        if (selected_class_ids.length === 1) {
          body.class_id = selected_class_ids[0]
        } else {
          body.class_ids = selected_class_ids
          body.class_id = selected_class_ids[0]
        }
        body.audience = 'parents'
      }
    }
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
    staff: 'outline',
  }
  const availableCategories = useMemo(() => {
    const set = new Set<string>()
    for (const ann of announcements) {
      const { category } = parseTitleAndCategory(ann.title)
      if (category) set.add(category)
    }
    return Array.from(set)
  }, [announcements])

  const filteredAnnouncements = useMemo(() => {
    if (selectedCategoryFilter === 'all') return announcements
    return announcements.filter((ann) => {
      const { category } = parseTitleAndCategory(ann.title)
      return (category || 'General').toLowerCase() === selectedCategoryFilter.toLowerCase()
    })
  }, [announcements, selectedCategoryFilter])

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
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-[var(--emerald-tint)] px-4 py-3 text-sm text-[var(--emerald-dark)]"
        >
          <span>{sentNote}</span>
          <button
            type="button"
            onClick={() => setSentNote('')}
            aria-label="Dismiss notification"
            className="inline-flex shrink-0 rounded p-1 hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {availableCategories.length > 0 && announcements.length > 0 && (
        <div className="mb-4 flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <span className="text-gray-400 font-semibold mr-1 uppercase tracking-wider text-[11px]">Filter:</span>
          <button
            type="button"
            onClick={() => setSelectedCategoryFilter('all')}
            className={cn(
              "rounded-lg px-2.5 py-1 font-medium transition-colors border",
              selectedCategoryFilter === 'all'
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
            )}
          >
            All ({announcements.length})
          </button>
          {availableCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategoryFilter(cat)}
              className={cn(
                "rounded-lg px-2.5 py-1 font-medium transition-colors border",
                selectedCategoryFilter.toLowerCase() === cat.toLowerCase()
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
              )}
            >
              {cat}
            </button>
          ))}
        </div>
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
          {filteredAnnouncements.map((ann) => {
            const { category: parsedCategory, cleanTitle } = parseTitleAndCategory(ann.title)
            return (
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
                        <h3 className="font-semibold text-gray-900">{cleanTitle}</h3>
                        {parsedCategory && (
                          <Badge variant="outline" className="text-xs border-emerald-200 bg-emerald-50 text-emerald-800 font-medium">
                            {parsedCategory}
                          </Badge>
                        )}
                        {ann.is_pinned && <Badge variant="warning">Important</Badge>}
                        {ann.class_id ? (
                          <Badge variant="secondary" className="text-xs">
                            {classes.find((c) => c.id === ann.class_id)?.name ?? 'A class'} · {ann.audience === 'staff' ? 'staff' : 'parents'}
                          </Badge>
                        ) : ann.audience === 'staff' ? (
                          <Badge variant="outline" className="text-xs border-purple-300 bg-purple-50 text-purple-800 font-bold">
                            Staff & Teachers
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
            )
          })}
        </div>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-4xl max-h-[92vh] w-[95vw] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit announcement' : 'New Announcement'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            {!editingId && !classOnly && (
              <TemplateTools
                kind="announcement"
                current={{ title: form.title, body: form.body }}
                audience={form.audience === 'staff' ? undefined : form.audience}
                onApply={(t) =>
                  setForm((f) => ({
                    ...f,
                    title: t.title.slice(0, TITLE_MAX),
                    body: t.body,
                    audience:
                      f.selected_class_ids.length === 0 && t.audience ? t.audience : f.audience,
                  }))
                }
              />
            )}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                Category / Tag
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESET_ANNOUNCEMENT_CATEGORIES.map((cat) => {
                  const isSelected = form.category === cat
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, category: cat }))}
                      className={cn(
                        "rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors",
                        isSelected
                          ? "border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm"
                          : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                      )}
                    >
                      {cat}
                    </button>
                  )
                })}
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, category: 'custom' }))}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors",
                    form.category === 'custom'
                      ? "border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm"
                      : "border-dashed border-gray-300 bg-white text-gray-500 hover:bg-gray-50"
                  )}
                >
                  + Custom Tag
                </button>
              </div>
              {form.category === 'custom' && (
                <Input
                  value={form.customCategory}
                  onChange={(e) => setForm((f) => ({ ...f, customCategory: e.target.value }))}
                  placeholder="e.g. Winter Camp, Volunteer, Montessori..."
                  className="mt-2 text-xs"
                  maxLength={30}
                />
              )}
            </div>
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
                {form.selected_class_ids.length === 0 ? (
                  <Select
                    value={form.audience}
                    onValueChange={(v) => {
                      const aud = v as AudienceType
                      setForm((f) => ({
                        ...f,
                        audience: aud,
                        selected_class_ids: aud === 'staff' ? [] : f.selected_class_ids,
                      }))
                    }}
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
                  <p className="flex h-10 items-center text-sm text-gray-600 font-medium">
                    Parents of selected {form.selected_class_ids.length === 1 ? 'class' : 'classes'}
                  </p>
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

            {/* Recipient / "For" Section */}
            {editingId ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">For</label>
                <p className="text-sm text-gray-600">
                  {form.audience === 'staff'
                    ? 'School Staff & Teachers'
                    : form.selected_class_ids.length === 0
                      ? 'The whole school'
                      : (classes.find((c) => c.id === form.selected_class_ids[0])?.name ?? 'One class')}
                  . Who it is for cannot be changed after posting.
                </p>
              </div>
            ) : form.audience === 'staff' ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">For</label>
                <div className="rounded-lg border border-purple-200 bg-purple-50/70 p-3 text-xs text-purple-900 flex items-start gap-2.5">
                  <div className="w-2 h-2 rounded-full bg-purple-600 mt-1 shrink-0" />
                  <div>
                    <p className="font-semibold text-purple-950">School Staff & Teachers</p>
                    <p className="text-purple-700 text-[11px] mt-0.5">
                      Broadcast to active teachers and staff members across the school.
                    </p>
                  </div>
                </div>
              </div>
            ) : (classes.length > 0 || form.selected_class_ids.length > 0 || programs.length > 0) && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-gray-700">For</label>
                  {!classOnly && (
                    <div className="flex items-center rounded-lg bg-gray-100 p-0.5 text-xs font-semibold text-gray-600">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetMode('school')
                          setSelectedProgramIds([])
                          setForm((f) => ({ ...f, selected_class_ids: [] }))
                        }}
                        className={cn(
                          'px-2.5 py-1 rounded-[6px] transition-all',
                          targetMode === 'school'
                            ? 'bg-white text-gray-900 shadow-sm font-bold'
                            : 'hover:text-gray-900',
                        )}
                      >
                        The Whole School
                      </button>
                      {isMultiProgEnabled && programs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetMode('program')
                          }}
                          className={cn(
                            'px-2.5 py-1 rounded-[6px] transition-all',
                            targetMode === 'program'
                              ? 'bg-white text-gray-900 shadow-sm font-bold'
                              : 'hover:text-gray-900',
                          )}
                        >
                          By Program {selectedProgramIds.length > 0 ? `(${selectedProgramIds.length})` : ''}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setTargetMode('classes')
                          if (form.selected_class_ids.length === 0 && classes.length > 0) {
                            setForm((f) => ({ ...f, selected_class_ids: [classes[0].id] }))
                          }
                        }}
                        className={cn(
                          'px-2.5 py-1 rounded-[6px] transition-all',
                          targetMode === 'classes'
                            ? 'bg-white text-gray-900 shadow-sm font-bold'
                            : 'hover:text-gray-900',
                        )}
                      >
                        Specific Classes {form.selected_class_ids.length > 0 && targetMode === 'classes' ? `(${form.selected_class_ids.length})` : ''}
                      </button>
                    </div>
                  )}
                </div>

                {targetMode === 'school' && !classOnly ? (
                  <p className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-lg p-2.5">
                    Broadcast to the entire school community.
                  </p>
                ) : isMultiProgEnabled && targetMode === 'program' && !classOnly ? (
                  <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50/50 p-3">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-medium text-gray-600">
                          Select one or more programs:
                        </span>
                        {programs.length > 1 && (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const allProgIds = programs.map((p) => p.id)
                                setSelectedProgramIds(allProgIds)
                                const matchedClassIds = classes
                                  .filter((c) => c.program_id && allProgIds.includes(c.program_id))
                                  .map((c) => c.id)
                                setForm((f) => ({ ...f, selected_class_ids: matchedClassIds }))
                              }}
                              className="text-[11px] font-semibold text-[var(--navy)] hover:underline"
                            >
                              Select all
                            </button>
                            <span className="text-gray-300">·</span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProgramIds([])
                                setForm((f) => ({ ...f, selected_class_ids: [] }))
                              }}
                              className="text-[11px] font-semibold text-gray-500 hover:underline"
                            >
                              Clear
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {programs.map((p) => {
                          const isSelected = selectedProgramIds.includes(p.id)
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                const isCurrentlySelected = selectedProgramIds.includes(p.id)
                                const nextProgramIds = isCurrentlySelected
                                  ? selectedProgramIds.filter((id) => id !== p.id)
                                  : [...selectedProgramIds, p.id]
                                setSelectedProgramIds(nextProgramIds)

                                const progClassIds = classes
                                  .filter((c) => c.program_id === p.id)
                                  .map((c) => c.id)
                                setForm((f) => {
                                  if (isCurrentlySelected) {
                                    return {
                                      ...f,
                                      selected_class_ids: f.selected_class_ids.filter(
                                        (cid) => !progClassIds.includes(cid),
                                      ),
                                    }
                                  } else {
                                    const combined = Array.from(
                                      new Set([...f.selected_class_ids, ...progClassIds]),
                                    )
                                    return {
                                      ...f,
                                      selected_class_ids: combined,
                                    }
                                  }
                                })
                              }}
                              className={cn(
                                'px-3 py-1.5 rounded-full text-xs font-semibold border transition-all flex items-center gap-1.5',
                                isSelected
                                  ? 'bg-[var(--navy)] text-white border-[var(--navy)] shadow-sm'
                                  : 'bg-white text-gray-700 border-gray-300 hover:border-gray-400',
                              )}
                            >
                              {isSelected && <Check className="h-3.5 w-3.5" />}
                              {p.name}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {selectedProgramIds.length > 0 && (
                      <div className="space-y-2.5 pt-2 border-t border-gray-200">
                        {selectedProgramIds.map((pid) => {
                          const prog = programs.find((p) => p.id === pid)
                          if (!prog) return null
                          const progCohorts = classes.filter((c) => c.program_id === pid)
                          return (
                            <div key={pid} className="rounded-md bg-white border border-gray-200 p-2.5">
                              <p className="text-xs font-semibold text-gray-700 mb-1.5">
                                Cohorts in {prog.name}:
                              </p>
                              {progCohorts.length === 0 ? (
                                <p className="text-xs text-gray-400 italic">No cohorts assigned to this program yet.</p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {progCohorts.map((cohort) => {
                                    const isChecked = form.selected_class_ids.includes(cohort.id)
                                    return (
                                      <button
                                        key={cohort.id}
                                        type="button"
                                        onClick={() => {
                                          setForm((f) => {
                                            const exists = f.selected_class_ids.includes(cohort.id)
                                            return {
                                              ...f,
                                              selected_class_ids: exists
                                                ? f.selected_class_ids.filter((id) => id !== cohort.id)
                                                : [...f.selected_class_ids, cohort.id],
                                            }
                                          })
                                        }}
                                        className={cn(
                                          'px-2.5 py-1 rounded text-xs font-medium border transition-colors flex items-center gap-1.5',
                                          isChecked
                                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                                            : 'border-gray-200 bg-gray-50 text-gray-500 hover:bg-gray-100',
                                        )}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          readOnly
                                          className="h-3.5 w-3.5 rounded accent-emerald-600 pointer-events-none"
                                        />
                                        <span>{cohort.name}</span>
                                      </button>
                                    )
                                  })}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {selectedProgramIds.length === 0 && (
                      <p className="text-xs text-amber-600 font-medium">
                        Please select at least one program.
                      </p>
                    )}
                    {selectedProgramIds.length > 0 && form.selected_class_ids.length === 0 && (
                      <p className="text-xs text-amber-600 font-medium">
                        No cohorts selected. Please check at least one cohort under the selected programs.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 rounded-lg border border-gray-200 bg-gray-50/50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-gray-600">
                        {classOnly
                          ? 'Choose which of your classes receive this update:'
                          : 'Select one or more classes to receive this announcement:'}
                      </span>
                      {classes.length > 1 && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                selected_class_ids: classes.map((c) => c.id),
                              }))
                            }
                            className="text-[11px] font-semibold text-[var(--navy)] hover:underline"
                          >
                            Select all
                          </button>
                          {!classOnly && (
                            <>
                              <span className="text-gray-300">·</span>
                              <button
                                type="button"
                                onClick={() => setForm((f) => ({ ...f, selected_class_ids: [] }))}
                                className="text-[11px] font-semibold text-gray-500 hover:underline"
                              >
                                Clear
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {classes.map((c) => {
                        const isSelected = form.selected_class_ids.includes(c.id)
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setForm((f) => {
                                const exists = f.selected_class_ids.includes(c.id)
                                const next = exists
                                  ? f.selected_class_ids.filter((id) => id !== c.id)
                                  : [...f.selected_class_ids, c.id]
                                return { ...f, selected_class_ids: next }
                              })
                            }}
                            className={cn(
                              'px-3 py-1.5 rounded-full text-xs font-semibold border transition-all flex items-center gap-1.5',
                              isSelected
                                ? 'bg-[var(--navy)] text-white border-[var(--navy)] shadow-sm'
                                : 'bg-white text-gray-700 border-gray-300 hover:border-gray-400',
                            )}
                          >
                            {isSelected && <Check className="h-3.5 w-3.5" />}
                            {c.name}
                          </button>
                        )
                      })}
                    </div>
                    {form.selected_class_ids.length === 0 && (
                      <p className="text-xs text-amber-600 font-medium">
                        {classOnly
                          ? 'Please select at least one class.'
                          : 'No classes selected. Reverting to the whole school unless a class is selected.'}
                      </p>
                    )}
                  </div>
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
                <span className="text-sm font-medium text-gray-700">
                  {form.audience === 'staff'
                    ? 'Also email all staff & teachers'
                    : targetMode === 'program'
                      ? 'Also email families of selected program(s)'
                      : form.selected_class_ids.length > 0
                        ? `Also email families of selected ${form.selected_class_ids.length === 1 ? 'class' : 'classes'}`
                        : 'Also email families'}
                </span>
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
