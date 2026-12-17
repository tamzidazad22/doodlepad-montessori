import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const load = (path, dependencies) =>
  loadTypescript(fileURLToPath(new URL('../src/' + path, import.meta.url)), dependencies)

const {
  isMultiProgramEnabled,
  GIVING_GARDENS_PROGRAM_DEFINITIONS,
  getFallbackGivingGardensPrograms,
} = load('lib/programs-server.ts', {
  'server-only': {},
  '@/lib/supabase/admin': { createAdminClient: () => ({}) },
})

const { navigationSection, primaryNavigation } = load('lib/navigation.ts')

test('isMultiProgramEnabled recognizes all Giving Gardens multi-program submodules and flags', () => {
  assert.equal(isMultiProgramEnabled(null), false)
  assert.equal(isMultiProgramEnabled({}), false)
  assert.equal(isMultiProgramEnabled({ multi_program: false }), false)
  assert.equal(isMultiProgramEnabled({ multi_program: true }), true)

  const submodules = [
    'multi_program.programs_catalog',
    'multi_program.cohort_scoping',
    'multi_program.program_applications',
    'multi_program.dropin_guest_checkout',
    'multi_program.caregiver_attendance',
    'multi_program.camp_deposits',
    'multi_program.work_trade_credits',
    'multi_program',
  ]

  for (const sub of submodules) {
    assert.equal(isMultiProgramEnabled({ [sub]: true }), true)
    assert.equal(
      isMultiProgramEnabled({ module_visibility: { [sub]: true } }),
      true,
    )
    assert.equal(isMultiProgramEnabled({ [sub]: false }), false)
  }
})

test('Giving Gardens program definitions cover all 5 required campus programs', () => {
  const names = GIVING_GARDENS_PROGRAM_DEFINITIONS.map((p) => p.name)
  assert.deepEqual(names, [
    'Wild Willow',
    'Farm & Forest',
    'Little Willows',
    'Teen Collective',
    'Summer Camps',
  ])

  const fallbacks = getFallbackGivingGardensPrograms('sch_123')
  assert.equal(fallbacks.length, 5)
  assert.equal(fallbacks[0].name, 'Wild Willow')
  assert.equal(fallbacks[0].meeting_location, 'Campus')
  assert.equal(fallbacks[1].name, 'Farm & Forest')
  assert.equal(fallbacks[2].name, 'Little Willows')
  assert.equal(fallbacks[3].name, 'Teen Collective')
  assert.equal(fallbacks[4].name, 'Summer Camps')
})

test('Navigation routes /programs to programs section and includes Campus Programs nav link', () => {
  assert.equal(navigationSection('operator', '/programs'), 'programs')
  assert.equal(navigationSection('operator', '/programs/some-id'), 'programs')

  const groups = primaryNavigation('operator')
  const allLinks = groups.flatMap((g) => g.links)
  const programsLink = allLinks.find((l) => l.href === '/programs')

  assert.ok(programsLink, 'Campus Programs link should exist in primary navigation')
  assert.equal(programsLink.label, 'Campus Programs')
  assert.equal(programsLink.section, 'programs')
  assert.equal(programsLink.submodule, 'multi_program.programs_catalog')
})
