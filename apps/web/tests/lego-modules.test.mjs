import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n')

const modulesPath = fileURLToPath(new URL('../src/lib/modules.ts', import.meta.url))
const navigationPath = fileURLToPath(new URL('../src/lib/navigation.ts', import.meta.url))

const m = loadTypescript(modulesPath)
const nav = loadTypescript(navigationPath)

test('module definitions and archetypes are well-formed', () => {
  assert.equal(m.ALL_MODULE_KEYS.length, 10)
  assert.deepEqual(m.ALL_MODULE_KEYS, [
    'curriculum',
    'daily_care',
    'health_safety',
    'attendance',
    'scheduling',
    'billing',
    'vouchers_esa',
    'feed',
    'communication',
    'forms',
  ])

  // Presets have every legacy key and school_model
  for (const arch of ['microschool', 'childcare', 'elementary']) {
    const preset = m.ARCHETYPE_PRESETS[arch]
    assert.ok(preset, `Preset ${arch} exists`)
    assert.equal(preset.school_model, arch)
    for (const key of m.ALL_MODULE_KEYS) {
      assert.equal(typeof preset[key], 'boolean', `${arch}.${key} is boolean`)
    }
    for (const removed of ['portfolios', 'gradebook']) assert.equal(removed in preset, false, `${arch}.${removed} removed`)
  }

  // Presets differ per archetype (derived from submodule defaultPresets)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.daily_care, true)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.daily_care, false)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.curriculum, true)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.curriculum, false)
  for (const arch of ['microschool', 'childcare', 'elementary']) {
    assert.equal(m.ARCHETYPE_PRESETS[arch].health_safety, true, `${arch} keeps health_safety on`)
  }

  // Default module visibility defaults to microschool
  assert.deepEqual(m.DEFAULT_MODULE_VISIBILITY, m.ARCHETYPE_PRESETS.microschool)
})

test('module categories and settings cover every module', () => {
  assert.equal(m.MODULE_SETTINGS.length, 10)
  const settingKeys = m.MODULE_SETTINGS.map((s) => s.key)
  assert.deepEqual(settingKeys.sort(), [...m.ALL_MODULE_KEYS].sort())

  assert.deepEqual(m.MODULE_CATEGORIES.map(({ id, modules }) => [id, modules]), [
    ['community', ['communication', 'feed']],
    ['admissions', ['forms']],
    ['academics', ['curriculum']],
    ['operations', ['attendance', 'scheduling', 'daily_care', 'health_safety']],
    ['finances', ['billing', 'vouchers_esa']],
  ])

  for (const s of m.MODULE_SETTINGS) {
    assert.ok(s.label && typeof s.label === 'string', `${s.key} has label`)
    assert.ok(s.description && typeof s.description === 'string', `${s.key} has description`)
    const category = m.MODULE_CATEGORIES.find((c) => c.id === s.category)
    assert.ok(category?.modules.includes(s.key), `${s.key} belongs to ${s.category}`)
    assert.ok(Array.isArray(s.archetypes), `${s.key} has archetypes array`)
  }
  const label = (key) => m.MODULE_SETTINGS.find((s) => s.key === key).label
  assert.equal(label('curriculum'), 'Montessori Records & Parent Education')
  assert.equal(label('vouchers_esa'), 'Childcare Subsidies')
  assert.ok(!m.MODULE_SETTINGS.some((s) => /ESA|voucher|gradebook|portfolio/i.test(`${s.label} ${s.description}`)))

  // All modules in categories match ALL_MODULE_KEYS
  const categorizedModules = m.MODULE_CATEGORIES.flatMap((c) => c.modules)
  assert.deepEqual(categorizedModules.sort(), [...m.ALL_MODULE_KEYS].sort())
})

