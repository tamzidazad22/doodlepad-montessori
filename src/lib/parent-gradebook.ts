import {
  evidenceFileUrl,
  gradebookEnabled,
  normalizeEvidence,
  needsRevisit,
  skillSummary,
  type GradebookScore,
  type GradebookSkill,
  type MasteryLevel,
  type SkillTrend,
} from '@/lib/gradebook'

// Pure view-model for the parent gradebook (GB-5). No server-only, no Supabase: the loader in
// parent-gradebook-server.ts fetches rows and this module shapes them for the family.

export type ParentEvidence = { title: string; href: string; isImage: boolean }

export type ParentAttempt = {
  attempt: number
  level: MasteryLevel
  assessedOn: string
  note: string
  evidence: ParentEvidence[]
}

export type ParentSkill = {
  id: string
  name: string
  latest: MasteryLevel
  best: MasteryLevel
  trend: SkillTrend
  needsRevisit: boolean
  attempts: ParentAttempt[]
}

export type ParentSubjectGroup = { subject: string; skills: ParentSkill[] }

export type ParentAssignmentSummary = {
  assigned: number
  submitted: number
  onTime: number
  late: number
  missing: number
}

export type ParentGradebook = {
  subjects: ParentSubjectGroup[]
  assignments: ParentAssignmentSummary | null
}

export const GENERAL_SUBJECT = 'General'
const IMAGE_RE = /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i

/**
 * Parent-facing evidence: normalizeEvidence does the validation (http(s) links only, uuid file ids,
 * one entry per file id, capped), this only maps to the shape the view renders. Images are found
 * by the shared kind, plus the image extension on a link or title (svg included).
 */
export function parentEvidence(raw: unknown): ParentEvidence[] {
  return normalizeEvidence(raw).map((ev) => ({
    title: ev.title,
    href: ev.fileId ? evidenceFileUrl(ev.fileId) : (ev.url as string),
    isImage: ev.kind === 'image' || (ev.fileId ? IMAGE_RE.test(ev.title) : IMAGE_RE.test(ev.url ?? '')),
  }))
}

export type ParentScoreRow = Pick<GradebookScore, 'student_id' | 'skill_id' | 'level' | 'attempt' | 'assessed_on'> & {
  note?: string | null
  evidence?: unknown
}
export type ParentSkillRow = Pick<GradebookSkill, 'id' | 'name' | 'subject' | 'sort_order'> & { archived?: boolean }

/** Skills families may see: archived skills are hidden (restoring one brings its scores back). */
export const visibleParentSkills = (skills: readonly ParentSkillRow[]): ParentSkillRow[] =>
  skills.filter((s) => !s.archived)

/** Scores on visible (non-archived, known) skills only. */
export function visibleParentScores<T extends { skill_id: string }>(
  skills: readonly ParentSkillRow[],
  scores: readonly T[],
): T[] {
  const ids = new Set(visibleParentSkills(skills).map((s) => s.id))
  return scores.filter((s) => ids.has(s.skill_id))
}

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

/**
 * Builds one child's gradebook. Rows for any other student are ignored. Subjects are sorted with
 * "General" last; skills by sort_order then name.
 */
export function buildParentGradebook(input: {
  studentId: string
  skills: readonly ParentSkillRow[]
  scores: readonly ParentScoreRow[]
  assignments?: ParentAssignmentSummary | null
  now: Date | number
}): ParentGradebook {
  const byId = new Map(visibleParentSkills(input.skills).map((s) => [s.id, s]))
  const grouped = new Map<string, ParentScoreRow[]>()
  for (const row of input.scores) {
    if (row.student_id !== input.studentId || !byId.has(row.skill_id)) continue
    grouped.set(row.skill_id, [...(grouped.get(row.skill_id) ?? []), row])
  }

  const bySubject = new Map<string, { skill: ParentSkillRow; view: ParentSkill }[]>()
  for (const [skillId, rows] of grouped) {
    const skill = byId.get(skillId) as ParentSkillRow
    const attempts = [...rows].sort((a, b) => a.attempt - b.attempt)
    const sum = skillSummary(attempts)
    const view: ParentSkill = {
      id: skill.id,
      name: skill.name,
      latest: sum.latest as MasteryLevel,
      best: sum.best as MasteryLevel,
      trend: sum.trend,
      needsRevisit: needsRevisit(attempts, { now: input.now }),
      attempts: attempts.map((a) => ({
        attempt: a.attempt,
        level: a.level,
        assessedOn: a.assessed_on,
        note: typeof a.note === 'string' ? a.note : '',
        evidence: parentEvidence(a.evidence),
      })),
    }
    const subject = (skill.subject ?? '').trim() || GENERAL_SUBJECT
    bySubject.set(subject, [...(bySubject.get(subject) ?? []), { skill, view }])
  }

  const subjects = [...bySubject.entries()]
    .map(([subject, list]) => ({
      subject,
      skills: list
        .sort((a, b) => a.skill.sort_order - b.skill.sort_order || collator.compare(a.skill.name, b.skill.name))
        .map((x) => x.view),
    }))
    .sort((a, b) => {
      if (a.subject === GENERAL_SUBJECT) return b.subject === GENERAL_SUBJECT ? 0 : 1
      if (b.subject === GENERAL_SUBJECT) return -1
      return collator.compare(a.subject, b.subject)
    })
  return { subjects, assignments: input.assignments ?? null }
}

/**
 * Real scores are shown only when the school has the gradebook module on AND the child has at
 * least one score. Otherwise the portal keeps the derived mastery view.
 */
export function shouldUseRealGradebook(
  visibility: Parameters<typeof gradebookEnabled>[0],
  scoreCount: number,
): boolean {
  return gradebookEnabled(visibility) && scoreCount > 0
}
