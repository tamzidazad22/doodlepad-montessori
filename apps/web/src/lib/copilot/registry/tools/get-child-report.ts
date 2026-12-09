import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ToolContext } from '@/lib/copilot/context'
import type { ActionCard } from '@/lib/copilot/tools'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getSchoolTimeZone } from '@/lib/school-week'
import { loadVisibleClasses } from '@/lib/copilot/lookup'
import {
  NOT_FOUND_STUDENT_MESSAGE,
  REPORT_DEFAULT_DAYS,
  loadChildReportData,
  type ChildReportData,
} from '@/lib/copilot/report-data'

export interface ChildReportResult extends Partial<Omit<ChildReportData, 'student'>> {
  found: boolean
  message: string
  student: ChildReportData['student'] | null
  card?: ActionCard
}

const NOT_FOUND: ChildReportResult = { found: false, message: NOT_FOUND_STUDENT_MESSAGE, student: null }

const LEVEL_WORD = ['not yet observed', 'emerging', 'developing', 'secure', 'secure and completed']

/** Builds the read-only summary card (no confirm button) for a gathered report. */
export function buildChildReportCard(data: ChildReportData, role: ToolContext['role']): ActionCard {
  const { attendance: a, mastery, work, updates, upcoming, period } = data
  const rows: Array<{ label: string; value: string }> = []
  rows.push({ label: 'Period', value: `${period.from} to ${period.to} (${period.days} days)` })
  rows.push({
    label: 'Attendance',
    value:
      a.ratePercent === null
        ? 'Not marked in this period'
        : `${a.ratePercent}% (${a.present + a.late} of ${a.marked} marked sessions)`,
  })
  if (a.marked > 0 && (a.absent || a.late || a.excused)) {
    rows.push({ label: 'Absent / late / excused', value: `${a.absent} / ${a.late} / ${a.excused}` })
  }
  rows.push({ label: 'Goals with observations', value: String(mastery.total) })
  for (const s of mastery.skills.slice(0, 3)) {
    const trend = s.change === null || s.change === 0 ? '' : s.change > 0 ? `, up ${s.change}` : `, down ${-s.change}`
    rows.push({ label: s.goal, value: `${LEVEL_WORD[s.level] ?? s.stage} (${s.level}/4)${trend}` })
  }
  rows.push({ label: 'Work submitted', value: String(work.total) })
  rows.push({ label: 'Shared with family', value: String(updates.total) })
  rows.push({ label: 'Sessions next week', value: String(upcoming.length) })
  const bits = [
    a.ratePercent === null ? 'no attendance marked' : `${a.ratePercent}% attendance`,
    `${mastery.total} goal${mastery.total === 1 ? '' : 's'} observed`,
    `${work.total} piece${work.total === 1 ? '' : 's'} of work`,
  ]
  return {
    id: 'child_report',
    type: 'child_report',
    title: `Progress report: ${data.student.name}`,
    summary: `Last ${period.days} days: ${bits.join(', ')}.${data.dataGaps.length ? ` ${data.dataGaps.length} gap${data.dataGaps.length === 1 ? '' : 's'} in the data.` : ''}`,
    breakdown: rows.slice(0, 10),
    payload: { studentId: data.student.id, from: period.from, to: period.to },
    successHref: role === 'teacher_guide' ? `/teacher-learners/${data.student.id}` : '/learning-progress',
    successLabel: role === 'teacher_guide' ? 'Open learner profile' : 'Open learning progress',
  }
}

export const getChildReportTool = defineTool({
  name: 'get_child_report',
  description:
    'Gather the facts for a progress report on one student over the last N days: attendance, learning observations by goal, recent work, ' +
    'updates already shared with the family, and sessions coming up. Get studentId from find_student_or_family first; never guess one. ' +
    'Use it when asked for a report, summary or update about a child, or to help write a note to a parent. ' +
    'Base the report ONLY on these facts, say plainly what is missing (see dataGaps), and never invent grades, attendance or progress. ' +
    'Write warmly and in plain language. Do not add details such as birthdays, health, contact or billing information. ' +
    'A report card is shown to the user automatically. Teachers can only report on students in classes they guide.',
  input: z.object({
    studentId: z.string().uuid().describe('Id of the student, from find_student_or_family.'),
    days: z.number().int().min(7).max(180).optional().describe(`How many days back to cover, 7 to 180. Defaults to ${REPORT_DEFAULT_DAYS}.`),
  }),
  roles: ['operator', 'teacher_guide'],
  risk: 'read',
  kind: 'read',
  async run(input, ctx: ToolContext): Promise<ChildReportResult> {
    const { admin, schoolId } = ctx
    const classes = await loadVisibleClasses(ctx, getTeacherWorkspace)
    if (classes === null) return { found: false, message: 'The report could not be loaded. Please try again.', student: null }
    const mine = classes.filter((c) => c.student_ids.includes(input.studentId))
    const isTeacher = ctx.role === 'teacher_guide'
    // Teachers: only students in a class they guide. The same message covers "not yours" and "not in this school".
    if (isTeacher && mine.length === 0) return NOT_FOUND

    const timeZone = await getSchoolTimeZone(admin, schoolId)
    const data = await loadChildReportData(admin, {
      schoolId,
      studentId: input.studentId,
      days: input.days ?? REPORT_DEFAULT_DAYS,
      timeZone,
      classes: mine.map((c) => ({ id: c.id, name: c.name })),
      restrictToClassIds: isTeacher ? mine.map((c) => c.id) : null,
    })
    if (!data) return NOT_FOUND
    const card = buildChildReportCard(data, ctx.role)
    return {
      found: true,
      message: `Report for ${data.student.name} covering ${data.period.from} to ${data.period.to}.`,
      student: data.student,
      period: data.period,
      attendance: data.attendance,
      mastery: data.mastery,
      work: data.work,
      updates: data.updates,
      upcoming: data.upcoming,
      dataGaps: data.dataGaps,
      card,
    }
  },
  modelOutput: (r) => {
    const { card: _card, ...facts } = r
    void _card
    return facts
  },
})
