import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')

const taxonomyPath = fileURLToPath(new URL('../src/lib/archetype-taxonomy.ts', import.meta.url))
const navigationPath = fileURLToPath(new URL('../src/lib/navigation.ts', import.meta.url))
const modulesPath = fileURLToPath(new URL('../src/lib/modules.ts', import.meta.url))

const tax = loadTypescript(taxonomyPath)
const nav = loadTypescript(navigationPath)
const mod = loadTypescript(modulesPath)

test('getArchetypeVocabulary returns correct vocabulary per archetype', () => {
  // 1. Microschool
  const microVocab = tax.getArchetypeVocabulary('microschool')
  assert.equal(microVocab.learnerSingular, 'Learner')
  assert.equal(microVocab.learnerPlural, 'Learners')
  assert.equal(microVocab.educatorSingular, 'Guide')
  assert.equal(microVocab.educatorPlural, 'Guides')
  assert.equal(microVocab.classGroupSingular, 'Class')
  assert.equal(microVocab.classGroupPlural, 'Classes')
  assert.equal(microVocab.calendarUnit, 'Schedule')
  assert.equal(microVocab.assessment, 'Living Portfolios')
  assert.equal(microVocab.badgeLabel, '🎒 Microschool')
  assert.equal(microVocab.badgeDescription, 'Inquiry-led learning, living portfolios, guides & ESA vouchers')
  assert.equal(microVocab.pillLabel, '🎒 Microschool')

  // 2. Childcare
  const childVocab = tax.getArchetypeVocabulary('childcare')
  assert.equal(childVocab.learnerSingular, 'Child')
  assert.equal(childVocab.learnerPlural, 'Children')
  assert.equal(childVocab.educatorSingular, 'Caregiver')
  assert.equal(childVocab.educatorPlural, 'Caregivers')
  assert.equal(childVocab.classGroupSingular, 'Room')
  assert.equal(childVocab.classGroupPlural, 'Rooms')
  assert.equal(childVocab.calendarUnit, 'Daily Routine')
  assert.equal(childVocab.assessment, 'Daily Care & Milestones')
  assert.equal(childVocab.badgeLabel, '🧸 Early Childhood & Care')
  assert.equal(childVocab.badgeDescription, 'Caregiver ratios, check-in kiosk, daily care logs & family feed')
  assert.equal(childVocab.pillLabel, '🧸 Childcare')

  // 3. Elementary
  const elemVocab = tax.getArchetypeVocabulary('elementary')
  assert.equal(elemVocab.learnerSingular, 'Student')
  assert.equal(elemVocab.learnerPlural, 'Students')
  assert.equal(elemVocab.educatorSingular, 'Teacher')
  assert.equal(elemVocab.educatorPlural, 'Teachers')
  assert.equal(elemVocab.classGroupSingular, 'Classroom')
  assert.equal(elemVocab.classGroupPlural, 'Classrooms')
  assert.equal(elemVocab.calendarUnit, 'Bell Schedule')
  assert.equal(elemVocab.assessment, 'Student Progress')
  assert.equal(elemVocab.badgeLabel, '🏫 Elementary Academy')
  assert.equal(elemVocab.badgeDescription, 'Grade levels, curriculum units, student progress & period attendance')
  assert.equal(elemVocab.pillLabel, '🏫 Elementary')

  // 4. Custom
  const customVocab = tax.getArchetypeVocabulary('custom')
  assert.equal(customVocab.learnerSingular, 'Student')
  assert.equal(customVocab.learnerPlural, 'Students')
  assert.equal(customVocab.educatorSingular, 'Staff')
  assert.equal(customVocab.educatorPlural, 'Staff')
  assert.equal(customVocab.classGroupSingular, 'Class')
  assert.equal(customVocab.classGroupPlural, 'Classes')
  assert.equal(customVocab.calendarUnit, 'Schedule')
  assert.equal(customVocab.assessment, 'Academic Progress')
  assert.equal(customVocab.badgeLabel, '🧩 Custom Stack')
  assert.equal(customVocab.badgeDescription, 'Tailored modular configuration')
  assert.equal(customVocab.pillLabel, '🧩 Custom')

  // 5. Fallback for null / undefined / unknown
  assert.deepEqual(tax.getArchetypeVocabulary(null), customVocab)
  assert.deepEqual(tax.getArchetypeVocabulary(undefined), customVocab)
  assert.deepEqual(tax.getArchetypeVocabulary('nonexistent'), customVocab)
})

test('getArchetypePillLabel returns concise archetype pills', () => {
  assert.equal(tax.getArchetypePillLabel('microschool'), '🎒 Microschool')
  assert.equal(tax.getArchetypePillLabel('childcare'), '🧸 Childcare')
  assert.equal(tax.getArchetypePillLabel('elementary'), '🏫 Elementary')
  assert.equal(tax.getArchetypePillLabel('custom'), '🧩 Custom')
  assert.equal(tax.getArchetypePillLabel(null), '🧩 Custom')
})

