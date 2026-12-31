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
  assert.equal(DOMAINS.length, 6)
  assert.equal(MODULE_DEFINITIONS.length, 19)
  assert.equal(SUBMODULE_DEFINITIONS.length, 36)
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
    'vouchers.childcare_subsidies': ['billing.tuition_invoicing'],
    'vouchers.split_payments': ['vouchers.childcare_subsidies'],
    'payroll.wages_compensation': ['staff.timeclock_timesheets'],
    'payroll.external_export': ['payroll.wages_compensation'],
    'copilot.automated_actions': ['copilot.assistant'],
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
    'billing.tuition_invoicing', 'vouchers.childcare_subsidies', 'vouchers.split_payments',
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

test('removed features have no capability keys left', () => {
  for (const prefix of ['multi_program.', 'gradebook.', 'portfolios.', 'scheduling.']) {
    assert.deepEqual(subKeys.filter((key) => key.startsWith(prefix)), [], prefix)
  }
  for (const key of ['curriculum.activity_library', 'curriculum.weekly_themes', 'curriculum.whiteboard_studio', 'curriculum.assignments', 'vouchers.esa_tracking']) {
    assert.ok(!subKeys.includes(key), key)
  }
  assert.ok(!DOMAINS.some((d: { key: string }) => d.key === 'multi_program'))
  assert.ok(!MODULE_DEFINITIONS.some((d: { key: string }) => d.key.startsWith('program_')))
  assert.deepEqual([...ALL_MODULE_KEYS].filter((k: string) => k === 'gradebook' || k === 'portfolios'), [])
  // Kept Montessori and parent-education capabilities still live under the curriculum legacy key.
  assert.deepEqual(LEGACY_MODULE_SUBMODULES.curriculum, ['curriculum.parent_education', 'curriculum.montessori'])
  assert.deepEqual(LEGACY_MODULE_SUBMODULES.scheduling, ['classes.rosters_cohorts'])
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
  assert.equal(out['vouchers.childcare_subsidies'], true)
  assert.deepEqual(normalizeModuleVisibility(out), out)
})

