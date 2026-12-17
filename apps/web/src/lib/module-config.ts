import {
  ALL_MODULE_KEYS,
  ARCHETYPE_PRESETS,
  MODULE_DEFINITIONS,
  LEGACY_MODULE_SUBMODULES,
  SUBMODULE_DEFINITIONS,
  normalizeModuleVisibility,
  type DomainKey,
  type ModuleDefinitionKey,
  type ModuleKey,
  type ModuleVisibility,
  type PresetArchetype,
  type SubmoduleKey,
} from '@/lib/modules'

// Pure helpers behind the platform-admin School Configuration screen. Every function takes a
// visibility record and returns a new, consistent one (legacy booleans re-derived from submodules)
// plus human-readable notes about anything switched on or off as a side effect.

export interface ConfigChange {
  visibility: ModuleVisibility
  notes: string[]
}

const DEF_BY_KEY = new Map(SUBMODULE_DEFINITIONS.map((s) => [s.key, s]))

const subName = (key: SubmoduleKey) => DEF_BY_KEY.get(key)?.name ?? key

export function submodulesOfModule(moduleKey: ModuleDefinitionKey): SubmoduleKey[] {
  return SUBMODULE_DEFINITIONS.filter((s) => s.module === moduleKey).map((s) => s.key)
}

/** A module is on when any of its submodules is on. */
export function isModuleOn(visibility: ModuleVisibility, moduleKey: ModuleDefinitionKey): boolean {
  return submodulesOfModule(moduleKey).some((k) => visibility[k] === true)
}

/** Submodules that directly or transitively require `key`. */
export function dependentsOf(key: SubmoduleKey): SubmoduleKey[] {
  const found = new Set<SubmoduleKey>()
  const stack: SubmoduleKey[] = [key]
  while (stack.length) {
    const current = stack.pop()!
    for (const def of SUBMODULE_DEFINITIONS) {
      if (def.dependencies.includes(current) && !found.has(def.key)) {
        found.add(def.key)
        stack.push(def.key)
      }
    }
  }
  return SUBMODULE_DEFINITIONS.filter((d) => found.has(d.key)).map((d) => d.key)
}

/** Re-derive the legacy module booleans from submodule state so both layers stay consistent. */
export function syncLegacyModules(visibility: ModuleVisibility): ModuleVisibility {
  const next = { ...visibility }
  for (const key of ALL_MODULE_KEYS as ModuleKey[]) {
    next[key] = LEGACY_MODULE_SUBMODULES[key].some((s) => next[s] === true)
  }
  return next
}