test('operator primaryNavigation adapts structure and labels for childcare archetype', () => {
  const groups = nav.primaryNavigation('operator', 'childcare')
  assert.deepEqual(
    groups.map((g) => g.groupTitle),
    [
      'Care & Kiosk',
      'Learning & Routines',
      'Enrollment & Admissions',
      'Children & Families',
      'Care Center Operations',
      'Administration',
    ],
  )

  const group1 = groups[0]
  assert.equal(group1.groupTitle, 'Care & Kiosk')
  assert.deepEqual(
    group1.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Home', href: '/dashboard', module: undefined },
      { label: 'Attendance & Kiosk', href: '/attendance', module: 'attendance' },
      { label: 'Room Log', href: '/classes/room-log', module: 'daily_care' },
    ],
  )

  const group2 = groups[1]
  assert.equal(group2.groupTitle, 'Learning & Routines')
  assert.deepEqual(
    group2.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Learning Plans', href: '/curriculum', module: 'curriculum' },
      { label: 'Progress', href: '/learning-progress', module: 'portfolios' },
      { label: 'Rooms', href: '/classes', module: 'scheduling' },
      { label: 'Room Schedule', href: '/sessions', module: 'scheduling' },
    ],
  )

  assert.deepEqual(
    groups[2].links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Admissions Pipeline', href: '/enrolment', module: undefined },
      { label: 'Admissions & Forms', href: '/forms', module: 'forms' },
    ],
  )

  const group3 = groups[3]
  assert.equal(group3.groupTitle, 'Children & Families')
  assert.deepEqual(
    group3.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Families', href: '/families', module: undefined },
      { label: 'Children', href: '/students', module: undefined },
      { label: 'Messages & Announcements', href: '/parents', module: 'communication' },
    ],
  )

  const group5 = groups[4]
  assert.equal(group5.groupTitle, 'Care Center Operations')
  assert.deepEqual(
    group5.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Tuition & Billing', href: '/billing', module: 'billing' },
      { label: 'Caregivers', href: '/staff', module: undefined },
      { label: 'Payroll', href: '/payroll', module: undefined },
    ],
  )

  const group6 = groups[5]
  assert.equal(group6.groupTitle, 'Administration')
  assert.deepEqual(
    group6.links.map((l) => ({ label: l.label, href: l.href })),
    [
      { label: 'Settings', href: '/settings' },
      { label: 'Roles', href: '/roles' },
    ],
  )
})

test('operator primaryNavigation adapts structure and labels for microschool archetype', () => {
  const groups = nav.primaryNavigation('operator', 'microschool')
  assert.deepEqual(
    groups.map((g) => g.groupTitle),
    [
      'School Operations',
      'Inquiry & Mastery',
      'Enrollment & Admissions',
      'Learners & Families',
      'Tuition & ESAs',
      'Guides & Payroll',
      'Administration',
    ],
  )

  const group1 = groups[0]
  assert.equal(group1.groupTitle, 'School Operations')
  assert.deepEqual(
    group1.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Home', href: '/dashboard', module: undefined },
      { label: 'Attendance', href: '/attendance', module: 'attendance' },
      { label: 'Schedule', href: '/sessions', module: 'scheduling' },
      { label: 'Daily Activity Log', href: '/classes/room-log', module: 'daily_care' },
    ],
  )

  const group2 = groups[1]
  assert.equal(group2.groupTitle, 'Inquiry & Mastery')
  assert.deepEqual(
    group2.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Living Portfolios', href: '/learning-progress', module: 'portfolios' },
      { label: 'Curriculum & Quests', href: '/curriculum', module: 'curriculum' },
      { label: 'Classes', href: '/classes', module: 'scheduling' },
    ],
  )

  assert.deepEqual(
    groups[2].links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Admissions Pipeline', href: '/enrolment', module: undefined },
      { label: 'Admissions & Forms', href: '/forms', module: 'forms' },
    ],
  )

  const group3 = groups[3]
  assert.equal(group3.groupTitle, 'Learners & Families')
  assert.deepEqual(
    group3.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Families', href: '/families', module: undefined },
      { label: 'Learners', href: '/students', module: undefined },
      { label: 'Messages & Announcements', href: '/parents', module: 'communication' },
    ],
  )

  const group4 = groups[4]
  assert.equal(group4.groupTitle, 'Tuition & ESAs')
  assert.deepEqual(
    group4.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Invoicing & Billing', href: '/billing', module: 'billing' },
    ],
  )

  const group5 = groups[5]
  assert.equal(group5.groupTitle, 'Guides & Payroll')
  assert.deepEqual(
    group5.links.map((l) => ({ label: l.label, href: l.href })),
    [
      { label: 'Guides & Staff', href: '/staff' },
      { label: 'Payroll', href: '/payroll' },
    ],
  )

  const group6 = groups[6]
  assert.equal(group6.groupTitle, 'Administration')
  assert.deepEqual(
    group6.links.map((l) => ({ label: l.label, href: l.href })),
    [
      { label: 'Settings', href: '/settings' },
      { label: 'Roles', href: '/roles' },
    ],
  )
})

