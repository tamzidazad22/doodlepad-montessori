'use client'

import { useState } from 'react'
import { BookOpen, GraduationCap, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { Course } from '@/lib/learning'

const SUBJECTS = ['Math', 'Language Arts', 'Science', 'History', 'Islamic Studies', 'Arabic', 'Quran', 'Art', 'Music', 'PE', 'Social Studies', 'Other']
const GRADES = ['Pre-K', 'K', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']

type FormState = {
  title: string
  subject: string
  description: string
  instructor: string
  grade_levels: string[]
  status: 'active' | 'draft'
}

const emptyForm: FormState = { title: '', subject: '', description: '', instructor: '', grade_levels: [], status: 'active' }

export default function CoursesClient({ initialCourses, hasLinkedSchool }: { initialCourses: Course[]; hasLinkedSchool: boolean }) {
  const [courses, setCourses] = useState(initialCourses)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const toggleGrade = (grade: string) => {
    setForm((current) => ({
      ...current,
      grade_levels: current.grade_levels.includes(grade)
        ? current.grade_levels.filter((item) => item !== grade)
        : [...current.grade_levels, grade],
    }))
  }

  const refreshCourses = async () => {
    const res = await fetch('/api/courses')
    const data = await res.json()
    setCourses(data.courses || [])
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    const res = await fetch('/api/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'Could not save course.')
      setSaving(false)
      return
    }
    await refreshCourses()
    setForm(emptyForm)
    setShowModal(false)
    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    await fetch(`/api/courses?id=${id}`, { method: 'DELETE' })
    setCourses((current) => current.filter((course) => course.id !== id))
  }

  return (
    <div className="p-8">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-guide)]">Learning program</p>
          <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Courses</h1>
          <p className="mt-2 max-w-2xl text-[var(--slate)]">Organize subjects, grade bands, guides, lessons, assignments, and exams around courses.</p>
        </div>
        <Button onClick={() => setShowModal(true)} disabled={!hasLinkedSchool}>
          <Plus className="mr-2 h-4 w-4" />New course
        </Button>
      </div>

      {!hasLinkedSchool && (
        <Card className="mb-6 border-amber-200 bg-amber-50">
          <CardContent className="p-5">
            <h2 className="font-bold text-[var(--navy)]">School not linked</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--slate)]">
              Ask the school operator to open Staff, add this guide&apos;s exact login email, then send the invite link.
              If the guide account already exists, adding the same email links it to the school automatically.
            </p>
          </CardContent>
        </Card>
      )}

      {courses.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">No courses yet</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">Create courses for the subjects students will see in their portal.</p>
            <Button className="mt-5" onClick={() => setShowModal(true)} disabled={!hasLinkedSchool}>
              <Plus className="mr-2 h-4 w-4" />Create course
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {courses.map((course) => (
            <Card key={course.id}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--role-guide)]">
                      <GraduationCap className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={course.status === 'active' ? 'success' : 'secondary'}>{course.status}</Badge>
                        <Badge variant="outline">{course.subject}</Badge>
                      </div>
                      <h2 className="mt-2 text-lg font-bold text-[var(--navy)]">{course.title}</h2>
                      {course.instructor && <p className="mt-1 text-sm font-medium text-[var(--slate-light)]">Guide: {course.instructor}</p>}
                    </div>
                  </div>
                  <button onClick={() => handleDelete(course.id)} className="rounded-md p-1.5 text-[var(--slate-light)] transition-colors hover:text-red-500">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {course.description && <p className="mt-4 text-sm leading-6 text-[var(--slate)]">{course.description}</p>}
                <p className="mt-4 text-xs font-semibold text-[var(--slate-light)]">{course.grade_levels?.length ? course.grade_levels.join(', ') : 'All grades'}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>New course</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Course title *</label>
              <Input value={form.title} onChange={(e) => setForm((current) => ({ ...current, title: e.target.value }))} placeholder="e.g. Grade 5 Mathematics" required />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Subject *</label>
                <Select value={form.subject} onValueChange={(value) => setForm((current) => ({ ...current, subject: value }))}>
                  <SelectTrigger><SelectValue placeholder="Select subject" /></SelectTrigger>
                  <SelectContent>{SUBJECTS.map((subject) => <SelectItem key={subject} value={subject}>{subject}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Guide / instructor</label>
                <Input value={form.instructor} onChange={(e) => setForm((current) => ({ ...current, instructor: e.target.value }))} placeholder="Guide name" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Description</label>
              <Textarea value={form.description} onChange={(e) => setForm((current) => ({ ...current, description: e.target.value }))} className="h-24" placeholder="What students will study in this course..." />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Grades <span className="font-normal text-gray-400">(leave blank for all)</span></label>
              <div className="flex flex-wrap gap-2">
                {GRADES.map((grade) => (
                  <button key={grade} type="button" onClick={() => toggleGrade(grade)}
                    className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${form.grade_levels.includes(grade) ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'border-[var(--line)] bg-white text-[var(--slate)] hover:border-[var(--emerald)]'}`}>
                    {grade}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
              <Select value={form.status} onValueChange={(value) => setForm((current) => ({ ...current, status: value as FormState['status'] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setShowModal(false)}>Cancel</Button>
              <Button type="submit" className="flex-1" disabled={saving}>{saving ? 'Saving...' : 'Save course'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
