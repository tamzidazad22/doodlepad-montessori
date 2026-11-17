/** Learning objectives shown on a collapsed activity row: first few, trimmed, with a count of the rest. */
export function summarizeObjectives(goals: readonly string[] | null | undefined, limit = 3) {
  const clean = (goals ?? []).map((g) => g.replace(/\s+/g, ' ').trim()).filter(Boolean)
  return { shown: clean.slice(0, limit), more: Math.max(0, clean.length - limit) }
}
