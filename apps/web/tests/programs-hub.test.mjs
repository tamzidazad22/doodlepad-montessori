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
  assert.equal(navigationSection('operator', '/programs/applications'), 'program-applications')
  assert.equal(navigationSection('operator', '/programs/dropin'), 'program-dropin')
  assert.equal(navigationSection('operator', '/programs/finance'), 'program-finance')
  assert.equal(navigationSection('operator', '/programs/broadcast'), 'program-broadcast')

  const groups = primaryNavigation('operator')
  const allLinks = groups.flatMap((g) => g.links)
  const programsLink = allLinks.find((l) => l.href === '/programs')

  assert.ok(programsLink, 'Campus Programs link should exist in primary navigation')
  assert.equal(programsLink.label, 'Programs & Cohorts')
  assert.equal(programsLink.section, 'programs')
  assert.equal(programsLink.submodule, 'multi_program.programs_catalog')
})

test('Campus Programs is a dedicated NavGroup with all program operations links', () => {
  for (const archetype of [undefined, 'childcare', 'elementary']) {
    const groups = primaryNavigation('operator', archetype)
    const campusGroup = groups.find((g) => g.groupTitle === 'Campus Management')
    assert.ok(campusGroup, `Campus Management group should exist for archetype: ${archetype ?? 'default'}`)
    assert.equal(campusGroup.links.length, 5, `Should have 5 links for archetype: ${archetype ?? 'default'}`)

    const hrefs = campusGroup.links.map((l) => l.href)
    assert.deepEqual(hrefs, [
      '/programs',
      '/programs/applications',
      '/programs/dropin',
      '/programs/finance',
      '/programs/broadcast',
    ])

    const applicationsLink = campusGroup.links.find((l) => l.href === '/programs/applications')
    assert.equal(applicationsLink.label, 'Applications & Admissions')
    assert.equal(applicationsLink.section, 'program-applications')
    assert.equal(applicationsLink.submodule, 'multi_program.program_applications')

    const dropinLink = campusGroup.links.find((l) => l.href === '/programs/dropin')
    assert.equal(dropinLink.label, 'Drop-In & Guest Checkout')
    assert.equal(dropinLink.section, 'program-dropin')
    assert.equal(dropinLink.submodule, 'multi_program.dropin_guest_checkout')

    const financeLink = campusGroup.links.find((l) => l.href === '/programs/finance')
    assert.equal(financeLink.label, 'Deposits & Aid')
    assert.equal(financeLink.section, 'program-finance')
    assert.equal(financeLink.icon, 'billing')
    assert.equal(financeLink.submodule, 'multi_program.camp_deposits')

    const broadcastLink = campusGroup.links.find((l) => l.href === '/programs/broadcast')
    assert.equal(broadcastLink.label, 'Program Broadcasts')
    assert.equal(broadcastLink.section, 'program-broadcast')
    assert.equal(broadcastLink.icon, 'announcements')
    assert.equal(broadcastLink.submodule, 'multi_program.programs_catalog')

    const learningGroup = groups.find((g) => g.groupTitle === 'Learning & Studios')
    if (learningGroup) {
      const programsInLearning = learningGroup.links.find((l) => l.href === '/programs')
      assert.equal(programsInLearning, undefined, 'Campus Management should NOT be in Learning & Studios')
    }
  }
})
