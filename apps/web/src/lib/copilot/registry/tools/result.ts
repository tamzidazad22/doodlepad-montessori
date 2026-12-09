/**
 * Shared result shape for registry write tools' `run`. Routes map this to an
 * HTTP response: `ok: true` -> 200 with the object as body, `ok: false` ->
 * `{ error }` with `status`. Extra entity fields (invoice, student, session)
 * ride along on the success variant.
 */
export interface ToolRunResult {
  ok: boolean
  message?: string
  href?: string
  label?: string
  error?: string
  status?: number
  [entity: string]: unknown
}

export function toolFailure(status: number, error: string): ToolRunResult {
  return { ok: false, status, error }
}