test('normalizeModuleVisibility handles null, undefined, invalid types', () => {
  assert.deepEqual(m.normalizeModuleVisibility(null), m.DEFAULT_MODULE_VISIBILITY)
  assert.deepEqual(m.normalizeModuleVisibility(undefined), m.DEFAULT_MODULE_VISIBILITY)
  assert.deepEqual(m.normalizeModuleVisibility('invalid'), m.DEFAULT_MODULE_VISIBILITY)
  assert.deepEqual(m.normalizeModuleVisibility(42), m.DEFAULT_MODULE_VISIBILITY)
  assert.deepEqual(m.normalizeModuleVisibility([]), m.DEFAULT_MODULE_VISIBILITY)
})

test('normalizeModuleVisibility backfills legacy 4-key settings from microschool defaults', () => {
  const legacySettings = {
    billing: false,
    forms: true,
    scheduling: false,
    attendance: true,
  }

  const normalized = m.normalizeModuleVisibility(legacySettings)

  // Preserved legacy keys
  assert.equal(normalized.billing, false)
  assert.equal(normalized.forms, true)
  assert.equal(normalized.scheduling, false)
  assert.equal(normalized.attendance, true)

  // Backfilled missing keys from microschool defaults
  const defaults = m.ARCHETYPE_PRESETS.microschool
  for (const key of ['curriculum', 'daily_care', 'health_safety', 'vouchers_esa', 'feed', 'communication']) {
    assert.equal(normalized[key], defaults[key], `${key} backfilled from microschool preset`)
  }
  assert.equal(normalized.health_safety, true)
})

test('normalizeModuleVisibility preserves complete configurations and ignores invalid fields', () => {
  const custom = {
    portfolios: true,
    curriculum: false,
    gradebook: true,
    daily_care: true,
    health_safety: false,
    attendance: false,
    scheduling: true,
    billing: false,
    vouchers_esa: false,
    feed: false,
    communication: false,
    forms: true,
    extra_field: 'ignored',
  }

  const normalized = m.normalizeModuleVisibility(custom)
  assert.equal(normalized.curriculum, false)
  assert.equal(normalized.daily_care, true)
  assert.equal(normalized.health_safety, false)
  assert.equal(normalized.attendance, false)
  assert.equal(normalized.scheduling, true)
  assert.equal(normalized.billing, false)
  assert.equal(normalized.vouchers_esa, false)
  assert.equal(normalized.feed, false)
  assert.equal(normalized.communication, false)
  assert.equal(normalized.forms, true)
  assert.equal('extra_field' in normalized, false)
  // Removed modules are read for classification only, never kept.
  assert.equal('portfolios' in normalized, false)
  assert.equal('gradebook' in normalized, false)
  assert.equal(normalized.school_model, 'custom')
})

test('detectArchetype detects exact matches and custom configurations', () => {
  assert.equal(m.detectArchetype(m.ARCHETYPE_PRESETS.microschool), 'microschool')
  assert.equal(m.detectArchetype(m.ARCHETYPE_PRESETS.childcare), 'childcare')
  assert.equal(m.detectArchetype(m.ARCHETYPE_PRESETS.elementary), 'elementary')

  // Custom configurations (toggling even one module off returns 'custom' when no school_model)
  assert.equal(
    m.detectArchetype({
      ...m.ARCHETYPE_PRESETS.microschool,
      school_model: undefined,
      forms: false,
    }),
    'custom',
  )

  assert.equal(
    m.detectArchetype({
      ...m.ARCHETYPE_PRESETS.childcare,
      school_model: undefined,
      daily_care: false,
    }),
    'custom',
  )

  assert.equal(
    m.detectArchetype({
      ...m.ARCHETYPE_PRESETS.elementary,
      school_model: undefined,
      vouchers_esa: false,
    }),
    'custom',
  )

  assert.equal(m.detectArchetype(null), 'custom')
  assert.equal(m.detectArchetype({}), 'custom')
})

// Turns legacy modules off the way the settings UI does: the legacy flag and all of its submodules.
function withModulesOff(visibility, keys) {
  const next = { ...visibility }
  for (const key of keys) {
    next[key] = false
    for (const sub of m.LEGACY_MODULE_SUBMODULES[key]) next[sub] = false
  }
  return next
}

