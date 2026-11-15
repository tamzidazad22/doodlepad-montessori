import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')

const modulesPath = fileURLToPath(new URL('../src/lib/modules.ts', import.meta.url))
const navigationPath = fileURLToPath(new URL('../src/lib/navigation.ts', import.meta.url))

const m = loadTypescript(modulesPath)
const nav = loadTypescript(navigationPath)

test('module definitions and archetypes are well-formed', () => {
  assert.equal(m.ALL_MODULE_KEYS.length, 11)
  assert.deepEqual(m.ALL_MODULE_KEYS, [
    'portfolios',
    'curriculum',
    'gradebook',
    'daily_care',
    'health_safety',
    'attendance',
    'scheduling',
    'billing',
    'vouchers_esa',
    'feed',
    'forms',
  ])

  // Presets have all 11 keys
  for (const arch of ['microschool', 'childcare', 'elementary']) {
    const preset = m.ARCHETYPE_PRESETS[arch]
    assert.ok(preset, `Preset ${arch} exists`)
    for (const key of m.ALL_MODULE_KEYS) {
      assert.equal(typeof preset[key], 'boolean', `${arch}.${key} is boolean`)
    }
  }

  // Microschool presets
  assert.equal(m.ARCHETYPE_PRESETS.microschool.portfolios, true)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.curriculum, true)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.gradebook, false)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.daily_care, false)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.health_safety, true)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.attendance, true)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.scheduling, true)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.billing, true)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.vouchers_esa, true)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.feed, true)
  assert.equal(m.ARCHETYPE_PRESETS.microschool.forms, true)

  // Childcare presets
  assert.equal(m.ARCHETYPE_PRESETS.childcare.portfolios, false)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.curriculum, false)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.gradebook, false)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.daily_care, true)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.health_safety, true)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.attendance, true)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.scheduling, false)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.billing, true)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.vouchers_esa, false)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.feed, true)
  assert.equal(m.ARCHETYPE_PRESETS.childcare.forms, true)

  // Elementary presets
  assert.equal(m.ARCHETYPE_PRESETS.elementary.portfolios, false)
  assert.equal(m.ARCHETYPE_PRESETS.elementary.curriculum, true)
  assert.equal(m.ARCHETYPE_PRESETS.elementary.gradebook, true)
  assert.equal(m.ARCHETYPE_PRESETS.elementary.daily_care, false)
  assert.equal(m.ARCHETYPE_PRESETS.elementary.health_safety, true)
  assert.equal(m.ARCHETYPE_PRESETS.elementary.attendance, true)
  assert.equal(m.ARCHETYPE_PRESETS.elementary.scheduling, true)
  assert.equal(m.ARCHETYPE_PRESETS.elementary.billing, true)
  assert.equal(m.ARCHETYPE_PRESETS.elementary.vouchers_esa, false)
  assert.equal(m.ARCHETYPE_PRESETS.elementary.feed, true)
  assert.equal(m.ARCHETYPE_PRESETS.elementary.forms, true)

  // Default module visibility defaults to microschool
  assert.deepEqual(m.DEFAULT_MODULE_VISIBILITY, m.ARCHETYPE_PRESETS.microschool)
})

