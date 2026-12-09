'use client'

import { useState } from 'react'
import { BookOpen, ChevronRight, Loader2, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MONTESSORI_TOPICS, type ParentCourse, type ParentModule } from '@/lib/parent-courses'

type CourseWithModules = ParentCourse & { modules?: ParentModule[] }

type CourseFormState = {
  title: string
  description: string
  montessori_topics: string[]
  status: 'draft' | 'published'
}

const emptyCourseForm: CourseFormState = {
  title: '',
  description: '',
  montessori_topics: [],
  status: 'published',
}

type ModuleFormState = { title: string; description: string }
const emptyModuleForm: ModuleFormState = { title: '', description: '' }

export default function ParentCoursesClient({ initialCourses }: { initialCourses: ParentCourse[] }) {
  const [courses, setCourses] = useState<CourseWithModules[]>(initialCourses)
  const [activeTab, setActiveTab] = useState<'courses' | 'new'>('courses')
  const [courseForm, setCourseForm] = useState<CourseFormState>(emptyCourseForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [selectedCourse, setSelectedCourse] = useState<CourseWithModules | null>(null)
  const [moduleDialogOpen, setModuleDialogOpen] = useState(false)
  const [moduleForm, setModuleForm] = useState<ModuleFormState>(emptyModuleForm)
  const [moduleError, setModuleError] = useState('')
  const [savingModule, setSavingModule] = useState(false)
  const [aiDialogOpen, setAiDialogOpen] = useState(false)
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiStatus, setAiStatus] = useState<'draft' | 'published'>('published')
  const [generating, setGenerating] = useState(false)
  const [aiError, setAiError] = useState('')

  const toggleTopic = (topic: string) => {
    setCourseForm((f) => ({
      ...f,
      montessori_topics: f.montessori_topics.includes(topic)
        ? f.montessori_topics.filter((t) => t !== topic)
        : [...f.montessori_topics, topic],
    }))
  }

  const handleSaveCourse = async () => {
    setError('')
    if (!courseForm.title.trim()) { setError('Course title is required.'); return }
    setSaving(true)
    try {
      const res = await fetch('/api/parent-courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(courseForm),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save course.')
      setCourses((cs) => [{ ...data.course, modules: [] }, ...cs])
      setCourseForm(emptyCourseForm)
      setActiveTab('courses')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save course.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteCourse = async (id: string) => {
    const res = await fetch(`/api/parent-courses?id=${id}`, { method: 'DELETE' })
    if (res.ok) {
      setCourses((cs) => cs.filter((c) => c.id !== id))
      if (selectedCourse?.id === id) setSelectedCourse(null)
    }
  }

  const openCourseDetail = async (course: CourseWithModules) => {
    if (course.modules) { setSelectedCourse(course); return }
    const res = await fetch(`/api/parent-courses/${course.id}/modules`)
    const data = await res.json()
    const updated = { ...course, modules: data.modules || [] }
    setCourses((cs) => cs.map((c) => (c.id === course.id ? updated : c)))
    setSelectedCourse(updated)
  }

  const handleSaveModule = async () => {
    if (!selectedCourse) return
    setModuleError('')
    if (!moduleForm.title.trim()) { setModuleError('Module title is required.'); return }
    setSavingModule(true)
    try {
      const res = await fetch(`/api/parent-courses/${selectedCourse.id}/modules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...moduleForm, sort_order: selectedCourse.modules?.length ?? 0 }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save module.')
      const updatedCourse = {
        ...selectedCourse,
        modules: [...(selectedCourse.modules || []), data.module],
      }
      setSelectedCourse(updatedCourse)
      setCourses((cs) => cs.map((c) => (c.id === selectedCourse.id ? updatedCourse : c)))
      setModuleForm(emptyModuleForm)
      setModuleDialogOpen(false)
    } catch (err) {
      setModuleError(err instanceof Error ? err.message : 'Could not save module.')
    } finally {
      setSavingModule(false)
    }
  }

  const handleDeleteModule = async (moduleId: string) => {
    if (!selectedCourse) return
    const res = await fetch(
      `/api/parent-courses/${selectedCourse.id}/modules?id=${moduleId}`,
      { method: 'DELETE' },
    )
    if (res.ok) {
      const updatedCourse = {
        ...selectedCourse,
        modules: (selectedCourse.modules || []).filter((m) => m.id !== moduleId),
      }
      setSelectedCourse(updatedCourse)
      setCourses((cs) => cs.map((c) => (c.id === selectedCourse.id ? updatedCourse : c)))
    }
  }

  const handleGenerateCourse = async () => {
    setAiError('')
    if (!aiPrompt.trim()) { setAiError('Please enter a topic or description.'); return }
    setGenerating(true)
    try {
      const res = await fetch('/api/parent-courses/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt, status: aiStatus }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not generate course.')
      const newCourse: CourseWithModules = { ...data.course, modules: undefined }
      setCourses((cs) => [newCourse, ...cs])
      setAiDialogOpen(false)
      setAiPrompt('')
      setAiError('')
      openCourseDetail(newCourse)
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not generate course.')
    } finally {
      setGenerating(false)
    }
  }

  if (selectedCourse) {
    return (
      <div className="p-8">
        <button
          type="button"
          onClick={() => setSelectedCourse(null)}
          className="mb-4 text-xs font-semibold uppercase tracking-wider text-[var(--slate)] hover:text-[var(--navy)]"
        >
          ← Back to courses
        </button>
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--emerald)]">
              Parent Education
            </p>
            <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">{selectedCourse.title}</h1>
            {selectedCourse.description && (
              <p className="mt-2 max-w-2xl text-[var(--slate)]">{selectedCourse.description}</p>
            )}
            {selectedCourse.montessori_topics?.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {selectedCourse.montessori_topics.map((t) => (
                  <Badge key={t} variant="secondary" className="text-xs">
                    {t}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          <Button onClick={() => setModuleDialogOpen(true)} className="gap-2 shrink-0">
            <Plus className="h-4 w-4" /> Add module
          </Button>
        </div>

        {(selectedCourse.modules || []).length === 0 ? (
          <Card>
            <CardContent className="flex min-h-[220px] flex-col items-center justify-center p-8 text-center">
              <BookOpen className="h-10 w-10 text-[var(--slate-light)]" />
              <p className="mt-4 font-semibold text-[var(--navy)]">No modules yet</p>
              <p className="mt-1 max-w-sm text-sm text-[var(--slate)]">
                Add the first learning module — an article, video, or quiz for parents.
              </p>
              <Button onClick={() => setModuleDialogOpen(true)} className="mt-5 gap-2">
                <Plus className="h-4 w-4" /> Add module
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {(selectedCourse.modules || []).map((mod, idx) => (
              <Card key={mod.id}>
                <CardContent className="flex items-center justify-between gap-4 p-4">
                  <div className="flex items-center gap-3">
                    <span className="rounded-md bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-bold text-[var(--navy)]">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="font-semibold text-[var(--navy)]">{mod.title}</p>
                      {mod.description && (
                        <p className="text-sm text-[var(--slate)]">{mod.description}</p>
                      )}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0 text-red-500 hover:bg-red-50 hover:text-red-700"
                    onClick={() => handleDeleteModule(mod.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Dialog open={moduleDialogOpen} onOpenChange={setModuleDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add learning module</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              {moduleError && (
                <p className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
                  {moduleError}
                </p>
              )}
              <div>
                <label className="mb-1 block text-sm font-semibold text-[var(--navy)]">
                  Module title <span className="text-red-500">*</span>
                </label>
                <Input
                  value={moduleForm.title}
                  onChange={(e) => setModuleForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Introduction to the Prepared Environment"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-[var(--navy)]">
                  Description
                </label>
                <Textarea
                  value={moduleForm.description}
                  onChange={(e) => setModuleForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Brief overview of what parents will learn in this module."
                  rows={3}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setModuleDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSaveModule} disabled={savingModule}>
                  {savingModule ? 'Saving…' : 'Add module'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    )
  }

  return (
    <div className="p-8">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--emerald)]">
            Microschool
          </p>
          <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Parent Education</h1>
          <p className="mt-2 max-w-2xl text-[var(--slate)]">
            Learning resources and courses for Montessori families. Create courses, add modules with
            articles and videos, and checkpoint quizzes for parents to complete.
          </p>
        </div>
        <Button onClick={() => setAiDialogOpen(true)} variant="outline" className="gap-2 shrink-0 self-start">
          <Sparkles className="h-4 w-4" /> Generate with AI
        </Button>
      </div>

      <div className="mb-6 flex border-b border-[var(--line)]">
        {(['courses', 'new'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => { setActiveTab(tab); setError('') }}
            aria-pressed={activeTab === tab}
            className={`-mb-px flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
              activeTab === tab
                ? 'border-[var(--emerald)] text-[var(--navy)]'
                : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            {tab === 'courses' ? (
              <>
                <BookOpen className="h-4 w-4" />
                <span>Parent Courses</span>
                <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-medium text-[var(--slate)]">
                  {courses.length}
                </span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                <span>New Course</span>
              </>
            )}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {activeTab === 'courses' && (
        <div className="space-y-4">
          {courses.length === 0 ? (
            <Card>
              <CardContent className="flex min-h-[280px] flex-col items-center justify-center p-8 text-center">
                <BookOpen className="h-12 w-12 text-[var(--slate-light)]" />
                <h2 className="mt-4 text-xl font-bold text-[var(--navy)]">No parent courses yet</h2>
                <p className="mt-2 max-w-md text-[var(--slate)]">
                  Create the first parent education course — articles, videos, and quizzes to help
                  Montessori families understand and support your program.
                </p>
                <Button onClick={() => setActiveTab('new')} className="mt-5 gap-2">
                  <Plus className="h-4 w-4" /> Create first course
                </Button>
                <Button onClick={() => setAiDialogOpen(true)} variant="outline" className="mt-2 gap-2">
                  <Sparkles className="h-4 w-4" /> Generate with AI
                </Button>
              </CardContent>
            </Card>
          ) : (
            courses.map((course) => (
              <Card key={course.id} className="group transition-shadow hover:shadow-sm">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-[var(--navy)]">{course.title}</h2>
                        <Badge variant={course.status === 'published' ? 'success' : 'secondary'}>
                          {course.status}
                        </Badge>
                      </div>
                      {course.description && (
                        <p className="mt-1 text-sm text-[var(--slate)]">{course.description}</p>
                      )}
                      {course.montessori_topics?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {course.montessori_topics.map((t) => (
                            <Badge key={t} variant="outline" className="text-xs">
                              {t}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() => openCourseDetail(course)}
                      >
                        Modules <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-red-500 hover:bg-red-50 hover:text-red-700"
                        onClick={() => handleDeleteCourse(course.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {activeTab === 'new' && (
        <>
        <div className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-[var(--emerald-tint)] bg-[var(--emerald-tint)] px-4 py-3">
          <p className="text-sm font-medium text-[var(--emerald-dark)]">
            Want a headstart? Generate a complete course with AI — modules, articles, and quizzes included.
          </p>
          <Button onClick={() => setAiDialogOpen(true)} size="sm" variant="outline" className="gap-1.5 shrink-0 border-[var(--emerald)] text-[var(--emerald-dark)] hover:bg-white">
            <Sparkles className="h-3.5 w-3.5" /> Generate with AI
          </Button>
        </div>
        <div className="max-w-2xl space-y-6 rounded-[13px] border border-[var(--line)] bg-white p-6 shadow-sm">
          <div>
            <h2 className="text-xl font-bold text-[var(--navy)]">Create parent course</h2>
            <p className="mt-1 text-sm text-[var(--slate)]">
              Fill in the details below. You can add modules and materials after saving.
            </p>
          </div>

          <div className="space-y-5">
            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--navy)]">
                Course title <span className="text-red-500">*</span>
              </label>
              <Input
                value={courseForm.title}
                onChange={(e) => setCourseForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Understanding Montessori at Home"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-[var(--navy)]">
                Description
              </label>
              <Textarea
                value={courseForm.description}
                onChange={(e) => setCourseForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="What will parents learn in this course?"
                rows={3}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-[var(--navy)]">
                Montessori topics
              </label>
              <div className="flex flex-wrap gap-2">
                {MONTESSORI_TOPICS.map((topic) => {
                  const selected = courseForm.montessori_topics.includes(topic)
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => toggleTopic(topic)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                          : 'border-[var(--line)] bg-white text-[var(--slate)] hover:border-[var(--emerald)] hover:text-[var(--emerald-dark)]'
                      }`}
                    >
                      {selected && <X className="mr-1 inline h-3 w-3" />}
                      {topic}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--navy)]">Status</label>
              <Select
                value={courseForm.status}
                onValueChange={(val) =>
                  setCourseForm((f) => ({ ...f, status: val as 'draft' | 'published' }))
                }
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="published">Publish to parents</SelectItem>
                  <SelectItem value="draft">Save as draft</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[var(--line)] pt-4">
            <Button
              variant="outline"
              onClick={() => { setCourseForm(emptyCourseForm); setActiveTab('courses') }}
            >
              Cancel
            </Button>
            <Button onClick={handleSaveCourse} disabled={saving}>
              {saving ? 'Saving…' : 'Save course'}
            </Button>
          </div>
        </div>
        </>
      )}

      <Dialog open={aiDialogOpen} onOpenChange={(open) => { if (!generating) { setAiDialogOpen(open); if (!open) { setAiError(''); setAiPrompt('') } } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[var(--emerald)]" />
              Generate Parent Course with AI
            </DialogTitle>
            <p className="mt-1 text-sm text-[var(--slate)]">
              Enter a topic or describe what you want parents to learn. AI will draft a complete course with modules, articles, and checkpoint quizzes that you can customize.
            </p>
          </DialogHeader>
          <div className="space-y-4">
            {aiError && (
              <p className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
                {aiError}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {[
                'Setting up a Montessori Home for Toddlers',
                'Grace & Courtesy: Respect & Conflict Resolution',
                'Understanding Normalization & Fostering Independence',
                'Practical Life: Daily Kitchen & Cleaning Routines',
                'Positive Discipline & Managing Big Emotions',
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={generating}
                  onClick={() => setAiPrompt(chip)}
                  className="rounded-full border border-[var(--line)] bg-white px-3 py-1 text-xs font-medium text-[var(--slate)] transition-colors hover:border-[var(--emerald)] hover:text-[var(--emerald-dark)] disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--navy)]">
                Describe your course <span className="text-red-500">*</span>
              </label>
              <Textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value.slice(0, 2000))}
                placeholder="e.g. A course helping parents understand the Montessori philosophy and set up an enriching home environment for their 3-6 year old."
                rows={4}
                disabled={generating}
                className="resize-none"
              />
              <p className="mt-1 text-right text-xs text-[var(--slate-light)]">{aiPrompt.length}/2000</p>
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--navy)]">Status</label>
              <Select
                value={aiStatus}
                onValueChange={(val) => setAiStatus(val as 'draft' | 'published')}
                disabled={generating}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="published">Publish to parents</SelectItem>
                  <SelectItem value="draft">Save as draft</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {generating && (
              <div className="flex items-center gap-3 rounded-lg border border-[var(--emerald-tint)] bg-[var(--emerald-tint)] px-4 py-3 text-sm text-[var(--emerald-dark)]">
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                <span>Generating course modules, articles, and checkpoint quizzes… This takes about 15–20 seconds.</span>
              </div>
            )}
            <div className="flex justify-end gap-2 border-t border-[var(--line)] pt-3">
              <Button variant="outline" onClick={() => setAiDialogOpen(false)} disabled={generating}>
                Cancel
              </Button>
              <Button onClick={handleGenerateCourse} disabled={generating || !aiPrompt.trim()} className="gap-2">
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {generating ? 'Generating…' : 'Generate course'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