test('filterNavigationByModules filters operator navigation for microschool preset', () => {
  const groups = nav.primaryNavigation('operator')
  const filtered = nav.filterNavigationByModules(groups, m.ARCHETYPE_PRESETS.microschool)

  assert.deepEqual(
    filtered.map((g) => g.groupTitle),
    ['Overview', 'Communication', 'Students & Admissions', 'Classrooms & Learning', 'Finance', 'Administration'],
  )

  // Montessori records are opt-in, so the microschool preset hides them.
  const learningGroup = filtered.find((g) => g.groupTitle === 'Classrooms & Learning')
  assert.deepEqual(learningGroup.links.map((l) => l.label), ['Classes', 'Daily Log & Attendance', 'Parent Education'])
})

test('filterNavigationByModules filters operator navigation when modules are disabled', () => {
  const groups = nav.primaryNavigation('operator')
  const customVisibility = withModulesOff(m.ARCHETYPE_PRESETS.childcare, [
    'attendance',
    'daily_care',
    'scheduling',
    'curriculum',
    'forms',
  ])
  const filtered = nav.filterNavigationByModules(groups, customVisibility)

  // When every classroom module is off, the Classrooms & Learning group has 0 links and is removed
  assert.deepEqual(
    filtered.map((g) => g.groupTitle),
    ['Overview', 'Communication', 'Students & Admissions', 'Finance', 'Administration'],
  )

  const students = filtered.find((g) => g.groupTitle === 'Students & Admissions')
  assert.deepEqual(students.links.map((l) => l.label), ['Families', 'Students', 'Enrollment'])
})

test('filterNavigationByModules shows Montessori records only when the submodule is on', () => {
  const groups = nav.primaryNavigation('operator', 'elementary')
  const on = m.normalizeModuleVisibility({ ...m.ARCHETYPE_PRESETS.elementary, curriculum: true, 'curriculum.montessori': true })
  const learning = nav.filterNavigationByModules(groups, on).find((g) => g.groupTitle === 'Classrooms & Learning')
  assert.deepEqual(learning.links.map((l) => l.label), ['Classrooms', 'Montessori Records', 'Daily Log & Attendance'])
  const off = withModulesOff(on, ['curriculum'])
  const pruned = nav.filterNavigationByModules(groups, off).find((g) => g.groupTitle === 'Classrooms & Learning')
  assert.deepEqual(pruned.links.map((l) => l.label), ['Classrooms', 'Daily Log & Attendance'])
})

test('filterNavigationByModules keeps enrollment and family groups when optional links are disabled', () => {
  const groups = nav.primaryNavigation('operator')
  const visibility = withModulesOff(m.ARCHETYPE_PRESETS.microschool, ['communication', 'forms'])
  const filtered = nav.filterNavigationByModules(groups, visibility)

  // Communication is disabled, so the whole Communication group is removed and Overview keeps Dashboard and Profile
  assert.deepEqual(filtered[0].links.map((l) => l.label), ['Dashboard', 'Profile'])
  assert.equal(filtered.some((g) => g.groupTitle === 'Communication'), false)

  const admissions = filtered.find((g) => g.groupTitle === 'Students & Admissions')
  assert.deepEqual(admissions.links.map((l) => l.label), ['Families', 'Students', 'Enrollment'])
})