test('module categories and settings cover all 11 modules', () => {
  assert.equal(m.MODULE_SETTINGS.length, 11)
  const settingKeys = m.MODULE_SETTINGS.map((s) => s.key)
  assert.deepEqual(settingKeys.sort(), [...m.ALL_MODULE_KEYS].sort())

  const categoryIds = m.MODULE_CATEGORIES.map((c) => c.id)
  assert.deepEqual(categoryIds, ['academics', 'care', 'operations', 'finances', 'community'])

  for (const s of m.MODULE_SETTINGS) {
    assert.ok(s.label && typeof s.label === 'string', `${s.key} has label`)
    assert.ok(s.description && typeof s.description === 'string', `${s.key} has description`)
    assert.ok(categoryIds.includes(s.category), `${s.key} category ${s.category} is valid`)
    assert.ok(Array.isArray(s.archetypes), `${s.key} has archetypes array`)
  }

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
  assert.equal(normalized.portfolios, true)
  assert.equal(normalized.curriculum, true)
  assert.equal(normalized.gradebook, false)
  assert.equal(normalized.daily_care, false)
  assert.equal(normalized.health_safety, true)
  assert.equal(normalized.vouchers_esa, true)
  assert.equal(normalized.feed, true)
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
    forms: true,
    extra_field: 'ignored',
  }

  const normalized = m.normalizeModuleVisibility(custom)
  assert.equal(normalized.portfolios, true)
  assert.equal(normalized.curriculum, false)
  assert.equal(normalized.gradebook, true)
  assert.equal(normalized.daily_care, true)
  assert.equal(normalized.health_safety, false)
  assert.equal(normalized.attendance, false)
  assert.equal(normalized.scheduling, true)
  assert.equal(normalized.billing, false)
  assert.equal(normalized.vouchers_esa, false)
  assert.equal(normalized.feed, false)
  assert.equal(normalized.forms, true)
  assert.equal('extra_field' in normalized, false)
})

test('detectArchetype detects exact matches and custom configurations', () => {
  assert.equal(m.detectArchetype(m.ARCHETYPE_PRESETS.microschool), 'microschool')
  assert.equal(m.detectArchetype(m.ARCHETYPE_PRESETS.childcare), 'childcare')
  assert.equal(m.detectArchetype(m.ARCHETYPE_PRESETS.elementary), 'elementary')

  // Custom configurations (toggling even one module returns 'custom')
  assert.equal(
    m.detectArchetype({
      ...m.ARCHETYPE_PRESETS.microschool,
      gradebook: true,
    }),
    'custom',
  )

  assert.equal(
    m.detectArchetype({
      ...m.ARCHETYPE_PRESETS.childcare,
      portfolios: true,
    }),
    'custom',
  )

  assert.equal(
    m.detectArchetype({
      ...m.ARCHETYPE_PRESETS.elementary,
      vouchers_esa: true,
    }),
    'custom',
  )

  assert.equal(m.detectArchetype(null), 'custom')
  assert.equal(m.detectArchetype({}), 'custom')
})

test('filterNavigationByModules filters operator navigation for microschool preset', () => {
  const groups = nav.primaryNavigation('operator')
  const filtered = nav.filterNavigationByModules(groups, m.ARCHETYPE_PRESETS.microschool)

  // In microschool, all operator groups and links are active
  assert.deepEqual(
    filtered.map((g) => g.groupTitle),
    ['Daily Operations', 'Students & Families', 'Academics', 'Communication', 'Finances & Admin'],
  )

  const academicsGroup = filtered.find((g) => g.groupTitle === 'Academics')
  assert.deepEqual(
    academicsGroup.links.map((l) => l.label),
    ['Classes', 'Curriculum', 'Schedule', 'Progress'],
  )
})

test('filterNavigationByModules filters operator navigation for childcare preset', () => {
  const groups = nav.primaryNavigation('operator')
  const filtered = nav.filterNavigationByModules(groups, m.ARCHETYPE_PRESETS.childcare)

  // In childcare: scheduling, curriculum, portfolios are false, so Academics group has 0 links and is removed
  assert.deepEqual(
    filtered.map((g) => g.groupTitle),
    ['Daily Operations', 'Students & Families', 'Communication', 'Finances & Admin'],
  )

  // Daily Operations has Home and Attendance
  const ops = filtered.find((g) => g.groupTitle === 'Daily Operations')
  assert.deepEqual(ops.links.map((l) => l.label), ['Home', 'Attendance'])

  // Communication has Announcements (feed: true)
  const comms = filtered.find((g) => g.groupTitle === 'Communication')
  assert.deepEqual(comms.links.map((l) => l.label), ['Announcements'])
})

