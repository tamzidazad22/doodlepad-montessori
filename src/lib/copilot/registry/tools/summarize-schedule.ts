import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ToolContext } from '@/lib/copilot/context'
import type { ActionCard } from '@/lib/copilot/tools'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getSchoolTimeZone } from '@/lib/school-week'
import { cleanName, loadGuideNames, loadVisibleClasses, personName } from '@/lib/copilot/lookup'
import {
  MAX_SCHEDULE_DAYS,
  aggregateSchedule,
  detectConflicts,
  findScheduleGaps,
  loadScheduleSessions,
  resolveScheduleRange,
  scheduleRangeLabel,
  type ScheduleConflict,
  type ScheduleDay,
  type ScheduleRange,
} from '@/lib/copilot/report-data'
import { mondayOf } from '@/lib/week-calendar'

const CONFLICT_CAP = 20

export interface ScheduleConflictOut {
  kind: 'guide' | 'student'
  person: string
  date: string
  sessions: Array<{ id: string; className: string; activityTitle: string; start: string; end: string }>
}

export interface ScheduleSummaryResult {
  message: string
  range: ScheduleRange | null
  timeZone: string
  days: ScheduleDay[]
  totals: { sessions: number; scheduledHours: number; perClass: Array<{ classId: string; className: string; sessions: number }> }
  cancelled: number
  conflicts: ScheduleConflictOut[]
  conflictCount: number
  gaps: Array<{ classId: string; className: string }>
  truncated: boolean
  card?: ActionCard
}

