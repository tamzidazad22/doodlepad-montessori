'use client'

import { useState, useCallback, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Calendar, Plus, Trash2, Clock, BookOpen, Video, ExternalLink } from 'lucide-react'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const COLORS = [
  { value: '#10B981', label: 'Emerald' },
  { value: '#60A5FA', label: 'Blue' },
  { value: '#34D399', label: 'Green' },
  { value: '#A78BFA', label: 'Purple' },
  { value: '#FBBF24', label: 'Amber' },
  { value: '#F472B6', label: 'Pink' },
]
const SUBJECTS = ['Math', 'Language Arts', 'Science', 'History', 'Islamic Studies', 'Arabic', 'Quran', 'Art', 'PE', 'Free Play', 'Other']

interface CourseOption {
  id: string
  title: string
  subject: string
  instructor?: string | null
}

interface Schedule {
  id: string
  title: string
  subject: string
  day_of_week: number
  start_time: string
  end_time: string
  location: string
  instructor: string
  color: string
  course_id?: string | null
  grade_level?: string | null
  courses?: { id: string; title: string; subject: string } | null
}

const emptyForm = {
  title: '',
  subject: '',
  day_of_week: 1,
  start_time: '09:00',
  end_time: '10:00',
  location: '',
  instructor: '',
  color: '#10B981',
  course_id: '',
}

function formatTime(t: string) {
  if (!t) return ''
  const [h, m] = t.split(':')
  const hour = parseInt(h)
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`
}

function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

function isMeetingUrl(loc?: string | null): boolean {
  if (!loc) return false
  return /(?:meet\.google\.com|zoom\.us\/j|teams\.microsoft\.com\/l|https?:\/\/)/i.test(loc)
}

function normalizeMeetingUrl(loc: string): string {
  if (loc.startsWith('http://') || loc.startsWith('https://')) return loc
  return `https://${loc}`
}

interface Props { initialSchedules: Schedule[] }