test('operator primaryNavigation adapts structure and labels for elementary archetype', () => {
  const groups = nav.primaryNavigation('operator', 'elementary')
  assert.deepEqual(
    groups.map((g) => g.groupTitle),
    [
      'School Operations',
      'Academics & Standards',
      'Enrollment & Admissions',
      'Students & Records',
      'Tuition & Finance',
      'Faculty & Payroll',
      'Administration',
    ],
  )

  const group1 = groups[0]
  assert.equal(group1.groupTitle, 'School Operations')
  assert.deepEqual(
    group1.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Home', href: '/dashboard', module: undefined },
      { label: 'Period Attendance', href: '/attendance', module: 'attendance' },
      { label: 'Bell Schedule', href: '/sessions', module: 'scheduling' },
      { label: 'Student Activity Log', href: '/classes/room-log', module: 'daily_care' },
    ],
  )

  const group2 = groups[1]
  assert.equal(group2.groupTitle, 'Academics & Standards')
  assert.deepEqual(
    group2.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Curriculum & Units', href: '/curriculum', module: 'curriculum' },
      { label: 'Student Progress', href: '/learning-progress', module: 'gradebook' },
      { label: 'Classrooms', href: '/classes', module: 'scheduling' },
    ],
  )

  assert.deepEqual(
    groups[2].links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Admissions Pipeline', href: '/enrolment', module: undefined },
      { label: 'Admissions & Forms', href: '/forms', module: 'forms' },
    ],
  )

  const group3 = groups[3]
  assert.equal(group3.groupTitle, 'Students & Records')
  assert.deepEqual(
    group3.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Families', href: '/families', module: undefined },
      { label: 'Students', href: '/students', module: undefined },
      { label: 'Messages & Announcements', href: '/parents', module: 'communication' },
    ],
  )

  const group4 = groups[4]
  assert.equal(group4.groupTitle, 'Tuition & Finance')
  assert.deepEqual(
    group4.links.map((l) => ({ label: l.label, href: l.href, module: l.module })),
    [
      { label: 'Invoicing & Billing', href: '/billing', module: 'billing' },
    ],
  )

  const group5 = groups[5]
  assert.equal(group5.groupTitle, 'Faculty & Payroll')
  assert.deepEqual(
    group5.links.map((l) => ({ label: l.label, href: l.href })),
    [
      { label: 'Teachers & Faculty', href: '/staff' },
      { label: 'Payroll', href: '/payroll' },
    ],
  )

  const group6 = groups[6]
  assert.equal(group6.groupTitle, 'Administration')
  assert.deepEqual(
    group6.links.map((l) => ({ label: l.label, href: l.href })),
    [
      { label: 'Settings', href: '/settings' },
      { label: 'Roles', href: '/roles' },
    ],
  )
})

test('primaryNavigation fallback maintains default 5 groups when archetype is omitted or custom', () => {
  const groupsWithoutArch = nav.primaryNavigation('operator')
  const groupsWithCustom = nav.primaryNavigation('operator', 'custom')

  assert.deepEqual(
    groupsWithoutArch.map((g) => g.groupTitle),
    ['Daily Operations', 'Enrollment & Admissions', 'Students & Families', 'Academics', 'Finances & Admin'],
  )
  assert.deepEqual(
    groupsWithCustom.map((g) => g.groupTitle),
    ['Daily Operations', 'Enrollment & Admissions', 'Students & Families', 'Academics', 'Finances & Admin'],
  )
})

