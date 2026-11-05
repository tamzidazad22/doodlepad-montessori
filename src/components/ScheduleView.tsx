'use client'

import { useRouter } from 'next/navigation'

export type ScheduleChoice = { id: string; name: string }

/** Switches the home calendar between the whole school, one class and one teacher. */
export default function ScheduleView({
  classes,
  teachers,
  classId,
  teacherId,
  week,
  basePath = '/dashboard',
}: {
  classes: ScheduleChoice[]
  teachers: ScheduleChoice[]
  classId: string
  teacherId: string
  /** The Monday being shown, kept when the view changes. Empty for the current week. */
  week: string
  basePath?: string
}) {
  const router = useRouter()
  const value = classId ? `class:${classId}` : teacherId ? `teacher:${teacherId}` : ''

  function change(next: string) {
    const params = new URLSearchParams()
    if (week) params.set('week', week)
    if (next.startsWith('class:')) params.set('class', next.slice(6))
    if (next.startsWith('teacher:')) params.set('teacher', next.slice(8))
    const query = params.toString()
    router.push(query ? `${basePath}?${query}` : basePath)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="schedule-view" className="text-sm font-medium text-[var(--navy)]">
        Schedule for
      </label>
      <select
        id="schedule-view"
        value={value}
        onChange={(e) => change(e.target.value)}
        className="rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-sm text-[var(--navy)]"
      >
        <option value="">Whole school</option>
        {classes.length > 0 && (
          <optgroup label="By class">
            {classes.map((c) => (
              <option key={c.id} value={`class:${c.id}`}>
                {c.name}
              </option>
            ))}
          </optgroup>
        )}
        {teachers.length > 0 && (
          <optgroup label="By teacher">
            {teachers.map((t) => (
              <option key={t.id} value={`teacher:${t.id}`}>
                {t.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </div>
  )
}
