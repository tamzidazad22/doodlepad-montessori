import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { PreviewResult } from '../types'
import type { ActionCard } from '@/lib/copilot/tools'
import { clock, formatInZone, joinNames, parseStartsAt, safeTimeZone } from '@/lib/copilot/configure'
import { assignedPlanTitles, assignmentForActivity, cleanName, cleanTitle, loadGuideNames } from '@/lib/copilot/lookup'
import type { ToolContext } from '@/lib/copilot/context'
import { isUuid } from '@/lib/curriculum'
import { validateSession } from '@/lib/learning-workflow'
import { getSchoolTimeZone } from '@/lib/school-week'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { toolFailure, type ToolRunResult } from './result'

export const scheduleSessionInput = z.object({
  classId: z.string().describe('Id of an active class you can schedule for. Never invent one.'),
  activityId: z.string().describe('UUID of an activity already assigned to the class.'),
  title: z.string().optional().describe('Session title.'),
  startsAt: z.string().describe('Start time as an ISO 8601 date-time WITH the school time zone offset, e.g. 2026-03-02T09:00:00-05:00. Resolve relative dates (tomorrow, Tuesday) against the current local date and time zone given in the system prompt before calling.'),
  durationMinutes: z.number().int().min(1).max(1440).optional().describe('Duration in minutes, 1 to 1440. Defaults to 60.'),
  notes: z.string().max(2000).optional().describe('Private notes for the session.'),
})
export type ScheduleSessionInput = z.infer<typeof scheduleSessionInput>

/** Stored ActionCard payload that the confirmed `run` receives. Not trusted. */
export const scheduleSessionPayload = z.object({
  classId: z.unknown(),
  activityId: z.unknown(),
  startsAt: z.unknown().optional(),
  endsAt: z.unknown().optional(),
  durationMinutes: z.unknown().optional(),
  studentIds: z.unknown().optional(),
  guideIds: z.unknown().optional(),
  notes: z.unknown().optional(),
})

const ASK_CLASS = 'Open the Calendar to choose the class and an assigned activity for this session.'
/** A time this far in the past is rejected (covers a request typed just before the card is built). */
const PAST_GRACE_MS = 5 * 60_000
const MAX_AHEAD_MS = 400 * 24 * 3600_000
const NO_CLASS = 'An operator needs to assign you to a class before Copilot can prepare a session.'

