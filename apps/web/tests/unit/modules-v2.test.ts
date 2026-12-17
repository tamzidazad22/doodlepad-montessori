import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from '../helpers/load-typescript.mjs'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const m: any = loadTypescript(fileURLToPath(new URL('../../src/lib/modules.ts', import.meta.url)))
const {
  DOMAINS, MODULE_DEFINITIONS, SUBMODULE_DEFINITIONS, LEGACY_MODULE_SUBMODULES, ALL_MODULE_KEYS,
  ARCHETYPE_PRESETS, DEFAULT_MODULE_VISIBILITY, resolveSubmoduleDependencies, normalizeModuleVisibility,
  preserveSchoolModel, detectArchetype,
} = m

const LEGACY_DB = {
  portfolios: true, curriculum: true, gradebook: true, daily_care: false, health_safety: true,
  attendance: true, scheduling: true, billing: true, vouchers_esa: true, feed: false,
  communication: true, forms: true, school_model: 'hybrid_microschool',
}
const subKeys: string[] = SUBMODULE_DEFINITIONS.map((s: { key: string }) => s.key)
const sub = (key: string) => SUBMODULE_DEFINITIONS.find((s: { key: string }) => s.key === key)

test('taxonomy counts and unique keys', () => {
  assert.equal(DOMAINS.length, 7)
  assert.equal(MODULE_DEFINITIONS.length, 25)
  assert.equal(SUBMODULE_DEFINITIONS.length, 53)
  for (const list of [DOMAINS, MODULE_DEFINITIONS, SUBMODULE_DEFINITIONS]) {
    const keys = list.map((x: { key: string }) => x.key)
    assert.equal(new Set(keys).size, keys.length)
  }
})

test('references are valid and every module/domain is populated', () => {
  const domains = new Set(DOMAINS.map((d: { key: string }) => d.key))
  const modules = new Map(MODULE_DEFINITIONS.map((x: { key: string; domain: string }) => [x.key, x]))
  for (const mod of MODULE_DEFINITIONS) assert.ok(domains.has(mod.domain), mod.key)
  for (const s of SUBMODULE_DEFINITIONS) {
    const parent = modules.get(s.module) as { domain: string } | undefined
    assert.ok(parent, `${s.key} module`)
    assert.equal(parent.domain, s.domain)
    assert.ok(s.name && s.description)
    for (const dep of s.dependencies) assert.ok(subKeys.includes(dep), `${s.key} -> ${dep}`)
  }
  for (const mod of MODULE_DEFINITIONS) assert.ok(SUBMODULE_DEFINITIONS.some((s: { module: string }) => s.module === mod.key), mod.key)
  for (const d of DOMAINS) assert.ok(MODULE_DEFINITIONS.some((x: { domain: string }) => x.domain === d.key), d.key)
})

test('dependency graph is acyclic', () => {
  const state = new Map<string, number>()
  const visit = (key: string) => {
    assert.notEqual(state.get(key), 1, `cycle at ${key}`)
    if (state.get(key) === 2) return
    state.set(key, 1)
    for (const dep of sub(key).dependencies) visit(dep)
    state.set(key, 2)
  }
  subKeys.forEach(visit)
})

test('documented dependency chains', () => {
  const expected: Record<string, string[]> = {
    'billing.online_payments': ['billing.tuition_invoicing'],
    'billing.tuition_plans': ['billing.tuition_invoicing'],
    'billing.receipts_ledger': ['billing.tuition_invoicing'],
    'vouchers.esa_tracking': ['billing.tuition_invoicing'],
    'vouchers.split_payments': ['vouchers.esa_tracking'],
    'payroll.wages_compensation': ['staff.timeclock_timesheets'],
    'payroll.external_export': ['payroll.wages_compensation'],
    'copilot.automated_actions': ['copilot.assistant'],
    'multi_program.cohort_scoping': ['multi_program.programs_catalog'],
    'multi_program.program_applications': ['multi_program.programs_catalog'],
  }
  for (const s of SUBMODULE_DEFINITIONS) assert.deepEqual(s.dependencies, expected[s.key] ?? [], s.key)
})