test('explicit submodule keys pull dependencies and write back legacy parents', () => {
  const out = normalizeModuleVisibility({ ...LEGACY_DB, 'billing.tuition_invoicing': false, 'billing.tuition_plans': false, 'billing.receipts_ledger': false, vouchers_esa: false, 'billing.online_payments': true })
  assert.equal(out['billing.online_payments'], true)
  assert.equal(out['billing.tuition_invoicing'], true)
  assert.equal(out.billing, true)
  assert.equal(out['billing.tuition_plans'], false)
  assert.equal(out.vouchers_esa, false)

  const split = normalizeModuleVisibility({ 'vouchers.split_payments': true, 'vouchers.childcare_subsidies': false, vouchers_esa: undefined })
  assert.equal(split['vouchers.childcare_subsidies'], true)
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
  const base = {
    curriculum: true, daily_care: false, health_safety: true, attendance: true,
    scheduling: true, billing: true, vouchers_esa: true, feed: false, communication: true, forms: true,
  }
  const expectedLegacy: Record<string, Record<string, boolean>> = {
    microschool: base,
    hybrid_microschool: base,
    childcare: { ...base, curriculum: false, daily_care: true, vouchers_esa: false, feed: true },
    // Parent education is not part of the elementary preset, so its curriculum key is off now.
    elementary: { ...base, curriculum: false },
  }
  const expectedEnabledCounts: Record<string, number> = {
    microschool: 30,
    hybrid_microschool: 30,
    childcare: 30,
    elementary: 31,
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

// ---------------------------------------------------------------------------
// Backward compatibility with module_visibility JSON stored before Phase 0
// ---------------------------------------------------------------------------

// A school record as the settings screen saved it before the microschool and campus features were
// removed: legacy booleans for every old module, every old submodule, aliases and metadata.
const PRE_PHASE0_RECORD = {
  portfolios: true, curriculum: true, gradebook: false, daily_care: true, health_safety: true, attendance: true,
  scheduling: true, billing: true, vouchers_esa: true, feed: true, communication: true, forms: true,
  'students.directory': true, 'students.family_linking': true,
  'enrolment.inquiry_waitlist': true, 'enrolment.offers_contracts': true,
  'forms.builder_templates': true, 'forms.sharing_distribution': true, 'forms.responses_reminders': true,
  'classes.rosters_cohorts': true, 'scheduling.daily_sessions': true, 'scheduling.recurring_series': true,
  'curriculum.activity_library': true, 'curriculum.weekly_themes': true, 'curriculum.whiteboard_studio': false,
  'curriculum.assignments': true, 'curriculum.parent_education': false, 'curriculum.montessori': true,
  'portfolios.living_portfolios': true, 'portfolios.narrative_reports': true,
  'gradebook.academic_grading': false, 'gradebook.report_cards': false,
  'attendance.student_roster': true, 'attendance.kiosk_mode': true, 'daily_care.infant_toddler_routines': true,
  'health_safety.medical_allergies': true, 'health_safety.emergency_pickups': true,
  'safety.evacuation_manifest': true, 'safety.drill_records': true,
  'billing.tuition_invoicing': true, 'billing.online_payments': true, 'billing.tuition_plans': true, 'billing.receipts_ledger': true,
  'vouchers.esa_tracking': true, 'vouchers.split_payments': true,
  'staff.directory_roles': true, 'staff.timeclock_timesheets': true,
  'payroll.wages_compensation': true, 'payroll.external_export': false,
  'communication.direct_messaging': true, 'communication.broadcast_alerts': true,
  'newsletters.block_editor': true, 'newsletters.distribution': true,
  'feed.classroom_moments': true, 'settings.branding_terminology': true, 'roles.access_control': true,
  'copilot.assistant': true, 'copilot.automated_actions': true,
  'multi_program.programs_catalog': true, 'multi_program.cohort_scoping': true, 'multi_program.program_applications': false,
  'multi_program.dropin_guest_checkout': false, 'multi_program.caregiver_attendance': false,
  'multi_program.camp_deposits': true, 'multi_program.work_trade_credits': false,
  'scheduling.timetables_routines': true, 'scheduling.recurring_rooms': true, 'portfolios.milestones_evidence': true,
  'attendance.daily_roster': true,
  newsletter_settings: { weekly_theme: { enabled: true } },
  school_model: 'childcare',
  onboarding_completed_at: '2026-09-01T12:00:00Z',
}
const REMOVED_KEYS = [
  'portfolios', 'gradebook', 'newsletter_settings', 'vouchers.esa_tracking',
  'scheduling.daily_sessions', 'scheduling.recurring_series', 'scheduling.timetables_routines', 'scheduling.recurring_rooms',
  'curriculum.activity_library', 'curriculum.weekly_themes', 'curriculum.whiteboard_studio', 'curriculum.assignments',
  'portfolios.living_portfolios', 'portfolios.narrative_reports', 'portfolios.milestones_evidence',
  'gradebook.academic_grading', 'gradebook.report_cards',
  'multi_program.programs_catalog', 'multi_program.cohort_scoping', 'multi_program.program_applications',
  'multi_program.dropin_guest_checkout', 'multi_program.caregiver_attendance', 'multi_program.camp_deposits', 'multi_program.work_trade_credits',
]
const LEGACY_SIGNATURES: Record<string, Record<string, boolean>> = {
  microschool: { portfolios: true, curriculum: true, gradebook: false, daily_care: false, health_safety: true, attendance: true, scheduling: true, billing: true, vouchers_esa: true, feed: false, communication: true, forms: true },
  hybrid_microschool: { portfolios: true, curriculum: true, gradebook: true, daily_care: false, health_safety: true, attendance: true, scheduling: true, billing: true, vouchers_esa: true, feed: false, communication: true, forms: true },
  childcare: { portfolios: false, curriculum: false, gradebook: false, daily_care: true, health_safety: true, attendance: true, scheduling: true, billing: true, vouchers_esa: false, feed: true, communication: true, forms: true },
  elementary: { portfolios: true, curriculum: true, gradebook: true, daily_care: false, health_safety: true, attendance: true, scheduling: true, billing: true, vouchers_esa: true, feed: false, communication: true, forms: true },
}

test('legacy JSON: a pre-Phase 0 record normalizes without throwing and drops every removed key', () => {
  const out = normalizeModuleVisibility(PRE_PHASE0_RECORD)
  for (const key of REMOVED_KEYS) assert.equal(key in out, false, key)
  assert.equal(out.school_model, 'childcare')
  assert.equal(out.onboarding_completed_at, '2026-09-01T12:00:00Z')
  // Kept explicit choices survive untouched.
  assert.equal(out['curriculum.montessori'], true)
  assert.equal(out['curriculum.parent_education'], false)
  assert.equal(out.curriculum, true)
  assert.equal(out['classes.rosters_cohorts'], true)
  assert.equal(out['payroll.external_export'], false)
  // The renamed subsidy key is read from its old name.
  assert.equal(out['vouchers.childcare_subsidies'], true)
  assert.equal(out['vouchers.split_payments'], true)
  assert.equal(out.vouchers_esa, true)
  // Only known keys remain.
  const allowed = new Set<string>([...ALL_MODULE_KEYS, ...subKeys, 'admissions.inquiries_waitlist', 'admissions.registration_contracts', 'attendance.daily_roster', 'school_model', 'onboarding_completed_at'])
  for (const key of Object.keys(out)) assert.ok(allowed.has(key), `unexpected key ${key}`)
  assert.deepEqual(normalizeModuleVisibility(out), out)
})

test('legacy JSON: saving settings on a pre-Phase 0 record never writes removed keys back', () => {
  // The settings screen sends the record it loaded with one change; old clients may still send removed keys.
  const edited = { ...PRE_PHASE0_RECORD, school_model: undefined, feed: false, 'feed.classroom_moments': false }
  const saved = preserveSchoolModel(edited, PRE_PHASE0_RECORD)
  for (const key of REMOVED_KEYS) assert.equal(key in saved, false, key)
  assert.equal(saved.school_model, 'childcare')
  assert.equal(saved['feed.classroom_moments'], false)
  assert.equal(saved.onboarding_completed_at, '2026-09-01T12:00:00Z')
  const resaved = preserveSchoolModel(saved, saved)
  assert.deepEqual(resaved, saved)
})

test('legacy JSON: records without school_model keep the archetype they had before the removal', () => {
  // Before Phase 0 elementary and hybrid presets carried identical legacy booleans, so both read as hybrid.
  const before: Record<string, string> = { microschool: 'microschool', hybrid_microschool: 'hybrid_microschool', childcare: 'childcare', elementary: 'hybrid_microschool' }
  for (const [arch, signature] of Object.entries(LEGACY_SIGNATURES)) {
    assert.equal(detectArchetype(signature), before[arch], `${arch} raw`)
    const normalized = normalizeModuleVisibility(signature)
    assert.equal(normalized.school_model, before[arch], `${arch} normalized`)
    assert.equal(detectArchetype(normalized), before[arch], `${arch} detect(normalized)`)
    assert.equal(preserveSchoolModel({ ...signature, forms: false }, signature).school_model, before[arch], `${arch} first edit`)
    assert.equal('gradebook' in normalized || 'portfolios' in normalized, false)
  }
  // A genuinely custom legacy record still reads as custom.
  assert.equal(detectArchetype({ ...LEGACY_SIGNATURES.microschool, forms: false }), 'custom')
  // Removed booleans alone never push a school to custom: flipping them only moves between the old presets.
  assert.equal(detectArchetype({ ...LEGACY_SIGNATURES.microschool, gradebook: true }), 'hybrid_microschool')
})

test('legacy JSON: a stored true on a removed submodule does not switch on a kept sibling', () => {
  const out = normalizeModuleVisibility({
    curriculum: true, 'curriculum.assignments': true, 'curriculum.parent_education': false, 'curriculum.montessori': false,
    scheduling: true, 'scheduling.daily_sessions': true, 'classes.rosters_cohorts': false,
  })
  assert.equal(out['curriculum.parent_education'], false)
  assert.equal(out['curriculum.montessori'], false)
  assert.equal(out.curriculum, false)
  assert.equal(out['classes.rosters_cohorts'], false)
  assert.equal(out.scheduling, false)
})

test('legacy JSON: the old ESA tracking key is read for childcare subsidies, the new key wins', () => {
  assert.equal(normalizeModuleVisibility({ 'vouchers.esa_tracking': false })['vouchers.childcare_subsidies'], false)
  assert.equal(normalizeModuleVisibility({ 'vouchers.esa_tracking': true })['vouchers.childcare_subsidies'], true)
  assert.equal(normalizeModuleVisibility({ 'vouchers.esa_tracking': false, 'vouchers.childcare_subsidies': true })['vouchers.childcare_subsidies'], true)
  assert.equal('vouchers.esa_tracking' in normalizeModuleVisibility({ 'vouchers.esa_tracking': true }), false)
})