function plural(items: string[]): string {
  return items.length <= 2 ? items.join(' and ') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** Apply a batch of on/off changes with dependency cascading. Turning on pulls in prerequisites; turning off drops dependents. */
function applyChanges(current: ModuleVisibility, turnOn: SubmoduleKey[], turnOff: SubmoduleKey[]): ConfigChange {
  const next = normalizeModuleVisibility(current)
  const explicit = new Set<SubmoduleKey>([...turnOn, ...turnOff])
  const enabledAlongside: SubmoduleKey[] = []
  const disabledAlongside: SubmoduleKey[] = []

  for (const key of turnOff) next[key] = false
  for (const key of turnOff) {
    for (const dep of dependentsOf(key)) {
      if (next[dep] && !explicit.has(dep)) {
        next[dep] = false
        if (!disabledAlongside.includes(dep)) disabledAlongside.push(dep)
      }
    }
  }
  for (const key of turnOn) {
    next[key] = true
    const stack = [...(DEF_BY_KEY.get(key)?.dependencies ?? [])]
    while (stack.length) {
      const dep = stack.pop()!
      if (!next[dep]) {
        next[dep] = true
        if (!explicit.has(dep) && !enabledAlongside.includes(dep)) enabledAlongside.push(dep)
      }
      stack.push(...(DEF_BY_KEY.get(dep)?.dependencies ?? []))
    }
  }

  const notes: string[] = []
  if (enabledAlongside.length) {
    notes.push(`Also turned on ${plural(enabledAlongside.map(subName))}, which ${enabledAlongside.length === 1 ? 'is' : 'are'} required.`)
  }
  if (disabledAlongside.length) {
    notes.push(`Also turned off ${plural(disabledAlongside.map(subName))}, which depend${disabledAlongside.length === 1 ? 's' : ''} on it.`)
  }
  return { visibility: syncLegacyModules(next), notes }
}

export function toggleSubmodule(current: ModuleVisibility, key: SubmoduleKey, on: boolean): ConfigChange {
  return on ? applyChanges(current, [key], []) : applyChanges(current, [], [key])
}

/** Master toggle: off disables every submodule; on enables them all (plus any prerequisites elsewhere). */
export function toggleModule(current: ModuleVisibility, moduleKey: ModuleDefinitionKey, on: boolean): ConfigChange {
  const keys = submodulesOfModule(moduleKey)
  return on ? applyChanges(current, keys, []) : applyChanges(current, [], keys)
}

/** Submodule keys belonging to every module of a domain. */
export function submodulesOfDomain(domain: DomainKey): SubmoduleKey[] {
  return MODULE_DEFINITIONS.filter((m) => m.domain === domain).flatMap((m) => submodulesOfModule(m.key))
}

export function domainCounts(visibility: ModuleVisibility, domain: DomainKey): { on: number; total: number } {
  const keys = submodulesOfDomain(domain)
  return { on: keys.filter((k) => visibility[k] === true).length, total: keys.length }
}

/** Bulk toggle: enables or disables every module and submodule in a domain (dependencies cascade). */
export function toggleDomain(current: ModuleVisibility, domain: DomainKey, on: boolean): ConfigChange {
  const keys = submodulesOfDomain(domain)
  return on ? applyChanges(current, keys, []) : applyChanges(current, [], keys)
}

/** Keep a legacy opt-in visible and editable on the first configuration save. */
export function schoolConfigVisibility(school: {
  module_visibility?: Partial<ModuleVisibility> | null
  multi_program?: boolean | null
}): ModuleVisibility {
  const raw = school.module_visibility
  const visibility = normalizeModuleVisibility(raw)
  if (
    school.multi_program &&
    raw?.['multi_program.programs_catalog'] === undefined &&
    raw?.['multi_program.cohort_scoping'] === undefined
  ) {
    visibility['multi_program.programs_catalog'] = true
  }
  return visibility
}

/** Body sent to PATCH /api/admin/schools by the school configuration screen. */
export function buildSchoolConfigPayload(input: {
  schoolId: string
  name: string
  philosophy: string
  visibility: ModuleVisibility
  time_zone?: string
}) {
  const hasMultiProgram = Boolean(
    input.visibility['multi_program.programs_catalog'] ||
    input.visibility['multi_program.cohort_scoping']
  )
  const payload: {
    schoolId: string
    name: string
    philosophy: string
    module_visibility: ModuleVisibility
    multi_program: boolean
    time_zone?: string
  } = {
    schoolId: input.schoolId,
    name: input.name.trim(),
    philosophy: input.philosophy.trim(),
    module_visibility: input.visibility,
    multi_program: hasMultiProgram,
  }
  if (input.time_zone && input.time_zone.trim()) {
    payload.time_zone = input.time_zone.trim()
  }
  return payload
}

export function applyPreset(archetype: PresetArchetype): ConfigChange {
  return { visibility: { ...ARCHETYPE_PRESETS[archetype] }, notes: [] }
}

/** Whether two records describe the same capability state (ignores key order and unrelated metadata). */
export function sameCapabilities(a: ModuleVisibility, b: ModuleVisibility): boolean {
  const na = normalizeModuleVisibility(a)
  const nb = normalizeModuleVisibility(b)
  return (
    ALL_MODULE_KEYS.every((k) => na[k] === nb[k]) &&
    SUBMODULE_DEFINITIONS.every((s) => na[s.key] === nb[s.key]) &&
    na.school_model === nb.school_model
  )
}
