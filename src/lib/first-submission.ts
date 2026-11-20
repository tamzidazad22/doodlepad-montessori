// Keeps the original submission time of learning work when a row is overwritten.
// Pure logic: no database, no server-only imports.
//
// submit_learning_work always sets submitted_at = now() and bumps version. The original time is
// therefore preserved in revision_history[0] (an existing jsonb column, so no migration), which is
// where assignment-tracking already looks for the first submission.

export type FirstSubmissionEntry = {
  version: number
  response: string
  resources: unknown[]
  submitted_at: string
  teacher_note?: string
}

export type ExistingWorkSnapshot = {
  version?: number | null
  response?: string | null
  resources?: unknown
  submitted_at?: string | null
} | null | undefined

const readable = (v: unknown): boolean => typeof v === 'string' && v !== '' && Number.isFinite(Date.parse(v))

/**
 * Before overwriting an existing work row outside a revision request, make sure the history holds
 * the original submission. If any history entry already has a readable time the first submission is
 * already recorded and the history is returned unchanged. A row with no readable submitted_at
 * (legacy or missing) cannot be seeded and is also returned unchanged.
 */
export function preserveFirstSubmission<E extends { submitted_at?: string | null }>(
  existing: ExistingWorkSnapshot,
  history: E[] | null | undefined,
): Array<E | FirstSubmissionEntry> {
  const current: E[] = Array.isArray(history) ? history : []
  if (!existing || !readable(existing.submitted_at)) return current
  if (current.some((h) => readable(h?.submitted_at))) return current
  const seed: FirstSubmissionEntry = {
    version: existing.version ?? 1,
    response: existing.response ?? '',
    resources: Array.isArray(existing.resources) ? existing.resources : [],
    submitted_at: existing.submitted_at as string,
  }
  return [seed, ...current]
}
