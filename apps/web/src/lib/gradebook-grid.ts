import {
  latestScore,
  needsRevisit,
  skillSummary,
  type GradebookScore,
  type SkillTrend,
  type GradebookSkill,
  type MasteryLevel,
} from '@/lib/gradebook'

// View-model for the teacher grading grid (GB-2): students as rows, skills as columns.

export const LEVEL_LABELS: Record<MasteryLevel, string> = {
  0: 'Not yet',
  1: 'Introduced',
  2: 'Practising',
  3: 'Confident',
  4: 'Mastered',
}

export type GridStudent = { id: string; name: string }
export type GridCell = {
  studentId: string
  skillId: string
  /** Attempts in ascending order. */
  scores: GradebookScore[]
  latest: GradebookScore | null
  level: MasteryLevel | null
  label: string
  attempts: number
  revisit: boolean
}
export type GridRow = { student: GridStudent; cells: GridCell[] }
export type GradebookGrid = { skills: GradebookSkill[]; rows: GridRow[] }

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

/** Active skills only, ordered by sort_order and then name. */
export function orderSkills<T extends Pick<GradebookSkill, 'archived' | 'sort_order' | 'name'>>(skills: readonly T[]): T[] {
  return skills
    .filter((s) => !s.archived)
    .sort((a, b) => a.sort_order - b.sort_order || collator.compare(a.name, b.name))
}

export function buildGradebookGrid(input: {
  students: readonly GridStudent[]
  skills: readonly GradebookSkill[]
  scores: readonly GradebookScore[]
  now: Date | number | string
  /** Revisit thresholds; the same values must be passed to buildRevisitQueue. */
  afterDays?: number
  belowLevel?: number
}): GradebookGrid {
  const skills = orderSkills(input.skills)
  const students = [...input.students].sort((a, b) => collator.compare(a.name, b.name))
  const byCell = new Map<string, GradebookScore[]>()
  for (const score of input.scores) {
    const key = `${score.student_id}:${score.skill_id}`
    const list = byCell.get(key)
    if (list) list.push(score)
    else byCell.set(key, [score])
  }
  const rows = students.map((student) => ({
    student,
    cells: skills.map((skill): GridCell => {
      const scores = (byCell.get(`${student.id}:${skill.id}`) ?? []).slice().sort((a, b) => a.attempt - b.attempt)
      const latest = latestScore(scores)
      return {
        studentId: student.id,
        skillId: skill.id,
        scores,
        latest,
        level: latest ? latest.level : null,
        label: latest ? LEVEL_LABELS[latest.level] : 'Not assessed',
        attempts: scores.length,
        revisit: needsRevisit(scores, { now: input.now, afterDays: input.afterDays, belowLevel: input.belowLevel }),
      }
    }),
  }))
  return { skills, rows }
}

// ---- Revisit queue (GB-6) ------------------------------------------------------------------

export const REVISIT_AFTER_DAYS_OPTIONS = [7, 14, 21, 30] as const
export const REVISIT_BELOW_LEVEL_OPTIONS = [2, 3, 4] as const
export const DEFAULT_REVISIT_AFTER_DAYS = 14
export const DEFAULT_REVISIT_BELOW_LEVEL = 3

export type RevisitOptions = {
  now: Date | number | string
  afterDays?: number
  belowLevel?: number
}

export type RevisitRow = {
  studentId: string
  studentName: string
  skillId: string
  skillName: string
  subject: string
  latestLevel: MasteryLevel
  attempts: number
  lastAssessedOn: string
  daysSince: number
  trend: SkillTrend
}

const DAY_MS = 86_400_000

function daysBetween(assessedOn: string, now: RevisitOptions['now']): number {
  const assessed = Date.parse(`${assessedOn}T00:00:00Z`)
  const current = now instanceof Date ? now.getTime() : new Date(now).getTime()
  if (Number.isNaN(assessed) || Number.isNaN(current)) return 0
  return Math.max(0, Math.floor((current - assessed) / DAY_MS))
}

/**
 * Student + skill pairs that need another attempt, most overdue first, then lowest level, then
 * student name, then skill name, then ids. Uses needsRevisit for the rule, so it always agrees with
 * the grid tag when given the same thresholds. Archived skills and unassessed pairs are excluded
 * (the grid already drops archived skills).
 */
export function buildRevisitQueue(grid: GradebookGrid, options: RevisitOptions): RevisitRow[] {
  const skills = new Map(grid.skills.map((skill) => [skill.id, skill]))
  const rows: RevisitRow[] = []
  for (const row of grid.rows) {
    for (const cell of row.cells) {
      const skill = skills.get(cell.skillId)
      if (!skill || skill.archived || !cell.latest) continue
      if (!needsRevisit(cell.scores, options)) continue
      const summary = skillSummary(cell.scores)
      rows.push({
        studentId: row.student.id,
        studentName: row.student.name,
        skillId: skill.id,
        skillName: skill.name,
        subject: skill.subject,
        latestLevel: cell.latest.level,
        attempts: cell.attempts,
        lastAssessedOn: cell.latest.assessed_on,
        daysSince: daysBetween(cell.latest.assessed_on, options.now),
        trend: summary.trend,
      })
    }
  }
  return rows.sort(
    (a, b) =>
      b.daysSince - a.daysSince ||
      a.latestLevel - b.latestLevel ||
      collator.compare(a.studentName, b.studentName) ||
      collator.compare(a.skillName, b.skillName) ||
      (a.studentId < b.studentId ? -1 : a.studentId > b.studentId ? 1 : 0) ||
      (a.skillId < b.skillId ? -1 : a.skillId > b.skillId ? 1 : 0),
  )
}

export type RevisitGroup = { key: string; title: string; subtitle: string; rows: RevisitRow[] }

/** Groups keep the queue order inside each group; groups are ordered by their most overdue row. */
function groupRows(rows: readonly RevisitRow[], keyOf: (r: RevisitRow) => string, titleOf: (r: RevisitRow) => string, subtitleOf: (r: RevisitRow) => string): RevisitGroup[] {
  const groups = new Map<string, RevisitGroup>()
  for (const row of rows) {
    const key = keyOf(row)
    const group = groups.get(key)
    if (group) group.rows.push(row)
    else groups.set(key, { key, title: titleOf(row), subtitle: subtitleOf(row), rows: [row] })
  }
  return [...groups.values()]
}

export function groupRevisitBySkill(rows: readonly RevisitRow[]): RevisitGroup[] {
  return groupRows(rows, (r) => r.skillId, (r) => r.skillName, (r) => r.subject)
}

export function groupRevisitByStudent(rows: readonly RevisitRow[]): RevisitGroup[] {
  return groupRows(rows, (r) => r.studentId, (r) => r.studentName, () => '')
}

/** "14 days" style text for the empty state and controls. */
export function revisitRuleText(afterDays: number, belowLevel: number): string {
  return `Every skill was assessed in the last ${afterDays} days or is at level ${belowLevel} and above.`
}