export const scheduleSessionTool = defineTool<ScheduleSessionInput, PreviewResult, ToolRunResult, ToolContext>({
  name: 'schedule_session',
  description:
    'Prepare a learning session on the school calendar for a class and an assigned activity, for the user to confirm. ' +
    'Requires a real classId, an activityId (UUID, from list_activities for that class) and a start time. Do not guess ids. The activity must belong to a curriculum plan assigned to the class.',
  input: scheduleSessionInput,
  roles: ['operator', 'teacher_guide'],
  risk: 'low',
  kind: 'write',
  async preview(input, ctx) {
    if (ctx.role === 'teacher_guide' && ctx.school.activeClasses.length === 0) return { reply: NO_CLASS }
    if (!isUuid(input.activityId) || !isUuid(input.classId) || !ctx.school.activeClasses.some((c) => c.id === input.classId)) {
      return { reply: ASK_CLASS }
    }
    const className = cleanName(ctx.school.activeClasses.find((c) => c.id === input.classId)?.name)

    // The class, with the assignments that decide which activities are schedulable.
    let schoolClass: { guide_ids?: unknown; assignments?: unknown } | null | undefined
    if (ctx.role === 'teacher_guide') {
      const workspace = await getTeacherWorkspace(ctx.user).catch(() => null)
      if (workspace && workspace.schoolId === ctx.schoolId) {
        schoolClass = workspace.classes.find((entry) => entry.id === input.classId && !entry.archived)
      }
    } else {
      const { data, error } = await ctx.admin
        .from('school_classes')
        .select('id,guide_ids,assignments')
        .eq('school_id', ctx.schoolId)
        .eq('id', input.classId)
        .eq('archived', false)
        .maybeSingle()
      if (error) return { reply: 'I could not check that class just now. Please try again in a moment.' }
      schoolClass = data
    }
    if (!schoolClass) return { reply: ASK_CLASS }
    const assignments = Array.isArray(schoolClass.assignments) ? (schoolClass.assignments as unknown[]) : []
    if (assignments.length === 0) {
      const titles = ctx.role === 'operator' ? ctx.school.curriculumPlans.slice(0, 5).map((p) => cleanTitle(p.title)).filter(Boolean) : []
      return {
        reply:
          `${className} has no schedulable activities yet: assign a curriculum plan first.` +
          (titles.length ? ` Your plans are ${joinNames(titles)}. I can create or update the class with one of them.` : ctx.role === 'teacher_guide' ? ' Ask an operator to assign one.' : ''),
      }
    }

    const { data: activity, error: activityError } = await ctx.admin
      .from('learning_activities')
      .select('id,plan_id,unit_index,unit_title,title')
      .eq('school_id', ctx.schoolId)
      .eq('id', input.activityId)
      .eq('archived', false)
      .maybeSingle()
    if (activityError) return { reply: 'I could not check that activity just now. Please try again in a moment.' }
    if (!activity || !assignmentForActivity(assignments, activity)) {
      const plans = assignedPlanTitles(assignments)
      return {
        reply: `${activity ? `${cleanTitle(activity.title)} is not part of` : 'I could not find that activity in'} the curriculum assigned to ${className}.${plans.length ? ` Its plans are ${joinNames(plans)}.` : ''} Ask me to list the activities for ${className} and pick one of those.`,
      }
    }

    // The model sends an ISO-8601 time with an offset; a time without one is read in the school's zone.
    const zone = safeTimeZone(ctx.school.timeZone)
    const start = parseStartsAt(input.startsAt, zone)
    if (!start.ok) return { reply: start.error }
    const now = clock.now().getTime()
    if (start.ms < now - PAST_GRACE_MS) {
      return { reply: `${formatInZone(start.ms, zone)} has already passed. What day and time would you like?` }
    }
    if (start.ms > now + MAX_AHEAD_MS) {
      return { reply: `${formatInZone(start.ms, zone)} is more than a year away. Could you double-check the date?` }
    }
    const duration = input.durationMinutes ?? 60
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) return { reply: 'Choose a session length between 1 and 1440 minutes.' }
    const endsAt = new Date(start.ms + duration * 60_000).toISOString()
    const guideIds = Array.isArray(schoolClass.guide_ids) ? (schoolClass.guide_ids as unknown[]).filter((g): g is string => typeof g === 'string') : []
    const guideNames = [...(await loadGuideNames(ctx, guideIds)).values()].filter(Boolean)
    const activityTitle = cleanTitle(activity.title)

    const breakdown: NonNullable<ActionCard['breakdown']> = [
      { label: 'Class / Cohort', value: className },
      { label: 'Activity', value: activityTitle },
      { label: 'Start Time', value: formatInZone(start.ms, zone) },
      { label: 'Duration', value: `${duration} minutes` },
      { label: 'Guides', value: guideNames.length ? joinNames(guideNames) : 'None assigned' },
    ]
    if (input.notes) breakdown.push({ label: 'Studio Notes', value: input.notes })
    return {
      id: 'schedule_session',
      type: 'schedule_session',
      title: 'Schedule Learning Session',
      summary: `Schedule ${activityTitle} for ${className} on ${formatInZone(start.ms, zone)}.`,
      breakdown,
      confirmLabel: 'Confirm & Schedule Session',
      payload: {
        classId: input.classId,
        activityId: input.activityId,
        title: input.title || activityTitle,
        startsAt: start.iso,
        endsAt,
        durationMinutes: duration,
        notes: input.notes,
      },
      successHref: '/sessions',
      successLabel: 'View in Calendar →',
    }
  },
  async run(payload, ctx) {
    const p = scheduleSessionPayload.safeParse(payload)
    if (!p.success) return toolFailure(400, 'Choose a class and an assigned activity before scheduling.')
    const d = p.data
    const { classId, activityId } = d
    if (!isUuid(classId) || !isUuid(activityId)) {
      return toolFailure(400, 'Choose a class and an assigned activity before scheduling.')
    }
    const startsAt = typeof d.startsAt === 'string' ? d.startsAt : ''
    const startTime = Date.parse(startsAt)
    const durationMinutes = d.durationMinutes ?? 60
    if (
      !Number.isFinite(startTime) ||
      (d.endsAt === undefined &&
        (typeof durationMinutes !== 'number' || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440))
    ) {
      return toolFailure(400, 'Choose a valid session time and duration.')
    }
    const endsAt = d.endsAt ?? new Date(startTime + Number(durationMinutes) * 60_000).toISOString()

    let schoolClass: { student_ids?: unknown; guide_ids?: unknown } | null | undefined
    if (ctx.role === 'teacher_guide') {
      const workspace = await getTeacherWorkspace(ctx.user).catch(() => null)
      if (workspace && workspace.schoolId === ctx.schoolId) {
        schoolClass = workspace.classes.find((entry) => entry.id === classId && !entry.archived)
      }
    } else {
      const { data, error } = await ctx.admin
        .from('school_classes')
        .select('id,student_ids,guide_ids')
        .eq('school_id', ctx.schoolId)
        .eq('id', classId)
        .eq('archived', false)
        .maybeSingle()
      if (error) return toolFailure(500, 'Could not verify the selected class.')
      schoolClass = data
    }
    if (!schoolClass) return toolFailure(403, 'Choose an active class you manage.')

    let session
    try {
      session = validateSession({
        class_id: classId,
        activity_id: activityId,
        student_ids: d.studentIds === undefined ? schoolClass.student_ids : d.studentIds,
        guide_ids: d.guideIds === undefined ? schoolClass.guide_ids : d.guideIds,
        starts_at: startsAt,
        ends_at: endsAt,
        timezone: await getSchoolTimeZone(ctx.admin, ctx.schoolId),
        status: 'planned',
        private_notes: d.notes ?? '',
        adaptations: {},
      })
    } catch {
      return toolFailure(400, 'Choose a valid time and participants for this session.')
    }

    const { data, error } = await ctx.admin.rpc('save_learning_session', {
      p_actor: ctx.userId,
      p_school: ctx.schoolId,
      p_id: null,
      p_version: 1,
      p_data: session,
    })
    if (error || !data) {
      if (error?.code === '42501') return toolFailure(403, 'Choose an active class you manage.')
      if (error?.code === '23P01') return toolFailure(409, 'A participant already has a session at this time.')
      if (error?.code === '23514') return toolFailure(400, 'Choose an assigned activity and active participants from this class.')
      return toolFailure(500, 'Could not schedule the session.')
    }
    return {
      ok: true,
      message: 'Session added to the school calendar.',
      href: '/sessions',
      label: 'View in Calendar →',
      session: data,
    }
  },
})