test('resolveSubmoduleDependencies', () => {
  assert.deepEqual(resolveSubmoduleDependencies([]), [])
  assert.deepEqual(resolveSubmoduleDependencies(['students.directory']), ['students.directory'])
  assert.deepEqual(resolveSubmoduleDependencies(['payroll.external_export']), [
    'staff.timeclock_timesheets', 'payroll.wages_compensation', 'payroll.external_export',
  ])
  assert.deepEqual(resolveSubmoduleDependencies(['vouchers.split_payments']), [
    'billing.tuition_invoicing', 'vouchers.esa_tracking', 'vouchers.split_payments',
  ])
  // dedupe + definition order regardless of input order
  assert.deepEqual(
    resolveSubmoduleDependencies(['billing.online_payments', 'billing.tuition_invoicing', 'billing.online_payments']),
    ['billing.tuition_invoicing', 'billing.online_payments'],
  )
  // unknown keys ignored
  assert.deepEqual(resolveSubmoduleDependencies(['nope', 'feed.classroom_moments']), ['feed.classroom_moments'])
})

test('legacy mapping covers every legacy key and only known, unique submodules', () => {
  assert.deepEqual(Object.keys(LEGACY_MODULE_SUBMODULES).sort(), [...ALL_MODULE_KEYS].sort())
  const all = Object.values(LEGACY_MODULE_SUBMODULES).flat() as string[]
  assert.equal(new Set(all).size, all.length)
  for (const k of all) assert.ok(subKeys.includes(k))
})

test('legacy DB record keeps legacy booleans and expands submodules', () => {
  const out = normalizeModuleVisibility(LEGACY_DB)
  for (const key of ALL_MODULE_KEYS) assert.equal(out[key], (LEGACY_DB as Record<string, unknown>)[key], key)
  assert.equal(out.school_model, 'hybrid_microschool')
  assert.equal(out['daily_care.infant_toddler_routines'], false)
  for (const k of LEGACY_MODULE_SUBMODULES.billing) assert.equal(out[k], true)
  // core submodules default on
  for (const k of ['students.directory', 'safety.evacuation_manifest', 'staff.directory_roles', 'payroll.external_export', 'newsletters.distribution', 'settings.branding_terminology', 'roles.access_control'])
    assert.equal(out[k], true, k)
  assert.equal(subKeys.filter((k) => typeof out[k] === 'boolean').length, subKeys.length)
})

test('multi-program capabilities are opt-in for legacy schools and every preset', () => {
  const programKeys = subKeys.filter((key) => key.startsWith('multi_program.'))
  assert.equal(programKeys.length, 7)
  const legacy = normalizeModuleVisibility(LEGACY_DB)
  for (const key of programKeys) {
    assert.equal(legacy[key], false, key)
    for (const preset of Object.values(ARCHETYPE_PRESETS) as Array<Record<string, unknown>>) {
      assert.equal(preset[key], false, key)
    }
    assert.equal(normalizeModuleVisibility({ ...LEGACY_DB, [key]: true })[key], true, key)
    assert.equal(normalizeModuleVisibility({ ...LEGACY_DB, [key]: false })[key], false, key)
  }
  const scoped = normalizeModuleVisibility({ ...LEGACY_DB, 'multi_program.cohort_scoping': true })
  assert.equal(scoped['multi_program.programs_catalog'], true)
})

test('every legacy boolean combination round-trips (when consistent)', () => {
  for (const key of ALL_MODULE_KEYS) {
    const off = normalizeModuleVisibility({ ...LEGACY_DB, [key]: false })
    assert.equal(off[key], false)
    for (const k of LEGACY_MODULE_SUBMODULES[key]) assert.equal(off[k], false)
  }
})