test('filterNavigationByModules filters operator navigation for elementary preset', () => {
  const groups = nav.primaryNavigation('operator')
  const filtered = nav.filterNavigationByModules(groups, m.ARCHETYPE_PRESETS.elementary)

  assert.deepEqual(
    filtered.map((g) => g.groupTitle),
    ['Daily Operations', 'Students & Families', 'Academics', 'Communication', 'Finances & Admin'],
  )

  // In elementary: portfolios is false, scheduling and curriculum are true
  const academics = filtered.find((g) => g.groupTitle === 'Academics')
  assert.deepEqual(
    academics.links.map((l) => l.label),
    ['Classes', 'Curriculum', 'Schedule'],
  )
})

test('filterNavigationByModules removes groups when all links are disabled', () => {
  const groups = nav.primaryNavigation('operator')
  // Turn off feed -> Communication group disappears
  const noFeed = { ...m.ARCHETYPE_PRESETS.microschool, feed: false }
  const filtered = nav.filterNavigationByModules(groups, noFeed)

  assert.deepEqual(
    filtered.map((g) => g.groupTitle),
    ['Daily Operations', 'Students & Families', 'Academics', 'Finances & Admin'],
  )
  assert.equal(filtered.some((g) => g.groupTitle === 'Communication'), false)
})

test('filterNavigationByModules filters teacher, student, and parent navigation', () => {
  // Teacher in childcare (no scheduling, curriculum, or portfolios)
  const teacherGroups = nav.primaryNavigation('teacher_guide')
  const teacherFiltered = nav.filterNavigationByModules(teacherGroups, m.ARCHETYPE_PRESETS.childcare)

  // Today hub remains, Sessions Calendar is hidden
  const todayGroup = teacherFiltered.find((g) => g.groupTitle === 'Today')
  assert.deepEqual(todayGroup.links.map((l) => l.label), ["Today's Hub"])

  // My Learners group is completely hidden (Classes, Activities, Progress all disabled)
  assert.equal(teacherFiltered.some((g) => g.groupTitle === 'My Learners'), false)

  // Parent in childcare
  const parentGroups = nav.primaryNavigation('parent')
  const parentFiltered = nav.filterNavigationByModules(parentGroups, m.ARCHETYPE_PRESETS.childcare)

  // Daily Feed is present, Schedule is hidden
  const myChild = parentFiltered.find((g) => g.groupTitle === 'My Child')
  assert.deepEqual(myChild.links.map((l) => l.label), ['Home', 'Daily Feed'])

  // Student in microschool
  const studentGroups = nav.primaryNavigation('student')
  const studentFiltered = nav.filterNavigationByModules(studentGroups, m.ARCHETYPE_PRESETS.microschool)
  const myLearning = studentFiltered.find((g) => g.groupTitle === 'My Learning')
  assert.deepEqual(myLearning.links.map((l) => l.label), ['Today', 'My Learning', 'My Work', 'Messages'])
})

test('SettingsClient implements Tactile Editorial Lego Module Architecture & Archetype Presets', () => {
  const content = readSource('src/app/(dashboard)/settings/SettingsClient.tsx')

  // Archetype Cards definitions
  assert.ok(content.includes('ARCHETYPE_CARDS'), 'SettingsClient defines ARCHETYPE_CARDS')
  assert.ok(content.includes('microschool'), 'Includes microschool archetype')
  assert.ok(content.includes('childcare'), 'Includes childcare archetype')
  assert.ok(content.includes('elementary'), 'Includes elementary archetype')
  assert.ok(content.includes('custom'), 'Includes custom archetype')

  // Archetype detection
  assert.ok(content.includes('detectArchetype(moduleVisibility)'), 'Uses detectArchetype to resolve active preset')

  // Categorized bricks
  assert.ok(content.includes('MODULE_CATEGORIES'), 'Iterates over MODULE_CATEGORIES')
  assert.ok(content.includes('CATEGORY_META'), 'Provides rich tactile category headers')
  assert.ok(content.includes('MODULE_ICONS'), 'Assigns tactile icons per module')

  // Toggle behavior and accessibility
  assert.ok(content.includes('role="switch"'), 'Module toggles declare role="switch"')
  assert.ok(content.includes('aria-checked='), 'Module toggles declare aria-checked')

  // Save payload
  assert.ok(content.includes('module_visibility: moduleVisibility'), 'Save payload includes module_visibility')
})