const emptyTotals = { sessions: 0, scheduledHours: 0, perClass: [] }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const summarizeScheduleTool = defineTool({
  name: 'summarize_schedule',
  description:
    'Summarize the class schedule for a date range (default: the current school week, Monday to Sunday): sessions by day, total scheduled hours, ' +
    'sessions per class, double-booked guides or students, and active classes with no sessions. Cancelled sessions are only counted. ' +
    `Ranges longer than ${MAX_SCHEDULE_DAYS} days are shortened. Optionally narrow to one class (classId) or one guide (guideId, a staff id from list_classes or list_staff). ` +
    'Use it for questions like "what is on this week", "is anyone double-booked" or "which classes have nothing scheduled". ' +
    'Report only what is returned; a summary card is shown to the user automatically. Teachers only see classes they guide.',
  input: z.object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('First day, YYYY-MM-DD. Defaults to Monday of the current week.'),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Last day, YYYY-MM-DD. Defaults to Sunday of the current week.'),
    classId: z.string().uuid().optional().describe('Only this class, an id from list_classes.'),
    guideId: z.string().uuid().optional().describe('Only sessions led by this guide (staff id).'),
  }),
  roles: ['operator', 'teacher_guide'],
  risk: 'read',
  kind: 'read',
  async run(input, ctx: ToolContext): Promise<ScheduleSummaryResult> {
    const { admin, schoolId } = ctx
    const timeZone = await getSchoolTimeZone(admin, schoolId)
    const empty = (message: string, range: ScheduleRange | null = null): ScheduleSummaryResult => ({
      message,
      range,
      timeZone,
      days: [],
      totals: emptyTotals,
      cancelled: 0,
      conflicts: [],
      conflictCount: 0,
      gaps: [],
      truncated: false,
    })

    const range = resolveScheduleRange({ from: input.from, to: input.to }, timeZone)
    if (!range) return empty('Those dates are not valid. Use real calendar dates in YYYY-MM-DD form.')

    const isTeacher = ctx.role === 'teacher_guide'
    const classes = await loadVisibleClasses(ctx, getTeacherWorkspace, { classId: input.classId })
    if (classes === null) return empty('The schedule could not be loaded. Please try again.', range)
    if (input.classId && classes.length === 0) {
      return empty(isTeacher ? 'I could not find that class in your classes.' : 'I could not find that class.', range)
    }
    const scoped = input.guideId ? classes.filter((c) => c.guide_ids.includes(input.guideId as string)) : classes
    if (isTeacher && classes.length === 0) return empty('You are not assigned to any classes yet, so there is no schedule to show.', range)

    const { sessions, failed } = await loadScheduleSessions(admin, {
      schoolId,
      range,
      restrictToClassIds: isTeacher ? classes.map((c) => c.id) : null,
      classId: input.classId,
      guideId: input.guideId,
    })
    if (failed) return empty('The schedule could not be loaded. Please try again.', range)

    const guideIds = [...new Set(sessions.flatMap((s) => s.guideIds))]
    const guideNames = await loadGuideNames(ctx, guideIds)
    const agg = aggregateSchedule(sessions, range, timeZone, guideNames)
    const gaps = findScheduleGaps(scoped, agg.live)

    // Conflicts, with names for the people involved (names only, school-scoped).
    const rawConflicts = detectConflicts(agg.live)
    const shownConflicts = rawConflicts.slice(0, CONFLICT_CAP)
    const studentIds = [...new Set(shownConflicts.filter((c) => c.kind === 'student').map((c) => c.personId))]
    const studentNames = new Map<string, string>()
    if (studentIds.length) {
      const { data } = await admin.from('students').select('id,first_name,last_name').eq('school_id', schoolId).in('id', studentIds)
      for (const s of (data || []) as Array<{ id: string; first_name: unknown; last_name: unknown }>) {
        studentNames.set(s.id, cleanName(personName(s.first_name, s.last_name)))
      }
    }
    const byId = new Map(agg.days.flatMap((d) => d.sessions.map((s) => [s.id, { ...s, date: d.date }] as const)))
    const liveById = new Map(agg.live.map((s) => [s.id, s]))
    const describe = (c: ScheduleConflict): ScheduleConflictOut => {
      const parts = c.sessionIds.map((id) => {
        const shown = byId.get(id)
        const raw = liveById.get(id)
        return {
          id,
          className: raw?.className ?? shown?.className ?? 'Class',
          activityTitle: raw?.activityTitle ?? shown?.activityTitle ?? 'Session',
          start: shown?.start ?? '',
          end: shown?.end ?? '',
        }
      })
      return {
        kind: c.kind,
        person: (c.kind === 'guide' ? guideNames.get(c.personId) : studentNames.get(c.personId)) || (c.kind === 'guide' ? 'A guide' : 'A student'),
        date: byId.get(c.sessionIds[0])?.date ?? '',
        sessions: parts,
      }
    }
    const conflicts = shownConflicts.map(describe)

    const label = scheduleRangeLabel(range)
    const t = agg.totals
    const parts = [`${plural(t.sessions, 'session')}, ${t.scheduledHours} scheduled hours`]
    if (rawConflicts.length) parts.push(plural(rawConflicts.length, 'double-booking'))
    if (gaps.length) parts.push(`${plural(gaps.length, 'class', 'classes')} with no sessions`)
    const rows: Array<{ label: string; value: string }> = [
      { label: 'Sessions', value: String(t.sessions) },
      { label: 'Scheduled hours', value: String(t.scheduledHours) },
    ]
    if (agg.cancelled) rows.push({ label: 'Cancelled (not counted)', value: String(agg.cancelled) })
    rows.push({ label: 'Double-bookings', value: String(rawConflicts.length) })
    rows.push({
      label: 'Classes with no sessions',
      value: gaps.length ? gaps.slice(0, 3).map((g) => g.className).join(', ') + (gaps.length > 3 ? ` +${gaps.length - 3}` : '') : 'None',
    })
    for (const c of t.perClass.slice(0, 10 - rows.length)) rows.push({ label: c.className, value: plural(c.sessions, 'session') })

    const card: ActionCard = {
      id: 'schedule_summary',
      type: 'schedule_summary',
      title: `Schedule: ${label}`,
      summary: `${parts.join('. ')}.${range.capped ? ` Showing the first ${MAX_SCHEDULE_DAYS} days.` : ''}`,
      breakdown: rows.slice(0, 10),
      payload: { from: range.from, to: range.to },
      successHref: `/sessions?week=${mondayOf(range.from)}`,
      successLabel: 'Open the schedule',
    }
    return {
      message:
        `Schedule for ${label}: ${parts.join('; ')}.` +
        (range.capped ? ` The range was shortened to ${MAX_SCHEDULE_DAYS} days.` : '') +
        (agg.truncated ? ` Only the first ${agg.days.reduce((n, d) => n + d.sessions.length, 0)} sessions are listed.` : ''),
      range,
      timeZone,
      days: agg.days,
      totals: t,
      cancelled: agg.cancelled,
      conflicts,
      conflictCount: rawConflicts.length,
      gaps,
      truncated: agg.truncated,
      card,
    }
  },
  modelOutput: (r) => {
    const { card: _card, ...facts } = r
    void _card
    return facts
  },
})
