import type { ModuleVisibility } from '@/lib/modules'

// Pure gradebook logic (GB-1). No server-only, no Supabase: everything here is unit tested and
// shared by the server module and, later, the teacher and parent views.

export type MasteryLevel = 0 | 1 | 2 | 3 | 4
export type MasteryMilestoneName = 'Mastered' | 'Practicing' | 'Introduced'

export type EvidenceItem = { file_id?: string; url?: string; title?: string }

export type GradebookSkill = {
  id: string
  school_id: string
  class_id: string | null
  subject: string
  name: string
  description: string
  source: 'goal' | 'custom'
  source_activity_id: string | null
  source_goal: string | null
  archived: boolean
  sort_order: number
  created_by: string
  created_at: string
  updated_at: string
  version: number
}

export type GradebookScore = {
  id: string
  school_id: string
  student_id: string
  skill_id: string
  class_id: string
  level: MasteryLevel
  attempt: number
  assessed_on: string // YYYY-MM-DD
  session_id: string | null
  note: string
  evidence: EvidenceItem[]
  created_by: string
  created_at: string
  updated_at: string
  version: number
}

export const MAX_NOTE_LENGTH = 2000
export const MAX_SKILL_NAME_LENGTH = 160
const DAY_MS = 86_400_000

/** The gradebook module flag gates every gradebook route; strictly true only. */
export function gradebookEnabled(visibility: Partial<ModuleVisibility> | null | undefined): boolean {
  return visibility?.gradebook === true
}

export function isMasteryLevel(value: unknown): value is MasteryLevel {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 4
}

/** Same mapping as the parent mastery view (mastery-progress.ts). */
export function milestoneForLevel(level: number): MasteryMilestoneName {
  if (level >= 4) return 'Mastered'
  if (level >= 2) return 'Practicing'
  return 'Introduced'
}

export type ScoreInput = { level: unknown; note?: unknown; evidence?: unknown; attempt?: unknown }
export type ValidatedScore = { level: MasteryLevel; note: string; evidence: EvidenceItem[]; attempt?: number }
export type ScoreValidation = { ok: true; value: ValidatedScore } | { ok: false; errors: string[] }

export function validateScoreInput(input: ScoreInput | null | undefined): ScoreValidation {
  const errors: string[] = []
  const src = input ?? { level: undefined }
  if (!isMasteryLevel(src.level)) errors.push('Level must be a whole number from 0 to 4.')

  let note = ''
  if (src.note !== undefined && src.note !== null) {
    if (typeof src.note !== 'string') errors.push('Note must be text.')
    else if (src.note.length > MAX_NOTE_LENGTH) errors.push(`Note can be up to ${MAX_NOTE_LENGTH} characters.`)
    else note = src.note
  }

  const evidence: EvidenceItem[] = []
  if (src.evidence !== undefined && src.evidence !== null) {
    if (!Array.isArray(src.evidence)) errors.push('Evidence must be a list.')
    else {
      for (const raw of src.evidence) {
        const item = raw as Record<string, unknown> | null
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          errors.push('Each evidence item must be an object.')
          continue
        }
        const fileId = typeof item.file_id === 'string' ? item.file_id.trim() : ''
        const url = typeof item.url === 'string' ? item.url.trim() : ''
        if (!fileId && !url) {
          errors.push('Each evidence item needs a file or a link.')
          continue
        }
        if (url && !/^https?:\/\//i.test(url)) {
          errors.push('Evidence links must start with http:// or https://.')
          continue
        }
        if (item.title !== undefined && typeof item.title !== 'string') {
          errors.push('Evidence titles must be text.')
          continue
        }
        const out: EvidenceItem = {}
        if (fileId) out.file_id = fileId
        if (url) out.url = url
        if (typeof item.title === 'string' && item.title.trim()) out.title = item.title.trim()
        evidence.push(out)
      }
    }
  }

  let attempt: number | undefined
  if (src.attempt !== undefined && src.attempt !== null) {
    if (typeof src.attempt !== 'number' || !Number.isInteger(src.attempt) || src.attempt < 1)
      errors.push('Attempt must be a whole number of 1 or more.')
    else attempt = src.attempt
  }

  if (errors.length) return { ok: false, errors }
  const value: ValidatedScore = { level: src.level as MasteryLevel, note, evidence }
  if (attempt !== undefined) value.attempt = attempt
  return { ok: true, value }
}

type ScoreLike = Pick<GradebookScore, 'level' | 'attempt'> & Partial<Pick<GradebookScore, 'assessed_on'>>