test('filterNavigationByModules filters teacher and parent navigation', () => {
  const teacherGroups = nav.primaryNavigation('teacher_guide')
  const teacherFiltered = nav.filterNavigationByModules(teacherGroups, {
    ...m.ARCHETYPE_PRESETS.microschool,
    scheduling: false,
    curriculum: false,
  })

  const todayGroup = teacherFiltered.find((g) => g.groupTitle === 'Today')
  assert.deepEqual(todayGroup.links.map((l) => l.label), ["Today's Hub", 'Timesheets'])
  // Classroom Moments needs the feed, which the microschool preset leaves off
  const learners = teacherFiltered.find((g) => g.groupTitle === 'My Learners')
  assert.deepEqual(learners.links.map((l) => l.label), ['My Classes'])

  const parentFiltered = nav.filterNavigationByModules(nav.primaryNavigation('parent'), m.ARCHETYPE_PRESETS.childcare)
  const myChild = parentFiltered.find((g) => g.groupTitle === 'My Child')
  assert.deepEqual(myChild.links.map((l) => l.label), ['Home', 'Daily Feed'])

  // Student navigation was removed with the student portal: an unknown role gets the parent fallback.
  assert.deepEqual(nav.primaryNavigation('student'), nav.primaryNavigation('parent'))
})

test('settings exposes section links, a school model selector, and labeled optional feature controls', () => {
  const content = readSource('src/app/(dashboard)/settings/SettingsClient.tsx')
  assert.ok(content.includes('aria-label="Settings sections"'))
  assert.ok(content.includes('id="school-model-choice"'))
  assert.ok(content.includes('detectArchetype(moduleVisibility)'))
  assert.ok(content.includes('school_model: model'))
  assert.ok(content.includes('Customize features'))
  assert.ok(content.includes('MODULE_CATEGORIES'))
  assert.ok(content.includes('type="checkbox"'))
  assert.ok(content.includes('aria-describedby='))
  assert.ok(content.includes('module_visibility: moduleVisibility'))
})

test('school model survives module edits and normalizing saved visibility', () => {
  const old = m.ARCHETYPE_PRESETS.childcare
  const edited = m.preserveSchoolModel({ ...old, scheduling: false }, old)
  assert.equal(edited.school_model, 'childcare')
  assert.equal(m.detectArchetype(m.normalizeModuleVisibility(edited)), 'childcare')
  assert.equal(edited.scheduling, false)
  assert.equal(m.detectArchetype(m.ARCHETYPE_PRESETS.elementary), 'elementary')

  const explicit = m.preserveSchoolModel({ ...edited, school_model: 'elementary' }, edited)
  assert.equal(m.detectArchetype(explicit), 'elementary')
  assert.equal(explicit.daily_care, true)
  assert.equal(m.detectArchetype(m.preserveSchoolModel({ ...old, school_model: 'unknown' }, old)), 'childcare')
  assert.equal(m.detectArchetype({ ...m.ARCHETYPE_PRESETS.microschool, school_model: 'custom' }), 'custom')
})

test('Admin Schools API route handles module_visibility across GET, POST, and PATCH', () => {
  const content = readSource('src/app/api/admin/schools/route.ts')

  // Imports
  assert.ok(content.includes('preserveSchoolModel'), 'Imports preserveSchoolModel')
  assert.ok(content.includes('buildMontessoriPreset'), 'Imports the Montessori preset')

  // GET handler enriches school objects with module_visibility
  assert.ok(content.includes('module_visibility: (s as { module_visibility?: unknown }).module_visibility'), 'GET returns module_visibility')

  // POST handler initializes module_visibility
  assert.ok(content.includes('initialVisibility'), 'POST sets initial module visibility')
  assert.ok(content.includes('buildMontessoriPreset(environments)'), 'POST applies the Montessori preset for the chosen environments')
  assert.ok(!content.includes('body.archetype'), 'POST ignores legacy archetype input')

  // PATCH handler normalizes and saves module_visibility
  assert.ok(content.includes('body.module_visibility'), 'PATCH inspects module_visibility')
  assert.ok(content.includes('preserveSchoolModel(rawVisibility'), 'PATCH normalizes visibility')
  assert.ok(content.includes('updates.module_visibility ='), 'PATCH updates module_visibility column')
})

