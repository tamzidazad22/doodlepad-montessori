'use client'

import { useState } from 'react'
import { THEME_LESSON_DAYS, type ThemeLesson, type ThemeLessonDay, type WeeklyTheme } from '@/lib/weekly-theme'

type ScheduledLesson = ThemeLesson & { subject: string }

export default function WeeklyThemeSavedLessons({ theme }: { theme: WeeklyTheme }) {
  const [viewDay, setViewDay] = useState<ThemeLessonDay | 'all'>('Monday')

  const grouped: Record<ThemeLessonDay, ScheduledLesson[]> = {
    Monday: [], Tuesday: [], Wednesday: [], Thursday: [], Friday: [],
  }
  if (theme.subject_focus) {
    for (const sf of theme.subject_focus) {
      if (!sf.lessons) continue
      for (const l of sf.lessons) {
        if (grouped[l.day]) grouped[l.day].push({ ...l, subject: sf.subject })
      }
    }
  }

  const total = Object.values(grouped).reduce((sum, arr) => sum + arr.length, 0)
  if (total === 0) return null

  const daysToShow = viewDay === 'all' ? THEME_LESSON_DAYS : [viewDay]

  return (
    <div className="rounded-[12px] border border-[var(--line)] bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
        <div>
          <h3 className="text-base font-extrabold text-[var(--navy)]">Daily Lessons &amp; Projects</h3>
          <p className="text-xs text-[var(--slate)]">Inquiry lessons, experiments, and project milestones scheduled for this week.</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {THEME_LESSON_DAYS.map((d) => {
            const cnt = grouped[d].length
            const active = viewDay === d
            return (
              <button
                key={d}
                type="button"
                onClick={() => setViewDay(d)}
                className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                  active ? 'bg-[var(--navy)] text-white' : 'border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--navy)] hover:bg-white'
                }`}
              >
                {d.slice(0, 3)}
                {cnt > 0 && <span className={`rounded-full px-1 py-0 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'}`}>{cnt}</span>}
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => setViewDay('all')}
            className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
              viewDay === 'all' ? 'bg-[var(--navy)] text-white' : 'border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--navy)] hover:bg-white'
            }`}
          >
            All
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {daysToShow.map((d) => (
          <div key={d} className="space-y-2">
            {viewDay === 'all' && (
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--navy)] border-b border-[var(--line)] pb-1">
                {d} ({grouped[d].length})
              </h4>
            )}
            {grouped[d].length === 0 ? (
              <p className="text-xs text-[var(--slate)] italic py-1">No lessons scheduled{viewDay !== 'all' ? ` for ${d}` : ''}.</p>
            ) : (
              <div className="space-y-2">
                {grouped[d].map((lesson) => (
                  <div key={lesson.id} className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-3 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[var(--navy)] border border-[var(--line)]">
                        {lesson.subject}
                      </span>
                      <span className="text-xs font-bold text-[var(--navy)]">{lesson.title}</span>
                    </div>
                    {lesson.notes && <p className="text-xs text-[var(--slate)] pl-1">{lesson.notes}</p>}
                    {lesson.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {lesson.skills.map((skill, idx) => (
                          <span key={idx} className="rounded-full border border-[var(--emerald)] bg-emerald-50 px-2 py-0.2 text-[10px] font-medium text-[var(--emerald-dark)]">
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
