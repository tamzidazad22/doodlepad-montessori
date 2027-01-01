// Montessori environments a school offers (ages 0-6 only). Stored on the school as
// `module_visibility.environments`, an array of the keys below in canonical order.
// This file has no imports so modules.ts can depend on it without a cycle.

export type MontessoriEnvironment = 'nido' | 'toddler' | 'primary'

export interface MontessoriEnvironmentDefinition {
  key: MontessoriEnvironment
  label: string
  ageRange: string
  description: string
}

export const MONTESSORI_ENVIRONMENTS: readonly MontessoriEnvironmentDefinition[] = [
  { key: 'nido', label: 'Nido', ageRange: '0-18 mo', description: 'Infant environment, birth to 18 months.' },
  { key: 'toddler', label: 'Toddler', ageRange: '18 mo-3 yrs', description: 'Toddler environment, 18 months to 3 years.' },
  { key: 'primary', label: 'Primary', ageRange: '3-6 yrs', description: 'Primary (Children\u2019s House), ages 3 to 6.' },
]

export const MONTESSORI_ENVIRONMENT_KEYS: readonly MontessoriEnvironment[] = MONTESSORI_ENVIRONMENTS.map((e) => e.key)

/** Environments with infant/toddler care routines (feeding, diapering, sleep). */
export const CARE_ROUTINE_ENVIRONMENTS: readonly MontessoriEnvironment[] = ['nido', 'toddler']

const ALIASES: Record<string, MontessoriEnvironment> = {
  nido: 'nido',
  infant: 'nido',
  infants: 'nido',
  toddler: 'toddler',
  toddlers: 'toddler',
  young_children: 'toddler',
  primary: 'primary',
  childrens_house: 'primary',
  casa: 'primary',
  casa_dei_bambini: 'primary',
}

function aliasKey(value: string): string {
  return value.trim().toLowerCase().replace(/['\u2019]/g, '').replace(/[\s-]+/g, '_')
}

export function isMontessoriEnvironment(value: unknown): value is MontessoriEnvironment {
  return typeof value === 'string' && (MONTESSORI_ENVIRONMENT_KEYS as readonly string[]).includes(value)
}

/**
 * Tolerant read of a stored value: accepts arrays of known keys or common aliases (any case),
 * drops anything unknown, dedupes and returns canonical order. Missing or legacy values give [].
 */
export function normalizeEnvironments(value: unknown): MontessoriEnvironment[] {
  if (!Array.isArray(value)) return []
  const found = new Set<MontessoriEnvironment>()
  for (const item of value) {
    if (typeof item !== 'string') continue
    const key = ALIASES[aliasKey(item)]
    if (key) found.add(key)
  }
  return MONTESSORI_ENVIRONMENT_KEYS.filter((key) => found.has(key))
}

export type EnvironmentsInputResult =
  | { ok: true; environments: MontessoriEnvironment[] }
  | { ok: false; error: string }

/** Strict validation of admin input: an array of at least one known environment key. */
export function parseEnvironmentsInput(value: unknown): EnvironmentsInputResult {
  if (!Array.isArray(value) || value.length === 0) {
    return { ok: false, error: 'Choose at least one environment: Nido, Toddler or Primary.' }
  }
  const unknown = value.filter((item) => !isMontessoriEnvironment(item))
  if (unknown.length > 0) {
    const shown = unknown.map((item) => (typeof item === 'string' ? `"${item}"` : String(item))).join(', ')
    return { ok: false, error: `Unknown environment ${shown}. Choose from Nido, Toddler and Primary.` }
  }
  return { ok: true, environments: normalizeEnvironments(value) }
}

/** Environments stored on a school's module_visibility record. */
export function schoolEnvironments(moduleVisibility: unknown): MontessoriEnvironment[] {
  if (!moduleVisibility || typeof moduleVisibility !== 'object' || Array.isArray(moduleVisibility)) return []
  return normalizeEnvironments((moduleVisibility as { environments?: unknown }).environments)
}

export function hasCareRoutineEnvironment(environments: readonly MontessoriEnvironment[]): boolean {
  return environments.some((env) => CARE_ROUTINE_ENVIRONMENTS.includes(env))
}

export function environmentLabel(key: MontessoriEnvironment): string {
  const def = MONTESSORI_ENVIRONMENTS.find((e) => e.key === key)
  return def ? `${def.label} (${def.ageRange})` : key
}