test('Admin Schools page renders environment chips and a Montessori Create School form', () => {
  const content = readSource('src/app/admin/schools/page.tsx')

  // School interface includes module_visibility
  assert.ok(content.includes('module_visibility?: Record<string, unknown> | null'), 'School interface typed with module_visibility')

  // Environment chips on school cards; no archetype badges
  assert.ok(content.includes('<EnvironmentChips visibility={s.module_visibility} />'), 'School card shows the environments offered')
  assert.ok(!content.includes('archetypeBadge'), 'Archetype badges are gone')
  assert.ok(!/Microschool|Childcare|Elementary|Custom Stack/.test(content), 'No legacy archetype labels')

  // Create School Modal
  assert.ok(!content.includes('selectedArchetype'), 'Create modal has no archetype picker')
  assert.ok(!content.includes('PHILOSOPHIES'), 'Create modal has no learning philosophy picker')
  assert.ok(content.includes('Environments offered'), 'Create modal asks for environments')
  assert.ok(content.includes('environments,'), 'Create payload sends environments')

  // Edit School now routes to the per-school config page (modules tab); the inline modal was retired
  assert.ok(content.includes('/config?tab=modules'), 'Edit School links to the config page modules tab')
  assert.ok(!content.includes('setEditModuleVisibility'), 'Inline edit modal state is gone')

  const config = readSource('src/app/admin/schools/[id]/config/SchoolConfigClient.tsx')
  assert.ok(config.includes('DOMAINS.map'), 'Config page displays module domains and toggles')
  assert.ok(config.includes('SUBMODULE_DEFINITIONS'), 'Config page toggles submodules')
  assert.ok(!config.includes('handlePreset'), 'Config page no longer offers archetype presets')
  assert.ok(config.includes('setEnvironments(visibility'), 'Config page edits environments')
  assert.ok(config.includes('buildSchoolConfigPayload('), 'Config page saves module visibility via the admin schools API')
})