test('filterNavigationByModules respects archetype preset module toggles', () => {
  const microPreset = mod.ARCHETYPE_PRESETS.microschool
  const microGroups = nav.filterNavigationByModules(
    nav.primaryNavigation('operator', 'microschool'),
    microPreset,
    'microschool',
  )
  // Living Portfolios and Curriculum are present
  const flatLabels = microGroups.flatMap((g) => g.links.map((l) => l.label))
  assert.ok(flatLabels.includes('Living Portfolios'))
  assert.ok(flatLabels.includes('Curriculum & Quests'))
  assert.ok(flatLabels.includes('Schedule'))

  // Childcare has feed, daily care, but no curriculum or portfolios
  const childPreset = mod.ARCHETYPE_PRESETS.childcare
  const childGroups = nav.filterNavigationByModules(
    nav.primaryNavigation('operator', 'childcare'),
    childPreset,
    'childcare',
  )
  const childLabels = childGroups.flatMap((g) => g.links.map((l) => l.label))
  assert.ok(childLabels.includes('Attendance & Kiosk'))
  assert.ok(childLabels.includes('Room Log'))
  assert.ok(!childLabels.includes('Daily Moments'))
  const caregiverLinks = nav.filterNavigationByModules(nav.primaryNavigation('teacher_guide', 'childcare'), childPreset)
    .flatMap((group) => group.links)
  assert.ok(caregiverLinks.some((link) => link.href === '/classes/room-log'))
  assert.ok(!caregiverLinks.some((link) => link.href === '/sessions'))
  assert.ok(childLabels.includes('Caregivers'))
  assert.ok(!childLabels.includes('Living Portfolios'))
  assert.ok(!childLabels.includes('Curriculum & Quests'))
})

test('getArchetypeTaxonomy, telemetry cards, and quick actions work properly', () => {
  const taxonomy = tax.getArchetypeTaxonomy('microschool')
  assert.equal(taxonomy.modelEmoji, '🎒')
  assert.equal(taxonomy.modelLabel, 'Microschool')
  assert.equal(taxonomy.learnerLabel, 'Learner')
  assert.equal(taxonomy.learnersLabel, 'Learners')
  assert.equal(taxonomy.teacherLabel, 'Guide')
  assert.equal(taxonomy.teachersLabel, 'Guides')
  assert.equal(taxonomy.groupLabel, 'Class')
  assert.equal(taxonomy.groupsLabel, 'Classes')
  assert.equal(taxonomy.scheduleLabel, 'Schedule')
  assert.equal(taxonomy.assessmentLabel, 'Living Portfolios')
  assert.ok(taxonomy.telemetry.card1.title.includes('Learners'))

  const cards = tax.getArchetypeTelemetryCards('childcare')
  assert.ok(cards.length > 0)
  assert.ok(cards.some((c) => c.id === 'presence' && c.title === 'Children in Care'))
  assert.ok(cards.some((c) => c.id === 'staff' && c.title === 'Caregivers on Shift'))

  const allActions = tax.getArchetypeQuickActions('microschool')
  assert.ok(allActions.length > 0)
  assert.ok(allActions.some((a) => a.id === 'portfolios'))

  // With module filtering
  const filteredActions = tax.getArchetypeQuickActions('microschool', {
    portfolios: false,
    scheduling: false,
  })
  assert.ok(!filteredActions.some((a) => a.id === 'portfolios'))
  assert.ok(!filteredActions.some((a) => a.id === 'calendar'))
  assert.ok(filteredActions.some((a) => a.id === 'guides'))
})

test('Dashboard page integrates archetype model pill, dynamic telemetry, and vocabulary', () => {
  const dashboardContent = readSource('src/app/(dashboard)/dashboard/page.tsx')

  // Header model badge
  assert.ok(!dashboardContent.includes('taxonomy.modelLabel'), 'Header no longer repeats the sidebar school-type pill')
  assert.ok(dashboardContent.includes('Change school type'), 'Header includes plain school-type link')
  assert.ok(dashboardContent.includes('href="/settings"'), 'Links to /settings')

  // Telemetry cards
  assert.ok(dashboardContent.includes('taxonomy.telemetry.card1.title'), 'Card 1 uses taxonomy title')
  assert.ok(dashboardContent.includes('taxonomy.telemetry.card2.title'), 'Card 2 uses taxonomy title')
  assert.ok(dashboardContent.includes('taxonomy.telemetry.card4.title'), 'Card 4 uses taxonomy title')

  assert.ok(!dashboardContent.includes('Ratio Compliant'), 'Does not infer compliance from staff counts')
  assert.ok(dashboardContent.includes('Caregivers clocked in'), 'Shows factual childcare staffing')
  assert.ok(dashboardContent.includes('Children on site'), 'Shows factual childcare attendance')

  // Quick actions
  assert.ok(
    dashboardContent.includes('getArchetypeQuickActions(archetype, v)'),
    'Quick actions adapted by archetype and visibility',
  )

  // Today Rhythm vocabulary
  assert.ok(dashboardContent.includes('taxonomy.groupLabel'), 'Rhythm uses dynamic group label')
  assert.ok(dashboardContent.includes('taxonomy.scheduleLabel'), 'Rhythm uses dynamic schedule label')
})

test('Settings explains the effects of switching models and individual features', () => {
  const settingsContent = readSource('src/app/(dashboard)/settings/SettingsClient.tsx')
  assert.ok(settingsContent.includes('Choosing a school model loads its default features'))
  assert.ok(settingsContent.includes('Feature changes keep your school model and its terminology'))
  assert.ok(settingsContent.includes('Restore model defaults'))
})