/** Attempts in ascending order (a copy; never mutates the input). */
function ordered<T extends ScoreLike>(scores: readonly T[] | null | undefined): T[] {
  return [...(scores ?? [])].sort((a, b) => a.attempt - b.attempt)
}

/** The next attempt number: highest recorded attempt + 1 (gaps do not get filled), or 1. */
export function nextAttempt(scores: readonly Pick<GradebookScore, 'attempt'>[] | null | undefined): number {
  let max = 0
  for (const s of scores ?? []) if (s.attempt > max) max = s.attempt
  return max + 1
}

/** The most recent score: the highest attempt number. */
export function latestScore<T extends ScoreLike>(scores: readonly T[] | null | undefined): T | null {
  const list = ordered(scores)
  return list.length ? list[list.length - 1] : null
}

/** The highest level reached; ties go to the later attempt. */
export function bestScore<T extends ScoreLike>(scores: readonly T[] | null | undefined): T | null {
  let best: T | null = null
  for (const s of ordered(scores)) if (!best || s.level >= best.level) best = s
  return best
}

export type Growth<T extends ScoreLike = GradebookScore> = {
  first: T | null
  latest: T | null
  delta: number
  attempts: T[]
}

/** First vs latest attempt. delta is 0 with fewer than two attempts. */
export function growth<T extends ScoreLike>(scores: readonly T[] | null | undefined): Growth<T> {
  const attempts = ordered(scores)
  const first = attempts[0] ?? null
  const latest = attempts[attempts.length - 1] ?? null
  return { first, latest, delta: attempts.length > 1 && first && latest ? latest.level - first.level : 0, attempts }
}

export type SkillTrend = 'up' | 'down' | 'flat' | 'new'
export type SkillSummary = { latest: MasteryLevel | null; best: MasteryLevel | null; attempts: number; trend: SkillTrend }

/** Trend compares the latest attempt with the one before it; one or no attempts is 'new'. */
export function skillSummary(scores: readonly ScoreLike[] | null | undefined): SkillSummary {
  const list = ordered(scores)
  if (!list.length) return { latest: null, best: null, attempts: 0, trend: 'new' }
  const latest = list[list.length - 1]
  const best = bestScore(list) as ScoreLike
  let trend: SkillTrend = 'new'
  if (list.length > 1) {
    const diff = latest.level - list[list.length - 2].level
    trend = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat'
  }
  return { latest: latest.level, best: best.level, attempts: list.length, trend }
}

/**
 * A skill needs a revisit when the latest score is below `belowLevel` and was assessed at least
 * `afterDays` ago (inclusive). A skill that was never assessed is not a "revisit".
 */
export function needsRevisit(
  scores: readonly (ScoreLike & { assessed_on: string })[] | null | undefined,
  options: { now: Date | number | string; afterDays?: number; belowLevel?: number },
): boolean {
  const afterDays = options.afterDays ?? 14
  const belowLevel = options.belowLevel ?? 3
  const latest = latestScore(scores)
  if (!latest || latest.level >= belowLevel) return false
  const assessed = Date.parse(`${latest.assessed_on}T00:00:00Z`)
  const now = options.now instanceof Date ? options.now.getTime() : new Date(options.now).getTime()
  if (Number.isNaN(assessed) || Number.isNaN(now)) return false
  return now - assessed >= afterDays * DAY_MS
}

export type GoalSkillCandidate = {
  name: string
  source: 'goal'
  source_activity_id: string
  source_goal: string
  subject: string
}

const normalizeName = (value: string) => value.replace(/\s+/g, ' ').trim()

/** One candidate skill per distinct goal (case and whitespace insensitive); first activity wins. */
export function skillsFromActivityGoals(
  activities: readonly { id: string; goals?: unknown; subject?: string | null }[] | null | undefined,
): GoalSkillCandidate[] {
  const seen = new Set<string>()
  const out: GoalSkillCandidate[] = []
  for (const activity of activities ?? []) {
    if (!Array.isArray(activity.goals)) continue
    for (const goal of activity.goals) {
      if (typeof goal !== 'string') continue
      const name = normalizeName(goal).slice(0, MAX_SKILL_NAME_LENGTH).trim()
      const key = name.toLowerCase()
      if (!name || seen.has(key)) continue
      seen.add(key)
      out.push({ name, source: 'goal', source_activity_id: activity.id, source_goal: goal, subject: activity.subject?.trim() || '' })
    }
  }
  return out
}