export default function SchedulingClient({ initialSchedules }: Props) {
  const [schedules, setSchedules] = useState<Schedule[]>(initialSchedules)
  const [courses, setCourses] = useState<CourseOption[]>([])
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [isOnline, setIsOnline] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selectedDay, setSelectedDay] = useState<number | null>(null)

  const fetchSchedules = useCallback(async () => {
    const res = await fetch('/api/schedules')
    const data = await res.json()
    setSchedules(data.schedules || [])
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/courses', { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (data.courses) setCourses(data.courses)
      })
      .catch(() => {
        // Course suggestions are optional; the schedule form still works without them.
      })
    return () => controller.abort()
  }, [])

  const handleCourseSelect = (courseId: string) => {
    if (courseId === 'none') {
      setForm((f) => ({ ...f, course_id: '' }))
      return
    }
    const found = courses.find((c) => c.id === courseId)
    if (found) {
      setForm((f) => ({
        ...f,
        course_id: found.id,
        title: f.title || found.title,
        subject: found.subject || f.subject,
        instructor: found.instructor || f.instructor,
      }))
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    const payload = {
      ...form,
      course_id: form.course_id ? form.course_id : null,
    }
    await fetch('/api/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    await fetchSchedules()
    setShowModal(false)
    setForm(emptyForm)
    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    await fetch(`/api/schedules?id=${id}`, { method: 'DELETE' })
    setSchedules(prev => prev.filter(s => s.id !== id))
  }

  const openAdd = (day?: number) => {
    setForm({ ...emptyForm, day_of_week: day ?? 1 })
    setIsOnline(false)
    setShowModal(true)
  }

  const schoolDays = [1, 2, 3, 4, 5]
  const displayDays = selectedDay !== null ? [selectedDay] : schoolDays
  const getSchedulesForDay = (day: number) =>
    schedules.filter(s => s.day_of_week === day).sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time))

  const totalWeeklyMinutes = schedules.reduce((acc, s) => acc + (timeToMinutes(s.end_time) - timeToMinutes(s.start_time)), 0)

  return (
    <div className="p-8">
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Scheduling</h1>
          <p className="text-gray-500 mt-1">Weekly class schedule and course routine management.</p>
        </div>
        <Button onClick={() => openAdd()}><Plus className="h-4 w-4 mr-2" />Add Class</Button>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-6">
        {[
          { label: 'Total Classes', value: schedules.length },
          { label: 'Weekly Hours', value: `${Math.floor(totalWeeklyMinutes / 60)}h ${totalWeeklyMinutes % 60}m` },
          { label: 'Active Days', value: new Set(schedules.map(s => s.day_of_week)).size },
        ].map(stat => (
          <Card key={stat.label}><CardContent className="p-4"><p className="text-xs text-gray-500 mb-1">{stat.label}</p><p className="text-2xl font-bold text-gray-900">{stat.value}</p></CardContent></Card>
        ))}
      </div>

      {/* Day filter tabs */}
      <div className="flex gap-2 mb-6">
        <button onClick={() => setSelectedDay(null)}
          className={`rounded-[10px] px-4 py-2 text-sm font-medium transition-colors ${selectedDay === null ? 'bg-[var(--navy)] text-white' : 'border border-[var(--line)] bg-white text-[var(--slate)] hover:border-[var(--slate-light)]'}`}>
          Full Week
        </button>
        {schoolDays.map(day => (
          <button key={day} onClick={() => setSelectedDay(selectedDay === day ? null : day)}
            className={`rounded-[10px] px-4 py-2 text-sm font-medium transition-colors ${selectedDay === day ? 'bg-[var(--navy)] text-white' : 'border border-[var(--line)] bg-white text-[var(--slate)] hover:border-[var(--slate-light)]'}`}>
            {DAYS[day].slice(0, 3)}
          </button>
        ))}
      </div>

      <div className={`grid gap-4 ${displayDays.length === 1 ? 'grid-cols-1 max-w-sm' : 'grid-cols-2 lg:grid-cols-5'}`}>
        {displayDays.map(day => {
          const daySchedules = getSchedulesForDay(day)
          return (
            <div key={day} className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-xs">
              <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                <h3 className="font-semibold text-gray-900 text-sm">{DAYS[day]}</h3>
                <button onClick={() => openAdd(day)} className="text-[var(--slate-light)] transition-colors hover:text-[var(--emerald-dark)]"><Plus className="h-4 w-4" /></button>
              </div>
              <div className="p-3 space-y-2 min-h-[120px]">
                {daySchedules.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-20 text-center"><p className="text-xs text-gray-300">No classes</p></div>
                ) : (
                  daySchedules.map(s => (
                    <div key={s.id} className="rounded-lg p-2.5 relative group" style={{ backgroundColor: s.color + '15', borderLeft: `3px solid ${s.color}` }}>
                      <p className="text-sm font-semibold text-gray-900 pr-5 truncate">{s.title}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        {s.subject && <span className="text-xs text-gray-500 truncate">{s.subject}</span>}
                        {(s.course_id || s.courses) && (
                          <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[10px] font-semibold bg-purple-100 text-purple-700">
                            <BookOpen className="h-2.5 w-2.5" />
                            {s.courses?.title || 'Course'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 mt-1.5">
                        <Clock className="h-3 w-3 text-gray-400" />
                        <span className="text-xs text-gray-400">{formatTime(s.start_time)} – {formatTime(s.end_time)}</span>
                      </div>
                      {s.location && (
                        isMeetingUrl(s.location) ? (
                          <div className="mt-1.5">
                            <a
                              href={normalizeMeetingUrl(s.location)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors shadow-2xs"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Video className="h-3 w-3 text-emerald-600" />
                              Join Google Meet
                            </a>
                          </div>
                        ) : (
                          <p className="text-xs text-gray-400 mt-0.5">📍 {s.location}</p>
                        )
                      )}
                      <button onClick={() => handleDelete(s.id)} className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity text-gray-400 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )
        })}
      </div>

      {schedules.length === 0 && (
        <div className="mt-4 text-center py-12 bg-white rounded-xl border border-dashed border-gray-200">
          <Calendar className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">No classes scheduled yet</p>
          <p className="text-gray-400 text-sm mt-1">Add your first class to start building your weekly schedule.</p>
          <Button className="mt-4" onClick={() => openAdd()}><Plus className="h-4 w-4 mr-2" />Add First Class</Button>
        </div>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Class</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            {courses.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Link to Course (Optional)</label>
                <Select value={form.course_id || 'none'} onValueChange={handleCourseSelect}>
                  <SelectTrigger><SelectValue placeholder="Select a course..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No course linked</SelectItem>
                    {courses.map(c => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.title} ({c.subject})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Class Title *</label>
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. Morning Math, Quran Circle..." required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                <Select value={form.subject} onValueChange={v => setForm(f => ({ ...f, subject: v }))}>
                  <SelectTrigger><SelectValue placeholder="Subject" /></SelectTrigger>
                  <SelectContent>{SUBJECTS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Day *</label>
                <Select value={String(form.day_of_week)} onValueChange={v => setForm(f => ({ ...f, day_of_week: parseInt(v) }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{schoolDays.map(d => <SelectItem key={d} value={String(d)}>{DAYS[d]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Start Time *</label><Input type="time" value={form.start_time} onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))} required /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">End Time *</label><Input type="time" value={form.end_time} onChange={e => setForm(f => ({ ...f, end_time: e.target.value }))} required /></div>
            </div>
            <div className="space-y-1">
              <label className="block text-sm font-medium text-gray-700">Session Format</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsOnline(false)
                    if (isMeetingUrl(form.location)) setForm(f => ({ ...f, location: '' }))
                  }}
                  className={`flex-1 rounded-lg border py-1.5 px-3 text-xs font-semibold transition-colors ${
                    !isOnline
                      ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  🏫 In-Person Class
                </button>
                <button
                  type="button"
                  onClick={() => setIsOnline(true)}
                  className={`flex-1 rounded-lg border py-1.5 px-3 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                    isOnline
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <Video className="h-3.5 w-3.5" />
                  Online (Google Meet / Zoom)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {isOnline ? (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-medium text-gray-700">Meeting Link *</label>
                    <a
                      href="https://meet.google.com/new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-medium text-emerald-700 hover:underline flex items-center gap-0.5"
                    >
                      New Meet <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                  <Input
                    value={form.location}
                    onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                    placeholder="https://meet.google.com/..."
                    required={isOnline}
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Room / Location</label>
                  <Input
                    value={form.location}
                    onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                    placeholder="e.g. Room 101, Main Hall..."
                  />
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Instructor</label>
                <Input
                  value={form.instructor}
                  onChange={e => setForm(f => ({ ...f, instructor: e.target.value }))}
                  placeholder="Teacher name"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Color</label>
              <div className="flex gap-2">
                {COLORS.map(c => (
                  <button key={c.value} type="button" onClick={() => setForm(f => ({ ...f, color: c.value }))}
                    className={`w-8 h-8 rounded-full transition-transform ${form.color === c.value ? 'scale-125 ring-2 ring-offset-2 ring-gray-400' : 'hover:scale-110'}`}
                    style={{ backgroundColor: c.value }} />
                ))}
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setShowModal(false)}>Cancel</Button>
              <Button type="submit" className="flex-1" disabled={saving}>{saving ? 'Adding...' : 'Add Class'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
