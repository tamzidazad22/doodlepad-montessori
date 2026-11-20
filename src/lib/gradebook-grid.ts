import {
  latestScore,
  needsRevisit,
  type GradebookScore,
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
        revisit: needsRevisit(scores, { now: input.now }),
      }
    }),
  }))
  return { skills, rows }
}
