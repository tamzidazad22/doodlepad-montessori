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
export const MAX_EVIDENCE_ITEMS = 6
export const MAX_EVIDENCE_TITLE_LENGTH = 120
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
        if (url && !/^https?:\/\//i.test(url) && !url.startsWith('/')) {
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
        if (typeof item.title === 'string' && item.title.trim())
          out.title = item.title.trim().slice(0, MAX_EVIDENCE_TITLE_LENGTH).trim()
        // The same file attached twice is kept once (first title wins).
        if (out.file_id && evidence.some((e) => e.file_id === out.file_id)) continue
        evidence.push(out)
      }
      if (evidence.length > MAX_EVIDENCE_ITEMS)
        errors.push(`Attach up to ${MAX_EVIDENCE_ITEMS} pieces of evidence per score.`)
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

// ---- Evidence on scores (GB-4) ---------------------------------------------------------------

export type EvidenceKind = 'image' | 'audio' | 'document' | 'link'
/** What parents (GB-5) and the teacher drawer render for one piece of evidence. */
export type ScoreEvidence = { fileId?: string; url?: string; title: string; kind: EvidenceKind }

const EVIDENCE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Kind from a media type when known, otherwise from the file extension in the name. Links are 'link'. */
export function evidenceKind(input: {
  mediaType?: string | null
  name?: string | null
  url?: string | null
  fileId?: string | null
}): EvidenceKind {
  const type = (input.mediaType ?? '').toLowerCase()
  if (type.startsWith('image/')) return 'image'
  if (type.startsWith('audio/')) return 'audio'
  if (type === 'text/lesson') return 'document'
  if (type) return 'document'
  if (!input.fileId && input.url) return 'link'
  const ext = /\.([a-z0-9]{1,5})$/i.exec((input.name ?? '').trim())?.[1]?.toLowerCase() ?? ''
  if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return 'image'
  if (['webm', 'ogg', 'mp3', 'wav', 'm4a', 'aac', 'mpeg'].includes(ext)) return 'audio'
  return 'document'
}

/** The existing authorised file path (never a storage URL). */
export const evidenceFileUrl = (fileId: string) => `/api/learning-files/${fileId}`

/**
 * Turns the stored jsonb into the parent-facing shape. Unknown shapes are dropped, URLs must be
 * http(s), titles are capped, a file id appears once and at most MAX_EVIDENCE_ITEMS are returned.
 * mediaTypes optionally maps file id to its media type for exact kind detection.
 */
export function normalizeEvidence(raw: unknown, mediaTypes?: Record<string, string | null | undefined>): ScoreEvidence[] {
  if (!Array.isArray(raw)) return []
  const out: ScoreEvidence[] = []
  const seen = new Set<string>()
  for (const entry of raw) {
    if (out.length >= MAX_EVIDENCE_ITEMS) break
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const item = entry as Record<string, unknown>
    const fileId = typeof item.file_id === 'string' ? item.file_id.trim() : ''
    const url = typeof item.url === 'string' ? item.url.trim() : ''
    const title = (typeof item.title === 'string' ? item.title.trim() : '').slice(0, MAX_EVIDENCE_TITLE_LENGTH).trim()
    if (fileId) {
      if (!EVIDENCE_UUID.test(fileId) || seen.has(fileId)) continue
      seen.add(fileId)
      out.push({ fileId, title: title || 'Student work', kind: evidenceKind({ mediaType: mediaTypes?.[fileId], name: title, fileId }) })
    } else if (url && (/^https?:\/\//i.test(url) || url.startsWith('/'))) {
      out.push({ url, title: title || url.slice(0, MAX_EVIDENCE_TITLE_LENGTH), kind: 'link' })
    }
  }
  return out
}

export type EvidenceOption = {
  fileId: string
  title: string
  kind: EvidenceKind
  mediaType: string
  sessionId: string
  sessionTitle: string
  sessionDate: string
}

/**
 * Files from one student's submitted work, newest session first. Only entries that carry a file id
 * and whose file is known (in `files`, already school scoped) are offered. A file appears once.
 */
export function buildEvidenceOptions(
  sessions: readonly { id: string; starts_at?: string | null; activity_snapshot?: { title?: string | null } | null }[],
  work: readonly { session_id: string; student_id: string; resources?: unknown }[],
  files: readonly { id: string; media_type?: string | null }[],
  studentId: string,
): EvidenceOption[] {
  const sessionById = new Map(sessions.map((s) => [s.id, s]))
  const mediaById = new Map(files.map((f) => [f.id, f.media_type ?? '']))
  const out: EvidenceOption[] = []
  const seen = new Set<string>()
  const ordered = [...work].sort((a, b) =>
    String(sessionById.get(b.session_id)?.starts_at ?? '').localeCompare(String(sessionById.get(a.session_id)?.starts_at ?? '')),
  )
  for (const w of ordered) {
    if (w.student_id !== studentId) continue
    const session = sessionById.get(w.session_id)
    if (!session || !Array.isArray(w.resources)) continue
    for (const r of w.resources as { title?: unknown; file_id?: unknown }[]) {
      const fileId = r && typeof r.file_id === 'string' ? r.file_id : ''
      if (!fileId || seen.has(fileId) || !mediaById.has(fileId)) continue
      seen.add(fileId)
      const title = (typeof r.title === 'string' && r.title.trim() ? r.title.trim() : 'Student work').slice(0, MAX_EVIDENCE_TITLE_LENGTH)
      const mediaType = mediaById.get(fileId) ?? ''
      out.push({
        fileId,
        title,
        kind: evidenceKind({ mediaType, name: title, fileId }),
        mediaType,
        sessionId: session.id,
        sessionTitle: session.activity_snapshot?.title?.trim() || 'Learning session',
        sessionDate: (session.starts_at ?? '').slice(0, 10),
      })
    }
  }
  return out
}

/** File ids in evidence that are not in the set of ids found for the school. */
export function unknownEvidenceFileIds(evidence: readonly EvidenceItem[], foundIds: Iterable<string>): string[] {
  const found = new Set(foundIds)
  return [...new Set(evidence.flatMap((e) => (e.file_id ? [e.file_id] : [])))].filter((id) => !found.has(id))
}
