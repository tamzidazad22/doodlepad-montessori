import type { MasteryLevel } from './gradebook'

// View-model helpers for the mastery report card. Pure, so they can be tested without React.

/** Report card wording for each level (parent-facing; the grid keeps its own shorter labels). */
export const REPORT_LEVEL_LABELS: Record<MasteryLevel, string> = {
  0: 'Unintroduced',
  1: 'Introduced',
  2: 'Practicing',
  3: 'Mastered',
  4: 'Extending / Mentor',
}

export type ReportDistribution = Record<MasteryLevel, number>

/** Counts skills per level. Skills with no attempt yet count as level 0 (unintroduced). */
export function levelDistribution(levels: ReadonlyArray<MasteryLevel | null>): ReportDistribution {
  const out: ReportDistribution = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 }
  for (const level of levels) out[level ?? 0] += 1
  return out
}

/** Overall mastery: the share of skills at level 3 or 4, as a whole percentage. */
export function overallMasteryPercent(levels: ReadonlyArray<MasteryLevel | null>): number {
  if (levels.length === 0) return 0
  const mastered = levels.filter((l) => l === 3 || l === 4).length
  return Math.round((mastered / levels.length) * 100)
}

/** "Attempt 1 on 12 Oct 2026: Level 1 -> Attempt 2 on 10 Nov 2026: Level 3". */
export function attemptHistoryText(
  attempts: ReadonlyArray<{ attempt: number; level: MasteryLevel; assessed_on: string }>,
  formatDate: (iso: string) => string,
): string {
  return attempts.map((a) => `Attempt ${a.attempt} on ${formatDate(a.assessed_on)}: Level ${a.level}`).join(' -> ')
}

/** Reads the requested tab from ?tab= or ?view=; anything unknown falls back to the default. */
export function resolveGradebookTab(
  params: { tab?: string | null; view?: string | null },
  fallback: 'grid' | 'revisit' | 'reports' = 'grid',
): 'grid' | 'revisit' | 'reports' {
  for (const raw of [params.tab, params.view]) {
    if (raw === 'grid' || raw === 'revisit' || raw === 'reports') return raw
  }
  return fallback
}