test('Admin Schools API route handles module_visibility across GET, POST, and PATCH', () => {
  const content = readSource('src/app/api/admin/schools/route.ts')

  // Imports
  assert.ok(content.includes('normalizeModuleVisibility'), 'Imports normalizeModuleVisibility')
  assert.ok(content.includes('ARCHETYPE_PRESETS'), 'Imports ARCHETYPE_PRESETS')

  // GET handler enriches school objects with module_visibility
  assert.ok(content.includes('module_visibility: (s as { module_visibility?: unknown }).module_visibility'), 'GET returns module_visibility')

  // POST handler initializes module_visibility
  assert.ok(content.includes('initialVisibility'), 'POST sets initial module visibility')
  assert.ok(content.includes('ARCHETYPE_PRESETS.microschool'), 'POST defaults to microschool preset')

  // PATCH handler normalizes and saves module_visibility
  assert.ok(content.includes('body.module_visibility'), 'PATCH inspects module_visibility')
  assert.ok(content.includes('normalizeModuleVisibility('), 'PATCH normalizes visibility')
  assert.ok(content.includes('updates.module_visibility ='), 'PATCH updates module_visibility column')
})

test('Admin Schools page renders archetype badges and module controls in Create and Edit modals', () => {
  const content = readSource('src/app/admin/schools/page.tsx')

  // School interface includes module_visibility
  assert.ok(content.includes('module_visibility?: Record<string, unknown> | null'), 'School interface typed with module_visibility')

  // Archetype Badge rendering on school cards
  assert.ok(content.includes('archetypeBadge(s.module_visibility)'), 'School card displays tactile archetype pill badge')
  assert.ok(content.includes('🎒 Microschool'), 'Badge helper supports Microschool')
  assert.ok(content.includes('🧸 Childcare'), 'Badge helper supports Childcare')
  assert.ok(content.includes('🏫 Elementary'), 'Badge helper supports Elementary')
  assert.ok(content.includes('🧩 Custom Stack'), 'Badge helper supports Custom Stack')

  // Create School Modal
  assert.ok(content.includes('selectedArchetype'), 'Create modal maintains selected archetype state')
  assert.ok(content.includes('ARCHETYPE_PRESETS[selectedArchetype]'), 'Create payload initializes archetype preset')

  // Edit School Modal
  assert.ok(content.includes('Operational Archetype & Lego Modules') || content.includes('Operational Archetype &amp; Lego Modules'), 'Edit modal includes Lego Modules section')
  assert.ok(content.includes('setEditModuleVisibility'), 'Edit modal manages editModuleVisibility state')
  assert.ok(content.includes('MODULE_SETTINGS.map'), 'Edit modal displays Lego module toggles')
  assert.ok(content.includes('module_visibility: editModuleVisibility'), 'Edit submit payload sends module_visibility')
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

  // Evaluates health & safety active state
  assert.ok(
    clientContent.includes('isHealthSafetyActive = moduleVisibility?.health_safety !== false'),
    'Calculates isHealthSafetyActive based on moduleVisibility',
  )

  // Strictly hides Emergency Headcount button in toolbar
  assert.ok(
    clientContent.includes('{isHealthSafetyActive && (\n            <button\n              onClick={() => setShowHeadcountModal(true)}\n              className="flex items-center gap-2 border-2 border-[var(--navy)] bg-red-600') ||
    clientContent.includes('isHealthSafetyActive && (\n            <button\n              onClick={() => setShowHeadcountModal(true)}'),
    'Emergency Headcount button is guarded by isHealthSafetyActive',
  )

  // Ensures showHeadcountModal is guarded when rendered
  assert.ok(
    clientContent.includes('showHeadcountModal && isHealthSafetyActive'),
    'Emergency Headcount modal rendering checks isHealthSafetyActive',
  )

  // Ensures ?view=headcount URL param does not activate modal when disabled
  assert.ok(
    clientContent.includes('if (typeof window !== \'undefined\' && isHealthSafetyActive)'),
    'URL param listener checks isHealthSafetyActive',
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
    paletteContent.includes("moduleVisibility?.health_safety === false && item.id === 'emergency-evacuation'"),
    'Filters out emergency-evacuation item when health_safety is false',
  )
})