test('legacy-style edits on a record with submodule keys: the legacy boolean wins', () => {
  const saved = normalizeModuleVisibility(LEGACY_DB)
  const off = normalizeModuleVisibility({ ...saved, billing: false })
  assert.equal(off.billing, false)
  for (const k of LEGACY_MODULE_SUBMODULES.billing) assert.equal(off[k], false)
  const back = normalizeModuleVisibility({ ...off, billing: true })
  for (const k of LEGACY_MODULE_SUBMODULES.billing) assert.equal(back[k], true)
  const conflict = normalizeModuleVisibility({ ...saved, billing: false, 'billing.online_payments': true })
  assert.equal(conflict.billing, false)
  assert.equal(conflict['billing.online_payments'], false)
})

test('legacy toggles stay independent: vouchers without billing is kept verbatim', () => {
  const out = normalizeModuleVisibility({ ...LEGACY_DB, billing: false })
  assert.equal(out.billing, false)
  assert.equal(out.vouchers_esa, true)
  assert.equal(out['billing.tuition_invoicing'], false)
  assert.equal(out['vouchers.esa_tracking'], true)
  assert.deepEqual(normalizeModuleVisibility(out), out)
})

test('explicit submodule keys pull dependencies and write back legacy parents', () => {
  const out = normalizeModuleVisibility({ ...LEGACY_DB, 'billing.tuition_invoicing': false, 'billing.tuition_plans': false, 'billing.receipts_ledger': false, vouchers_esa: false, 'billing.online_payments': true })
  assert.equal(out['billing.online_payments'], true)
  assert.equal(out['billing.tuition_invoicing'], true)
  assert.equal(out.billing, true)
  assert.equal(out['billing.tuition_plans'], false)
  assert.equal(out.vouchers_esa, false)

  const split = normalizeModuleVisibility({ 'vouchers.split_payments': true, 'vouchers.esa_tracking': false, vouchers_esa: undefined })
  assert.equal(split['vouchers.esa_tracking'], true)
  assert.equal(split['billing.tuition_invoicing'], true)
  assert.equal(split.vouchers_esa, true)

  const noForms = normalizeModuleVisibility({
    ...LEGACY_DB,
    forms: false, 'forms.builder_templates': false, 'forms.sharing_distribution': false, 'forms.responses_reminders': false,
  })
  assert.equal(noForms.forms, false)
  const noFormsNoLegacy = normalizeModuleVisibility({ 'forms.builder_templates': false, 'forms.sharing_distribution': false, 'forms.responses_reminders': false })
  assert.equal(noFormsNoLegacy.forms, false)
  const someForms = normalizeModuleVisibility({ 'forms.sharing_distribution': true, 'forms.builder_templates': false, 'forms.responses_reminders': false })
  assert.equal(someForms.forms, true)
  assert.equal(someForms['forms.builder_templates'], false)
})

test('missing legacy booleans fall back to defaults; junk is ignored', () => {
  const out = normalizeModuleVisibility({ billing: 'yes', 'feed.classroom_moments': 'no', school_model: 'bogus', onboarding_completed_at: 'not a date' })
  for (const key of ALL_MODULE_KEYS) assert.equal(out[key], DEFAULT_MODULE_VISIBILITY[key])
  assert.equal(out.school_model, undefined)
  assert.equal(out.onboarding_completed_at, undefined)
  const ok = normalizeModuleVisibility({ onboarding_completed_at: '2026-01-02T03:04:05Z' })
  assert.equal(ok.onboarding_completed_at, '2026-01-02T03:04:05Z')
})

test('invalid inputs return defaults', () => {
  for (const bad of [null, undefined, 'x', 5, [], [1]]) assert.deepEqual(normalizeModuleVisibility(bad), DEFAULT_MODULE_VISIBILITY)
})

test('normalization is idempotent', () => {
  const inputs = [
    LEGACY_DB, {}, { ...LEGACY_DB, billing: false }, { 'payroll.external_export': true, 'staff.timeclock_timesheets': false },
    { 'vouchers.split_payments': true, billing: false, 'billing.tuition_invoicing': false }, { forms: false },
    ARCHETYPE_PRESETS.childcare,
  ]
  for (const input of inputs) {
    const once = normalizeModuleVisibility(input)
    assert.deepEqual(normalizeModuleVisibility(once), once)
  }
})

