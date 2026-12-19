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

const { navigationSection, primaryNavigation, filterNavigationByModules } = load('lib/navigation.ts')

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

test('Wild Willow Pre-K baseline defaults: Ages 3-6, M/W/F 9am-12pm, 9 hrs/wk, 37 weeks, $127/wk, $127 deposit', () => {
  const wildWillow = GIVING_GARDENS_PROGRAM_DEFINITIONS.find((p) => p.name === 'Wild Willow')
  assert.ok(wildWillow, 'Wild Willow program definition must exist')
  assert.equal(wildWillow.age_band, 'Ages 3-6')
  assert.equal(wildWillow.schedule_cadence, 'M/W/F 9:00 AM – 12:00 PM')
  assert.equal(wildWillow.hours_per_week, 9)
  assert.equal(wildWillow.academic_weeks, 37)
  assert.equal(wildWillow.weekly_tuition, 127)
  assert.equal(wildWillow.term_tuition, 4699)
  assert.equal(wildWillow.deposit_amount, 127)

  const fallbacks = getFallbackGivingGardensPrograms('sch_test')
  const fallbackWW = fallbacks.find((p) => p.name === 'Wild Willow')
  assert.ok(fallbackWW, 'Wild Willow fallback must exist')
  assert.equal(fallbackWW.age_band, 'Ages 3-6')
  assert.equal(fallbackWW.schedule_cadence, 'M/W/F 9:00 AM – 12:00 PM')
  assert.equal(fallbackWW.hours_per_week, 9)
  assert.equal(fallbackWW.academic_weeks, 37)
  assert.equal(fallbackWW.weekly_tuition, 127)
  assert.equal(fallbackWW.term_tuition, 37 * 127)
  assert.equal(fallbackWW.deposit_amount, 127)
})

test('Navigation routes /programs to programs section and includes Campus Programs nav link', () => {
  assert.equal(navigationSection('operator', '/programs'), 'programs')
  assert.equal(navigationSection('operator', '/programs/some-id'), 'programs')
  assert.equal(navigationSection('operator', '/programs/applications'), 'program-applications')
  assert.equal(navigationSection('operator', '/programs/dropin'), 'program-applications')
  assert.equal(navigationSection('operator', '/programs/finance'), 'program-finance')
  assert.equal(navigationSection('operator', '/programs/broadcast'), 'programs')
  assert.equal(navigationSection('operator', '/newsletters'), 'newsletters')

  const groups = primaryNavigation('operator')
  const allLinks = groups.flatMap((g) => g.links)
  const programsLink = allLinks.find((l) => l.href === '/programs')

  assert.ok(programsLink, 'Campus Programs link should exist in primary navigation')
  assert.equal(programsLink.label, 'Programs & Cohorts')
  assert.equal(programsLink.section, 'programs')
  assert.equal(programsLink.submodule, 'multi_program.programs_catalog')
})

test('Campus Management contains program operations and leaves newsletters under Communication', () => {
  for (const archetype of [undefined, 'microschool', 'hybrid_microschool', 'childcare', 'elementary']) {
    const groups = primaryNavigation('operator', archetype)
    const campusGroup = groups.find((g) => g.groupTitle === 'Campus Management')
    assert.ok(campusGroup, `Campus Management group should exist for archetype: ${archetype ?? 'default'}`)

    const hrefs = campusGroup.links.map((l) => l.href)
    assert.deepEqual(hrefs, [
      '/programs',
      '/programs/applications',
      '/programs/finance',
      '/programs/content',
    ])

    const applicationsLink = campusGroup.links.find((l) => l.href === '/programs/applications')
    assert.equal(applicationsLink.label, 'Admissions & Registration')
    assert.equal(applicationsLink.section, 'program-applications')
    assert.equal(applicationsLink.submodule, 'multi_program.program_applications')

    const financeLink = campusGroup.links.find((l) => l.href === '/programs/finance')
    assert.equal(financeLink.label, 'Tuition, Aid & Grants')
    assert.equal(financeLink.section, 'program-finance')
    assert.equal(financeLink.icon, 'billing')
    assert.equal(financeLink.submodule, 'multi_program.camp_deposits')

    const communicationGroup = groups.find((g) => g.groupTitle === 'Communication')
    assert.ok(communicationGroup.links.some((l) => l.href === '/newsletters'))
    assert.ok(groups.every((g) => g.links.every((l) => l.href !== '/programs/broadcast')))

    const learningGroup = groups.find((g) => g.groupTitle === 'Learning & Studios')
    if (learningGroup) {
      const programsInLearning = learningGroup.links.find((l) => l.href === '/programs')
      assert.equal(programsInLearning, undefined, 'Campus Management should NOT be in Learning & Studios')
    }
  }
})

