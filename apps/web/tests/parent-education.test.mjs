import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const modulesPath = fileURLToPath(new URL('../src/lib/modules.ts', import.meta.url))
const navigationPath = fileURLToPath(new URL('../src/lib/navigation.ts', import.meta.url))

const m = loadTypescript(modulesPath)
const nav = loadTypescript(navigationPath)

test('curriculum.parent_education is in ALL_SUBMODULE_KEYS', () => {
  assert.ok(
    m.ALL_SUBMODULE_KEYS.includes('curriculum.parent_education'),
    'curriculum.parent_education must be in ALL_SUBMODULE_KEYS',
  )
})

test('curriculum.parent_education is in LEGACY_MODULE_SUBMODULES.curriculum', () => {
  assert.ok(
    m.LEGACY_MODULE_SUBMODULES.curriculum.includes('curriculum.parent_education'),
    'LEGACY_MODULE_SUBMODULES.curriculum must include curriculum.parent_education',
  )
})

test('curriculum.parent_education defaults ON for microschool and hybrid_microschool presets', () => {
  assert.equal(m.ARCHETYPE_PRESETS.microschool['curriculum.parent_education'], true)
  assert.equal(m.ARCHETYPE_PRESETS.hybrid_microschool['curriculum.parent_education'], true)
})

test('curriculum.parent_education defaults OFF for childcare and elementary presets', () => {
  assert.equal(m.ARCHETYPE_PRESETS.childcare['curriculum.parent_education'], false)
  assert.equal(m.ARCHETYPE_PRESETS.elementary['curriculum.parent_education'], false)
})

test('operator microschool navigation includes /courses with submodule curriculum.parent_education', () => {
  const groups = nav.primaryNavigation('operator', 'microschool')
  const allLinks = groups.flatMap((g) => g.links)
  const link = allLinks.find((l) => l.href === '/courses')
  assert.ok(link, '/courses link must exist in microschool operator nav')
  assert.equal(link.submodule, 'curriculum.parent_education')
  assert.equal(link.label, 'Parent Education')
})

test('operator hybrid_microschool navigation includes /courses with submodule curriculum.parent_education', () => {
  const groups = nav.primaryNavigation('operator', 'hybrid_microschool')
  const allLinks = groups.flatMap((g) => g.links)
  const link = allLinks.find((l) => l.href === '/courses')
  assert.ok(link, '/courses link must exist in hybrid_microschool operator nav')
  assert.equal(link.submodule, 'curriculum.parent_education')
})

test('disabling curriculum.parent_education hides /courses from operator nav', () => {
  const groups = nav.primaryNavigation('operator', 'microschool')
  const visibility = {
    ...m.ARCHETYPE_PRESETS.microschool,
    'curriculum.parent_education': false,
  }
  const filtered = nav.filterNavigationByModules(groups, visibility)
  const allLinks = filtered.flatMap((g) => g.links)
  assert.equal(
    allLinks.find((l) => l.href === '/courses'),
    undefined,
    '/courses must be hidden when curriculum.parent_education is false',
  )
})

test('parent navigation includes /parents/education with submodule curriculum.parent_education', () => {
  const groups = nav.primaryNavigation('parent', 'microschool')
  const allLinks = groups.flatMap((g) => g.links)
  const link = allLinks.find((l) => l.href === '/parents/education')
  assert.ok(link, '/parents/education must be in parent nav')
  assert.equal(link.submodule, 'curriculum.parent_education')
  assert.equal(link.label, 'Parent Education')
})

test('navigationSection returns education for /parents/education', () => {
  assert.equal(nav.navigationSection('parent', '/parents/education'), 'education')
  assert.equal(nav.navigationSection('parent', '/parents/education/some-course'), 'education')
})
