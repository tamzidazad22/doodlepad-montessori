'use client'

import { useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MessageSquare, Plus, Pin, Trash2, Users, Bell, CheckCircle2, CreditCard } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

interface Announcement {
  id: string; title: string; body: string; audience: 'all' | 'parents' | 'students'; is_pinned: boolean; created_at: string
}
interface Student {
  id: string; first_name: string; last_name: string; grade_level: string; parent_name: string; parent_email: string
}

const AUDIENCE_OPTIONS = [
  { value: 'all', label: 'Everyone' },
  { value: 'parents', label: 'Parents Only' },
  { value: 'students', label: 'Students Only' },
]
type AudienceType = 'all' | 'parents' | 'students'
type FormState = { title: string; body: string; audience: AudienceType; is_pinned: boolean }
const emptyForm: FormState = { title: '', body: '', audience: 'all', is_pinned: false }

interface Props { initialAnnouncements: Announcement[]; initialStudents: Student[] }

export default function ParentsClient({ initialAnnouncements, initialStudents }: Props) {
  const [announcements, setAnnouncements] = useState<Announcement[]>(initialAnnouncements)
  const [students] = useState<Student[]>(initialStudents)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<'announcements' | 'directory'>('announcements')

  const fetchAnnouncements = useCallback(async () => {
    const res = await fetch('/api/announcements')
    const data = await res.json()
    setAnnouncements(data.announcements || [])
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    await fetch('/api/announcements', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    await fetchAnnouncements()
    setShowModal(false)
    setForm(emptyForm)
    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    await fetch(`/api/announcements?id=${id}`, { method: 'DELETE' })
    setAnnouncements(prev => prev.filter(a => a.id !== id))
  }

  const parentsList = students.filter(s => s.parent_email)
  const audienceColors: Record<string, 'default' | 'secondary' | 'outline'> = { all: 'default', parents: 'secondary', students: 'outline' }

  return (
    <div className="p-8">
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Parent Portal</h1>
          <p className="text-gray-500 mt-1">Communicate updates and manage parent relationships.</p>
        </div>
        {activeTab === 'announcements' && (
          <Button onClick={() => { setForm(emptyForm); setShowModal(true) }}><Plus className="h-4 w-4 mr-2" />New Announcement</Button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4 mb-6">
        {[
          { label: 'Announcements', value: announcements.length, icon: Bell },
          { label: 'Enrolled Families', value: parentsList.length, icon: Users },
          { label: 'Pinned Posts', value: announcements.filter(a => a.is_pinned).length, icon: Pin },
        ].map(stat => {
          const Icon = stat.icon
          return (
            <Card key={stat.label}>
              <CardContent className="p-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#0f7b72]/10 flex items-center justify-center"><Icon className="h-4 w-4 text-[#0f7b72]" /></div>
                <div><p className="text-xs text-gray-500">{stat.label}</p><p className="text-xl font-bold text-gray-900">{stat.value}</p></div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="flex border-b border-gray-200 mb-6">
        {(['announcements', 'directory'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px capitalize ${activeTab === tab ? 'border-[#0f7b72] text-[#0f7b72]' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {tab === 'announcements' ? 'Announcements' : 'Parent Directory'}
          </button>
        ))}
      </div>

      {activeTab === 'announcements' && (
        announcements.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
            <MessageSquare className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No announcements yet</p>
            <p className="text-gray-400 text-sm mt-1">Send updates to parents and students.</p>
            <Button className="mt-4" onClick={() => setShowModal(true)}><Plus className="h-4 w-4 mr-2" />Create First Announcement</Button>
          </div>
        ) : (
          <div className="space-y-3">
            {announcements.map(ann => (
              <Card key={ann.id} className={ann.is_pinned ? 'border-[#0f7b72]/20 bg-[#0f7b72]/5' : ''}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        {ann.is_pinned && <Pin className="h-3.5 w-3.5 text-[#0f7b72] flex-shrink-0" />}
                        <h3 className="font-semibold text-gray-900">{ann.title}</h3>
                        <Badge variant={audienceColors[ann.audience]} className="text-xs">{AUDIENCE_OPTIONS.find(o => o.value === ann.audience)?.label}</Badge>
                      </div>
                      <p className="text-sm text-gray-600 leading-relaxed mb-2">{ann.body}</p>
                      <p className="text-xs text-gray-400">{formatDistanceToNow(new Date(ann.created_at), { addSuffix: true })}</p>
                    </div>
                    <button onClick={() => handleDelete(ann.id)} className="text-gray-400 hover:text-red-500 transition-colors p-1 flex-shrink-0"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      )}

      {activeTab === 'directory' && (
        parentsList.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
            <Users className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No parent contact info yet</p>
            <p className="text-gray-400 text-sm mt-1">Add parent emails when enrolling students.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {parentsList.map(s => (
              <div key={s.id} className="bg-white rounded-xl border border-gray-100 p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-[#0f7b72]/10 flex items-center justify-center text-[#0f7b72] font-bold text-sm flex-shrink-0">
                  {s.parent_name?.[0] || s.first_name[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900">{s.parent_name || 'Parent'}</p>
                  <p className="text-sm text-gray-500">Parent of {s.first_name} {s.last_name} · {s.grade_level || 'No grade'}</p>
                </div>
                <a href={`mailto:${s.parent_email}`} className="text-sm text-[#0f7b72] hover:underline font-medium truncate max-w-[200px]">{s.parent_email}</a>
              </div>
            ))}
          </div>
        )
      )}

      <div className="mt-8 rounded-xl border border-[#0f7b72]/15 bg-[#0f7b72]/5 p-5">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-gray-900">Parent portal scope</h2>
          <p className="mt-1 text-xs leading-relaxed text-gray-500">
            This area stays focused on family communication and parent contact management. Learning content stays with the teacher/guide workspace.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {[
            { icon: MessageSquare, title: 'Messages & announcements', desc: 'Send updates to families and students from one place.', color: 'bg-[#0f7b72]/10 text-[#0f7b72]' },
            { icon: CheckCircle2, title: 'Progress summaries', desc: 'A parent-facing progress view belongs here next.', color: 'bg-green-50 text-green-700' },
            { icon: CreditCard, title: 'Billing actions', desc: 'Tuition and payment actions will live here, not in school operations.', color: 'bg-amber-50 text-amber-700' },
          ].map(item => {
          const Icon = item.icon
          return (
            <div key={item.title} className="rounded-xl border border-gray-100 bg-white p-4">
              <div className={`w-9 h-9 rounded-lg ${item.color} flex items-center justify-center mb-3`}><Icon className="h-4 w-4" /></div>
              <h4 className="font-semibold text-gray-900 text-sm mb-1">{item.title}</h4>
              <p className="text-xs text-gray-500 leading-relaxed">{item.desc}</p>
            </div>
          )
        })}
        </div>
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Announcement</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Title *</label><Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. No school Friday, Field trip reminder..." required /></div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Message *</label>
              <Textarea value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))} placeholder="Write your announcement here..." className="h-28" required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Send To</label>
                <Select value={form.audience} onValueChange={v => setForm(f => ({ ...f, audience: v as AudienceType }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{AUDIENCE_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="flex items-end pb-0.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.is_pinned} onChange={e => setForm(f => ({ ...f, is_pinned: e.target.checked }))} className="w-4 h-4 rounded accent-[#0f7b72]" />
                  <span className="text-sm font-medium text-gray-700">Pin this announcement</span>
                </label>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setShowModal(false)}>Cancel</Button>
              <Button type="submit" className="flex-1" disabled={saving}>{saving ? 'Sending...' : 'Send Announcement'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