test('Giving Gardens filtered navigation hides Learning & Studios and Students & Admissions sections', () => {
  const givingGardensVisibility = {
    // Learning & Studios disabled
    scheduling: false,
    curriculum: false,
    attendance: false,
    portfolios: false,
    gradebook: false,
    'classes.rosters_cohorts': false,
    'scheduling.daily_sessions': false,
    'scheduling.recurring_series': false,
    'scheduling.timetables_routines': false,
    'scheduling.recurring_rooms': false,
    'curriculum.activity_library': false,
    'curriculum.weekly_themes': false,
    'curriculum.whiteboard_studio': false,
    'curriculum.assignments': false,
    'curriculum.parent_education': false,
    'attendance.student_roster': false,
    'attendance.daily_roster': false,
    'attendance.kiosk_mode': false,
    'portfolios.living_portfolios': false,
    'portfolios.narrative_reports': false,
    'portfolios.milestones_evidence': false,
    'gradebook.academic_grading': false,
    'gradebook.report_cards': false,

    // Students & Admissions disabled
    'students.directory': false,
    'students.family_linking': false,
    'enrolment.inquiry_waitlist': false,
    'enrolment.offers_contracts': false,
    'admissions.inquiries_waitlist': false,
    'admissions.registration_contracts': false,
    'forms.builder_templates': false,
    'forms.sharing_distribution': false,
    'forms.responses_reminders': false,
    forms: false,
    admissions: false,
    enrolment: false,

    // Enabled sections
    communication: true,
    'multi_program.programs_catalog': true,
    'multi_program.cohort_scoping': true,
    'multi_program.program_applications': true,
    'multi_program.dropin_guest_checkout': true,
    'multi_program.caregiver_attendance': true,
    'multi_program.camp_deposits': true,
    'multi_program.work_trade_credits': true,
    billing: true,
    'billing.tuition_invoicing': true,
    'staff.directory_roles': true,
    'staff.timeclock_timesheets': true,
    'payroll.wages_compensation': true,
  }

  for (const archetype of [undefined, 'microschool', 'elementary', 'childcare']) {
    const rawGroups = primaryNavigation('operator', archetype)
    const filteredGroups = filterNavigationByModules(rawGroups, givingGardensVisibility, archetype)
    const groupTitles = filteredGroups.map((g) => g.groupTitle)

    assert.equal(
      groupTitles.includes('Learning & Studios'),
      false,
      `Learning & Studios should be completely omitted for archetype: ${archetype ?? 'default'}`
    )
    assert.equal(
      groupTitles.includes('Students & Admissions'),
      false,
      `Students & Admissions should be completely omitted for archetype: ${archetype ?? 'default'}`
    )
    assert.equal(
      groupTitles.includes('Children & Admissions'),
      false,
      `Children & Admissions should be completely omitted for archetype: ${archetype ?? 'default'}`
    )

    assert.deepEqual(
      groupTitles,
      ['Overview', 'Communication', 'Campus Management', 'Finance', 'Administration'],
      `Only expected groups should remain visible for archetype: ${archetype ?? 'default'}`
    )

    for (const group of filteredGroups) {
      assert.ok(group.links.length > 0, `Group ${group.groupTitle} must not be empty`)
    }
  }
})