test('presets include all submodule keys and keep legacy booleans unchanged', () => {
  const expectedLegacy: Record<string, Record<string, boolean>> = {
    microschool: {
      portfolios: true, curriculum: true, gradebook: false, daily_care: false, health_safety: true, attendance: true,
      scheduling: true, billing: true, vouchers_esa: true, feed: false, communication: true, forms: true,
    },
    hybrid_microschool: {
      portfolios: true, curriculum: true, gradebook: true, daily_care: false, health_safety: true, attendance: true,
      scheduling: true, billing: true, vouchers_esa: true, feed: false, communication: true, forms: true,
    },
    childcare: {
      portfolios: false, curriculum: false, gradebook: false, daily_care: true, health_safety: true, attendance: true,
      scheduling: true, billing: true, vouchers_esa: false, feed: true, communication: true, forms: true,
    },
    elementary: {
      portfolios: true, curriculum: true, gradebook: true, daily_care: false, health_safety: true, attendance: true,
      scheduling: true, billing: true, vouchers_esa: true, feed: false, communication: true, forms: true,
    },
  }
  const expectedEnabledCounts: Record<string, number> = {
    microschool: 38,
    hybrid_microschool: 40,
    childcare: 31,
    elementary: 41,
  }
  for (const [arch, preset] of Object.entries(ARCHETYPE_PRESETS) as Array<[string, Record<string, unknown>]>) {
    for (const [k, v] of Object.entries(expectedLegacy[arch])) {
      assert.equal(preset[k], v, `${arch}.${k}`)
    }
    assert.equal(preset.school_model, arch)
    let enabledCount = 0
    for (const s of SUBMODULE_DEFINITIONS) {
      assert.equal(typeof preset[s.key], 'boolean')
      assert.equal(preset[s.key], s.defaultPresets.includes(arch), `${arch}.${s.key}`)
      if (preset[s.key]) enabledCount++
    }
    assert.equal(enabledCount, expectedEnabledCounts[arch], `${arch} enabled count`)
    assert.deepEqual(normalizeModuleVisibility(preset), preset)
  }
})

test('preserveSchoolModel keeps submodule keys', () => {
  const out = preserveSchoolModel({ ...LEGACY_DB, school_model: undefined, 'billing.online_payments': false }, LEGACY_DB)
  assert.equal(out['billing.online_payments'], false)
  assert.equal(out['billing.tuition_invoicing'], true)
  assert.equal(out.school_model, 'hybrid_microschool')
})

test('detectArchetype still compares legacy keys', () => {
  const { school_model: _ignored, ...noModel } = LEGACY_DB
  void _ignored
  assert.equal(detectArchetype(LEGACY_DB), 'hybrid_microschool')
  assert.equal(detectArchetype(noModel), 'hybrid_microschool')
  assert.equal(detectArchetype({ ...noModel, forms: false }), 'custom')
  assert.equal(detectArchetype(normalizeModuleVisibility(noModel)), 'hybrid_microschool')
})

test('copilot submodules default on and cascade from the assistant dependency', () => {
  assert.deepEqual(sub('copilot.automated_actions').dependencies, ['copilot.assistant'])
  assert.deepEqual(resolveSubmoduleDependencies(['copilot.automated_actions']).sort(), ['copilot.assistant', 'copilot.automated_actions'])
  for (const preset of Object.values(ARCHETYPE_PRESETS) as Record<string, unknown>[]) {
    assert.equal(preset['copilot.assistant'], true)
    assert.equal(preset['copilot.automated_actions'], true)
  }
  const legacy = normalizeModuleVisibility(LEGACY_DB)
  assert.equal(legacy['copilot.assistant'], true)
  assert.equal(legacy['copilot.automated_actions'], true)
  const cascaded = normalizeModuleVisibility({ 'copilot.assistant': false, 'copilot.automated_actions': true })
  assert.equal(cascaded['copilot.assistant'], true)
  assert.equal(cascaded['copilot.automated_actions'], true)
  const off = normalizeModuleVisibility({ 'copilot.assistant': false })
  assert.equal(off['copilot.assistant'], false)
})
