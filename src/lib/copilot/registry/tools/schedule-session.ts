import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { PreviewResult } from '../types'
import { buildScheduleSessionCard } from '@/lib/copilot/tools'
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
  startsAt: z.string().describe('Start time as an ISO 8601 date-time, e.g. 2026-03-02T09:00:00-05:00. Resolve relative dates before calling.'),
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
const NO_CLASS = 'An operator needs to assign you to a class before Copilot can prepare a session.'

export const scheduleSessionTool = defineTool<ScheduleSessionInput, PreviewResult, ToolRunResult, ToolContext>({
  name: 'schedule_session',
  description:
    'Prepare a learning session on the school calendar for a class and an assigned activity, for the user to confirm. ' +
    'Requires a real classId, an activityId (UUID) and a start time. Do not guess ids.',
  input: scheduleSessionInput,
  roles: ['operator', 'teacher_guide'],
  risk: 'low',
  kind: 'write',
  preview(input, ctx) {
    if (ctx.role === 'teacher_guide' && ctx.school.activeClasses.length === 0) return { reply: NO_CLASS }
    if (!isUuid(input.activityId) || !ctx.school.activeClasses.some((c) => c.id === input.classId)) {
      return { reply: ASK_CLASS }
    }
    const card = buildScheduleSessionCard(input, ctx.school)
    return card ?? { reply: ASK_CLASS }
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