test('Attendance surface decluttering suppresses Emergency Headcount when health_safety is false', () => {
  const pageContent = readSource('src/app/(dashboard)/attendance/page.tsx')
  assert.ok(
    pageContent.includes('moduleVisibility={moduleVisibility}'),
    'attendance/page.tsx passes moduleVisibility prop to AttendanceTimeclockClient',
  )

  const clientContent = readSource('src/app/(dashboard)/attendance/AttendanceTimeclockClient.tsx')

  // Imports ModuleVisibility
  assert.ok(
    clientContent.includes("import type { ModuleVisibility } from '@/lib/modules'"),
    'Imports ModuleVisibility type',
  )

  // Accepts moduleVisibility prop
  assert.ok(
    clientContent.includes('moduleVisibility?: ModuleVisibility'),
    'Props include optional moduleVisibility',
  )

  // Evaluates health & safety active state; evacuation manifest requires health_safety AND the submodule
  assert.ok(
    clientContent.includes('isHealthSafetyActive = moduleVisibility?.health_safety !== false'),
    'Calculates isHealthSafetyActive based on moduleVisibility',
  )
  assert.ok(
    clientContent.includes("isEvacuationManifestActive = isHealthSafetyActive && moduleVisibility?.['safety.evacuation_manifest'] !== false"),
    'Evacuation manifest is gated by isHealthSafetyActive',
  )

  // Strictly hides Emergency Headcount button in toolbar
  assert.ok(
    /\{isEvacuationManifestActive && \(\s*<button\s+onClick=\{\(\) => setShowHeadcountModal\(true\)\}/.test(clientContent),
    'Emergency Headcount button is guarded by isEvacuationManifestActive',
  )

  // Ensures showHeadcountModal is guarded when rendered
  assert.ok(
    clientContent.includes('showHeadcountModal && isEvacuationManifestActive'),
    'Emergency Headcount modal rendering checks isEvacuationManifestActive',
  )

  // Ensures ?view=headcount URL param does not activate modal when disabled
  assert.ok(
    clientContent.includes("if (typeof window !== 'undefined' && isEvacuationManifestActive)"),
    'URL param listener checks isEvacuationManifestActive',
  )
})

test('Global Command Palette suppresses emergency-evacuation command when health_safety is false', () => {
  const layoutContent = readSource('src/app/(dashboard)/layout.tsx')
  assert.ok(
    layoutContent.includes('<GlobalCommandPalette moduleVisibility={moduleVisibility} />'),
    'dashboard layout passes moduleVisibility to GlobalCommandPalette',
  )

  const paletteContent = readSource('src/components/layout/GlobalCommandPalette.tsx')
  assert.ok(
    paletteContent.includes('moduleVisibility?: ModuleVisibility'),
    'GlobalCommandPalette accepts moduleVisibility prop',
  )
  assert.ok(
    paletteContent.includes("(moduleVisibility?.health_safety === false || moduleVisibility?.['safety.evacuation_manifest'] === false) && item.id === 'emergency-evacuation'"),
    'Filters out emergency-evacuation item when health_safety is false',
  )
})

test('Onboarding school route defaults new schools to microschool archetype preset and persists module_visibility', async () => {
  const routeContent = readSource('src/app/api/onboarding/school/route.ts')

  // Functional verification of route handler
  let inserted = null
  let updated = null
  const db = {
    from: () => ({
      select() {
        return this
      },
      eq() {
        return this
      },
      order() {
        return this
      },
      limit() {
        return this
      },
      is() {
        return this
      },
      filter() {
        return this
      },
      maybeSingle: async () => ({ data: { id: 'new-school-123', module_visibility: null }, error: null }),
      insert(row) {
        inserted = row
        return {
          select: () => ({
            single: async () => ({ data: { id: 'new-school-123', ...row }, error: null }),
          }),
        }
      },
      update(row) {
        updated = row
        inserted = row
        return {
          eq: () => this,
          is: () => this,
          filter: () => this,
          select: () => ({
            maybeSingle: async () => ({ data: { id: 'new-school-123', ...row }, error: null }),
          }),
        }
      },
    }),
  }

  const route = loadTypescript(path.join(root, 'src/app/api/onboarding/school/route.ts'), {
    'next/server': {
      NextResponse: {
        json: (body, o = {}) => ({ body, status: o.status || 200 }),
      },
    },
    '@/lib/auth/roles': {
      getUserRole: () => 'operator',
    },
    '@/lib/school-settings': { isValidTimeZone: (value) => { try { new Intl.DateTimeFormat('en', { timeZone: value }); return Boolean(value) } catch { return false } } },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          getUser: async () => ({
            data: { user: { id: 'op-founder-1', app_metadata: { role: 'operator' } } },
          }),
        },
      }),
    },
  })

  // 1. Default creation without archetype explicitly supplied -> defaults to microschool
  const resDefault = await route.POST({
    json: async () => ({ name: 'Wildwood Forest Microschool' }),
  })
  assert.equal(resDefault.status, 200)
  assert.ok(inserted)
  assert.equal(inserted.name, 'Wildwood Forest Microschool')
  assert.deepEqual(inserted.module_visibility, { ...m.ARCHETYPE_PRESETS.microschool, school_model: 'microschool' })

  // 2. Creation with explicit childcare archetype
  const resChildcare = await route.POST({
    json: async () => ({ name: 'Sunny Sprouts Nursery', archetype: 'childcare' }),
  })
  assert.equal(resChildcare.status, 200)
  assert.deepEqual(inserted.module_visibility, { ...m.ARCHETYPE_PRESETS.childcare, school_model: 'childcare' })
})

test('OperationsShowcase marketing preview mirrors the operator navigation including Progress Reports', () => {
  // The Living Portfolios Studio Beta preview was retired in favor of an animated portal walkthrough.
  const content = readSource('src/components/marketing/OperationsShowcase.tsx')
  for (const label of ['Students & admissions', 'Learning & studios', 'Finance & staff', 'Administration', 'Progress Reports', 'Daily Log & Attendance', 'Tuition & Invoices']) {
    assert.ok(content.includes(label), `Showcase navigation includes ${label}`)
  }
  assert.equal(content.includes('Studio Beta (Ages 9–12) • Living Portfolio Review'), false)
})