test('Onboarding school route defaults new schools to microschool archetype preset and persists module_visibility', async () => {
  const routeContent = readSource('src/app/api/onboarding/school/route.ts')

  // Imports
  assert.ok(routeContent.includes('ARCHETYPE_PRESETS'), 'Imports ARCHETYPE_PRESETS')
  assert.ok(routeContent.includes('DEFAULT_MODULE_VISIBILITY'), 'Imports DEFAULT_MODULE_VISIBILITY')
  assert.ok(routeContent.includes('normalizeModuleVisibility'), 'Imports normalizeModuleVisibility')
  assert.ok(routeContent.includes('SchoolArchetype'), 'Imports SchoolArchetype')

  // Defaults to microschool preset or DEFAULT_MODULE_VISIBILITY
  assert.ok(
    routeContent.includes("archetype || 'microschool'"),
    'Defaults archetype to microschool',
  )
  assert.ok(
    routeContent.includes('module_visibility: initialVisibility'),
    'Persists module_visibility on insert',
  )

  // Functional verification of route handler
  let inserted = null
  const db = {
    from: () => ({
      select() {
        return this
      },
      eq() {
        return this
      },
      maybeSingle: async () => ({ data: null, error: null }),
      insert(row) {
        inserted = row
        return {
          select: () => ({
            single: async () => ({ data: { id: 'new-school-123', ...row }, error: null }),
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
  assert.equal(inserted.operator_id, 'op-founder-1')
  assert.deepEqual(inserted.module_visibility, m.ARCHETYPE_PRESETS.microschool)

  // 2. Creation with explicit childcare archetype
  const resChildcare = await route.POST({
    json: async () => ({ name: 'Sunny Sprouts Nursery', archetype: 'childcare' }),
  })
  assert.equal(resChildcare.status, 200)
  assert.deepEqual(inserted.module_visibility, m.ARCHETYPE_PRESETS.childcare)
})

test('OperationsShowcase enriches Living Portfolios preview with Studio Header and Artifact attachments', () => {
  const content = readSource('src/components/marketing/OperationsShowcase.tsx')

  // Studio Header bar
  assert.ok(
    content.includes('Studio Beta (Ages 9–12) • Living Portfolio Review'),
    'Displays Studio Beta living portfolio review header',
  )

  // Student Author shelf & milestone
  assert.ok(content.includes('activeFeature.portfolioMilestone.studentName'), 'Renders student name')
  assert.ok(content.includes('activeFeature.portfolioMilestone.projectTitle'), 'Renders project title')

  // Evidence & Artifacts attachment bar
  assert.ok(content.includes('Evidence &amp; Artifacts') || content.includes('Evidence & Artifacts'), 'Includes Evidence & Artifacts attachment bar')
  assert.ok(content.includes('📐 Passive Solar Drafting (CAD)'), 'Includes CAD drafting artifact')
  assert.ok(content.includes('📊 Thermal R-Value Analysis (PDF)'), 'Includes PDF thermal analysis artifact')
  assert.ok(content.includes('🎥 3-Min Student Defense (Video)'), 'Includes video defense artifact')
  assert.ok(content.includes('100% artifact-backed'), 'Highlights 100% artifact-backed inquiry mastery')
})
