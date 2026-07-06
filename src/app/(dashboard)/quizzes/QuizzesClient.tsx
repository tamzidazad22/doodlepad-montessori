'use client'

import { useState } from 'react'
import { CalendarDays, ClipboardCheck, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { Course, Quiz } from '@/lib/learning'

const GRADES = ['Pre-K', 'K', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']
const NO_COURSE = 'no-course'

type FormState = {
  title: string
  kind: 'quiz' | 'exam'
  course_id: string
  description: string
  instructions: string
  grade_levels: string[]
  due_date: string
  max_score: string
  status: 'published' | 'draft'
}

const emptyForm: FormState = {
  title: '',
  kind: 'quiz',
  course_id: NO_COURSE,
  description: '',
  instructions: '',
  grade_levels: [],
  due_date: '',
  max_score: '100',
  status: 'published',
}

export default function QuizzesClient({
  initialCourses,
  initialQuizzes,
  hasLinkedSchool,
}: {
  initialCourses: Course[]
  initialQuizzes: Quiz[]
  hasLinkedSchool: boolean
}) {
  const [courses] = useState(initialCourses)
  const [quizzes, setQuizzes] = useState(initialQuizzes)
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

  const refreshQuizzes = async () => {
    const res = await fetch('/api/quizzes')
    const data = await res.json()
    setQuizzes(data.quizzes || [])
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    const res = await fetch('/api/quizzes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, course_id: form.course_id === NO_COURSE ? null : form.course_id, max_score: form.max_score }),
    })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'Could not save exam or quiz.')
      setSaving(false)
      return
    }
    await refreshQuizzes()
    setForm(emptyForm)
    setShowModal(false)
    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    await fetch(`/api/quizzes?id=${id}`, { method: 'DELETE' })
    setQuizzes((current) => current.filter((quiz) => quiz.id !== id))
  }

  return (
    <div className="p-8">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-guide)]">Assessment</p>
          <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Exams & Quizzes</h1>
          <p className="mt-2 max-w-2xl text-[var(--slate)]">Publish upcoming quizzes and exams so students and parents can see what is due.</p>
        </div>
        <Button onClick={() => setShowModal(true)} disabled={!hasLinkedSchool}>
          <Plus className="mr-2 h-4 w-4" />New exam/quiz
        </Button>
      </div>

      {quizzes.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center">
            <ClipboardCheck className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">No exams or quizzes yet</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">Create the first assessment so students can prepare from their portal.</p>
            <Button className="mt-5" onClick={() => setShowModal(true)} disabled={!hasLinkedSchool}>
              <Plus className="mr-2 h-4 w-4" />Create assessment
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {quizzes.map((quiz) => (
            <Card key={quiz.id}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={quiz.status === 'published' ? 'success' : 'secondary'}>{quiz.status}</Badge>
                      <Badge variant="outline">{quiz.kind}</Badge>
                      {quiz.courses && <Badge variant="secondary">{quiz.courses.title}</Badge>}
                    </div>
                    <h2 className="mt-3 text-lg font-bold text-[var(--navy)]">{quiz.title}</h2>
                  </div>
                  <button onClick={() => handleDelete(quiz.id)} className="rounded-md p-1.5 text-[var(--slate-light)] transition-colors hover:text-red-500">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {quiz.description && <p className="mt-3 text-sm leading-6 text-[var(--slate)]">{quiz.description}</p>}
                {quiz.instructions && <p className="mt-3 rounded-[10px] bg-[var(--bg-soft)] p-3 text-sm leading-6 text-[var(--slate)]">{quiz.instructions}</p>}
                <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-[var(--slate-light)]">
                  {quiz.due_date && <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-soft)] px-2.5 py-1"><CalendarDays className="h-3.5 w-3.5" />Due {new Date(quiz.due_date).toLocaleDateString()}</span>}
                  <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-1">{quiz.max_score || 100} pts</span>
                  <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-1">{quiz.grade_levels?.length ? quiz.grade_levels.join(', ') : 'All grades'}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>New exam or quiz</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Title *</label>
              <Input value={form.title} onChange={(e) => setForm((current) => ({ ...current, title: e.target.value }))} placeholder="e.g. Fractions Unit Quiz" required />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Type</label>
                <Select value={form.kind} onValueChange={(value) => setForm((current) => ({ ...current, kind: value as FormState['kind'] }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="quiz">Quiz</SelectItem>
                    <SelectItem value="exam">Exam</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Course</label>
                <Select value={form.course_id} onValueChange={(value) => setForm((current) => ({ ...current, course_id: value }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_COURSE}>No course</SelectItem>
                    {courses.map((course) => <SelectItem key={course.id} value={course.id}>{course.title}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Max score</label>
                <Input type="number" min="1" step="0.01" value={form.max_score} onChange={(e) => setForm((current) => ({ ...current, max_score: e.target.value }))} />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Due date</label>
                <Input type="date" value={form.due_date} onChange={(e) => setForm((current) => ({ ...current, due_date: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
                <Select value={form.status} onValueChange={(value) => setForm((current) => ({ ...current, status: value as FormState['status'] }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="published">Publish to students</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Description</label>
              <Textarea value={form.description} onChange={(e) => setForm((current) => ({ ...current, description: e.target.value }))} className="h-20" placeholder="Short summary..." />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Instructions</label>
              <Textarea value={form.instructions} onChange={(e) => setForm((current) => ({ ...current, instructions: e.target.value }))} className="h-24" placeholder="What students should prepare or complete..." />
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
            {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setShowModal(false)}>Cancel</Button>
              <Button type="submit" className="flex-1" disabled={saving}>{saving ? 'Saving...' : 'Save assessment'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
