'use client'

import { useState } from 'react'
import { BookOpen, CheckCircle2, ChevronDown, ChevronRight, PlayCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { ParentCourse, ParentModule, ParentMaterial, ParentProgress } from '@/lib/parent-courses'

type CourseWithModules = ParentCourse & {
  modules: Array<ParentModule & { materials: ParentMaterial[] }>
}

type Props = {
  initialCourses: CourseWithModules[]
  initialProgress: ParentProgress[]
}

export default function ParentEducationClient({ initialCourses, initialProgress }: Props) {
  const [courses] = useState(initialCourses)
  const [completedModules, setCompletedModules] = useState<Set<string>>(
    () => new Set(initialProgress.filter((p) => p.completed_at).map((p) => p.module_id)),
  )
  const [expandedCourses, setExpandedCourses] = useState<Set<string>>(() => new Set())
  const [markingId, setMarkingId] = useState<string | null>(null)

  const toggleCourse = (courseId: string) => {
    setExpandedCourses((s) => {
      const next = new Set(s)
      if (next.has(courseId)) next.delete(courseId)
      else next.add(courseId)
      return next
    })
  }

  const markComplete = async (moduleId: string) => {
    if (completedModules.has(moduleId)) return
    setMarkingId(moduleId)
    try {
      const res = await fetch('/api/parent-courses/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId }),
      })
      if (res.ok) setCompletedModules((s) => new Set([...s, moduleId]))
    } finally {
      setMarkingId(null)
    }
  }

  const materialTypeIcon = (type: ParentMaterial['type']) => {
    if (type === 'video') return <PlayCircle className="h-4 w-4 text-[var(--emerald)]" />
    if (type === 'quiz') return <span className="text-xs font-bold text-amber-600">Q</span>
    return <BookOpen className="h-4 w-4 text-[var(--slate)]" />
  }

  if (courses.length === 0) {
    return (
      <div className="p-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--emerald)]">
          Parent Education
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Learning Resources</h1>
        <Card className="mt-8">
          <CardContent className="flex min-h-[220px] flex-col items-center justify-center p-8 text-center">
            <BookOpen className="h-12 w-12 text-[var(--slate-light)]" />
            <p className="mt-4 font-semibold text-[var(--navy)]">No courses available yet</p>
            <p className="mt-1 max-w-sm text-sm text-[var(--slate)]">
              Your school has not published any parent education courses yet.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--emerald)]">
          Parent Education
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Learning Resources</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          Courses and resources to help you understand and support Montessori education at home.
        </p>
      </div>

      <div className="space-y-5">
        {courses.map((course) => {
          const isExpanded = expandedCourses.has(course.id)
          const totalModules = course.modules.length
          const completedCount = course.modules.filter((m) => completedModules.has(m.id)).length
          const progressPercent = totalModules > 0 ? Math.round((completedCount / totalModules) * 100) : 0

          return (
            <Card key={course.id}>
              <CardContent className="p-0">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-4 p-5 text-left"
                  onClick={() => toggleCourse(course.id)}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-[var(--navy)]">{course.title}</h2>
                      {completedCount === totalModules && totalModules > 0 && (
                        <Badge variant="success">Completed</Badge>
                      )}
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
                    {totalModules > 0 && (
                      <div className="mt-3 flex items-center gap-3">
                        <div className="h-1.5 w-32 overflow-hidden rounded-full bg-[var(--bg-soft)]">
                          <div
                            className="h-full rounded-full bg-[var(--emerald)] transition-all"
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>
                        <span className="text-xs text-[var(--slate)]">
                          {completedCount}/{totalModules} modules
                        </span>
                      </div>
                    )}
                  </div>
                  {isExpanded ? (
                    <ChevronDown className="h-5 w-5 shrink-0 text-[var(--slate)]" />
                  ) : (
                    <ChevronRight className="h-5 w-5 shrink-0 text-[var(--slate)]" />
                  )}
                </button>

                {isExpanded && course.modules.length > 0 && (
                  <div className="border-t border-[var(--line)] px-5 pb-5 pt-4 space-y-3">
                    {course.modules.map((mod) => {
                      const done = completedModules.has(mod.id)
                      return (
                        <div
                          key={mod.id}
                          className={`rounded-[10px] border p-4 transition-colors ${
                            done
                              ? 'border-[var(--emerald)] bg-[var(--emerald-tint)]'
                              : 'border-[var(--line)] bg-[var(--bg)]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2">
                              {done ? (
                                <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--emerald)]" />
                              ) : (
                                <div className="h-5 w-5 shrink-0 rounded-full border-2 border-[var(--line)]" />
                              )}
                              <div>
                                <p className="font-semibold text-[var(--navy)]">{mod.title}</p>
                                {mod.description && (
                                  <p className="mt-0.5 text-sm text-[var(--slate)]">{mod.description}</p>
                                )}
                              </div>
                            </div>
                            {!done && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="shrink-0 gap-1.5 text-xs"
                                disabled={markingId === mod.id}
                                onClick={() => markComplete(mod.id)}
                              >
                                {markingId === mod.id ? 'Saving…' : 'Mark complete'}
                              </Button>
                            )}
                          </div>

                          {mod.materials.length > 0 && (
                            <div className="mt-3 space-y-2 pl-7">
                              {mod.materials.map((mat) => (
                                <div key={mat.id} className="flex items-center gap-2 text-sm">
                                  {materialTypeIcon(mat.type)}
                                  {mat.video_url ? (
                                    <a
                                      href={mat.video_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-medium text-[var(--navy)] underline-offset-2 hover:underline"
                                    >
                                      {mat.title}
                                    </a>
                                  ) : (
                                    <span className="font-medium text-[var(--navy)]">{mat.title}</span>
                                  )}
                                  <Badge variant="outline" className="text-[10px]">
                                    {mat.type}
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
