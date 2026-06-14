'use client'

import { useState, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Calendar, Plus, Trash2, Clock } from 'lucide-react'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const COLORS = [
  { value: '#F87171', label: 'Coral' },
  { value: '#60A5FA', label: 'Blue' },
  { value: '#34D399', label: 'Green' },
  { value: '#A78BFA', label: 'Purple' },
  { value: '#FBBF24', label: 'Amber' },
  { value: '#F472B6', label: 'Pink' },
]
const SUBJECTS = ['Math', 'Language Arts', 'Science', 'History', 'Islamic Studies', 'Arabic', 'Quran', 'Art', 'PE', 'Free Play', 'Other']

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
}

const emptyForm = {
  title: '', subject: '', day_of_week: 1, start_time: '09:00', end_time: '10:00',
  location: '', instructor: '', color: '#F87171',
}

function formatTime(t: string) {
  if (!t) return ''
  const [h, m] = t.split(':')
  const hour = parseInt(h)
  const ampm = hour >= 12 ? 'PM' : 'AM'
  return `${hour % 12 || 12}:${m} ${ampm}`
}

function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

export default function SchedulingPage() {
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [selectedDay, setSelectedDay] = useState<number | null>(null)

  const fetchSchedules = useCallback(async () => {
    const res = await fetch('/api/schedules')
    const data = await res.json()
    setSchedules(data.schedules || [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchSchedules() }, [fetchSchedules])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    await fetch('/api/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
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
    setShowModal(true)
  }

  const schoolDays = [1, 2, 3, 4, 5] // Mon-Fri
  const displayDays = selectedDay !== null ? [selectedDay] : schoolDays

  const getSchedulesForDay = (day: number) =>
    schedules.filter(s => s.day_of_week === day).sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time))

  const totalWeeklyMinutes = schedules.reduce((acc, s) => {
    return acc + (timeToMinutes(s.end_time) - timeToMinutes(s.start_time))
  }, 0)

  return (
    <div className="p-8">
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Scheduling</h1>
          <p className="text-gray-500 mt-1">Weekly class schedule and calendar management.</p>
        </div>
        <Button onClick={() => openAdd()}><Plus className="h-4 w-4 mr-2" />Add Class</Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {[
          { label: 'Total Classes', value: schedules.length },
          { label: 'Weekly Hours', value: `${Math.floor(totalWeeklyMinutes / 60)}h ${totalWeeklyMinutes % 60}m` },
          { label: 'Active Days', value: new Set(schedules.map(s => s.day_of_week)).size },
        ].map(stat => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <p className="text-xs text-gray-500 mb-1">{stat.label}</p>
              <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Day filter */}
      <div className="flex gap-2 mb-6 flex-wrap">
        <button
          onClick={() => setSelectedDay(null)}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${selectedDay === null ? 'bg-[#1E2238] text-white' : 'bg-white text-gray-600 border border-gray-200 hover:border-gray-300'}`}
        >
          All Week
        </button>
        {schoolDays.map(day => (
          <button
            key={day}
            onClick={() => setSelectedDay(selectedDay === day ? null : day)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${selectedDay === day ? 'bg-[#1E2238] text-white' : 'bg-white text-gray-600 border border-gray-200 hover:border-gray-300'}`}
          >
            {DAYS[day].slice(0, 3)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-5 gap-4">
          {schoolDays.map(d => <div key={d} className="h-48 bg-gray-100 rounded-xl animate-pulse" />)}
        </div>
      ) : (
        <div className={`grid gap-4 ${displayDays.length === 1 ? 'grid-cols-1 max-w-sm' : 'grid-cols-2 lg:grid-cols-5'}`}>
          {displayDays.map(day => {
            const daySchedules = getSchedulesForDay(day)
            return (
              <div key={day} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900 text-sm">{DAYS[day]}</h3>
                  <button
                    onClick={() => openAdd(day)}
                    className="text-gray-400 hover:text-[#F87171] transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <div className="p-3 space-y-2 min-h-[120px]">
                  {daySchedules.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-20 text-center">
                      <p className="text-xs text-gray-300">No classes</p>
                    </div>
                  ) : (
                    daySchedules.map(s => (
                      <div
                        key={s.id}
                        className="rounded-lg p-2.5 relative group"
                        style={{ backgroundColor: s.color + '15', borderLeft: `3px solid ${s.color}` }}
                      >
                        <p className="text-sm font-semibold text-gray-900 pr-5 truncate">{s.title}</p>
                        {s.subject && <p className="text-xs text-gray-500 truncate">{s.subject}</p>}
                        <div className="flex items-center gap-1 mt-1">
                          <Clock className="h-3 w-3 text-gray-400" />
                          <span className="text-xs text-gray-400">{formatTime(s.start_time)} – {formatTime(s.end_time)}</span>
                        </div>
                        {s.location && <p className="text-xs text-gray-400">📍 {s.location}</p>}
                        <button
                          onClick={() => handleDelete(s.id)}
                          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity text-gray-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {schedules.length === 0 && !loading && (
        <div className="mt-4 text-center py-12 bg-white rounded-xl border border-dashed border-gray-200">
          <Calendar className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">No classes scheduled yet</p>
          <p className="text-gray-400 text-sm mt-1">Add your first class to start building your weekly schedule.</p>
          <Button className="mt-4" onClick={() => openAdd()}>
            <Plus className="h-4 w-4 mr-2" />Add First Class
          </Button>
        </div>
      )}

      {/* Add Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Class</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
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
                  <SelectContent>
                    {schoolDays.map(d => <SelectItem key={d} value={String(d)}>{DAYS[d]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Start Time *</label>
                <Input type="time" value={form.start_time} onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))} required />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">End Time *</label>
                <Input type="time" value={form.end_time} onChange={e => setForm(f => ({ ...f, end_time: e.target.value }))} required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                <Input value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} placeholder="Classroom, online..." />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Instructor</label>
                <Input value={form.instructor} onChange={e => setForm(f => ({ ...f, instructor: e.target.value }))} placeholder="Teacher name" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Color</label>
              <div className="flex gap-2">
                {COLORS.map(c => (
                  <button key={c.value} type="button" onClick={() => setForm(f => ({ ...f, color: c.value }))}
                    className={`w-8 h-8 rounded-full transition-transform ${form.color === c.value ? 'scale-125 ring-2 ring-offset-2 ring-gray-400' : 'hover:scale-110'}`}
                    style={{ backgroundColor: c.value }}
                  />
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
