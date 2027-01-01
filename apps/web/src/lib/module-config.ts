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
import {
  CARE_ROUTINE_ENVIRONMENTS,
  hasCareRoutineEnvironment,
  normalizeEnvironments,
  type MontessoriEnvironment,
} from '@/lib/montessori-environments'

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

/** The school's stored capability flags, normalized for the configuration screen. */
export function schoolConfigVisibility(school: {
  module_visibility?: Partial<ModuleVisibility> | null
}): ModuleVisibility {
  return normalizeModuleVisibility(school.module_visibility)
}

/** Body sent to PATCH /api/admin/schools by the school configuration screen. */
export function buildSchoolConfigPayload(input: {
  schoolId: string
  name: string
  /** Legacy field; the Montessori admin screen no longer edits it. */
  philosophy?: string
  visibility: ModuleVisibility
  time_zone?: string
  environments?: MontessoriEnvironment[]
}) {
  const payload: {
    schoolId: string
    name: string
    philosophy?: string
    module_visibility: ModuleVisibility
    time_zone?: string
    environments?: MontessoriEnvironment[]
  } = {
    schoolId: input.schoolId,
    name: input.name.trim(),
    module_visibility: input.visibility,
  }
  if (typeof input.philosophy === 'string') {
    payload.philosophy = input.philosophy.trim()
  }
  if (input.time_zone && input.time_zone.trim()) {
    payload.time_zone = input.time_zone.trim()
  }
  if (input.environments !== undefined) {
    payload.environments = normalizeEnvironments(input.environments)
  }
  return payload
}

/**
 * Change the environments a school offers. Infant and toddler care routines follow the change:
 * adding the first Nido/Toddler environment switches them on, removing the last one switches them
 * off. Every other module toggle is left as the admin set it.
 */
export function setEnvironments(current: ModuleVisibility, environments: MontessoriEnvironment[]): ConfigChange {
  const before = normalizeEnvironments(current.environments ?? [])
  const after = normalizeEnvironments(environments)
  const hadCare = hasCareRoutineEnvironment(before)
  const hasCare = hasCareRoutineEnvironment(after)
  let change: ConfigChange = { visibility: { ...current }, notes: [] }
  const careKey: SubmoduleKey = 'daily_care.infant_toddler_routines'
  const careLabels = CARE_ROUTINE_ENVIRONMENTS.map((e) => (e === 'nido' ? 'Nido' : 'Toddler')).join(' or ')
  if (hasCare && !hadCare && current[careKey] !== true) {
    change = toggleSubmodule(current, careKey, true)
    change.notes = [...change.notes, `Also turned on ${subName(careKey)} for the ${careLabels} environment.`]
  } else if (!hasCare && hadCare && current[careKey] === true) {
    change = toggleSubmodule(current, careKey, false)
    change.notes = [...change.notes, `Also turned off ${subName(careKey)}, since no ${careLabels} environment is offered.`]
  }
  const visibility = { ...change.visibility }
  if (after.length > 0) visibility.environments = after
  else delete visibility.environments
  return { visibility, notes: change.notes }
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
    na.school_model === nb.school_model &&
    (na.environments ?? []).join(',') === (nb.environments ?? []).join(',')
  )
}
