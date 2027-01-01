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
  assert.equal(microVocab.learnerSingular, 'Student')
  assert.equal(microVocab.learnerPlural, 'Students')
  assert.equal(microVocab.educatorSingular, 'Guide')
  assert.equal(microVocab.educatorPlural, 'Guides')
  assert.equal(microVocab.classGroupSingular, 'Class')
  assert.equal(microVocab.classGroupPlural, 'Classes')
  assert.equal(microVocab.calendarUnit, 'Schedule')
  assert.equal(microVocab.assessment, 'Progress Reports')
  assert.equal(microVocab.badgeLabel, '🎒 Microschool')
  assert.equal(microVocab.badgeDescription, 'Mixed-age classes, guides, family communication & tuition billing')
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
  assert.equal(elemVocab.badgeDescription, 'Age groups, classrooms, family newsletters & daily attendance')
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
  assert.equal(tax.getArchetypePillLabel('hybrid_microschool'), '🌐 Hybrid')
  assert.equal(tax.getArchetypePillLabel('childcare'), '🧸 Childcare')
  assert.equal(tax.getArchetypePillLabel('elementary'), '🏫 Elementary')
  assert.equal(tax.getArchetypePillLabel('custom'), '🧩 Custom')
  assert.equal(tax.getArchetypePillLabel(null), '🧩 Custom')
})

const COMMUNICATION_LINKS = [
  { label: 'Messages', href: '/parents', module: 'communication', icon: 'messages' },
  { label: 'Announcements', href: '/parents?tab=announcements', module: 'communication', icon: 'announcements' },
  { label: 'Newsletters & Outreach', href: '/newsletters', module: 'communication', icon: 'newsletters' },
]
const FINANCE_LINKS = [
  { label: 'Tuition & Invoices', href: '/billing' },
  { label: 'Timesheets', href: '/staff?tab=timesheets' },
  { label: 'Payroll', href: '/payroll' },
]
const ADMIN_LINKS = [
  { label: 'Staff Directory', href: '/staff' },
  { label: 'Settings', href: '/settings' },
  { label: 'Roles', href: '/roles' },
  { label: 'Policy Consents', href: '/policy-consents' },
]
const pick = (links, keys) => links.map((l) => Object.fromEntries(keys.map((k) => [k, l[k]])))

function assertOperatorNav(archetype, { learners, classesLabel, learning }) {
  const groups = nav.primaryNavigation('operator', archetype)
  assert.deepEqual(
    groups.map((g) => g.groupTitle),
    ['Overview', 'Communication', `${learners} & Admissions`, 'Classrooms & Learning', 'Finance', 'Administration'],
  )
  assert.deepEqual(groups[0].links.map((l) => l.label), ['Dashboard', 'Profile'])
  assert.deepEqual(pick(groups[1].links, ['label', 'href', 'module', 'icon']), COMMUNICATION_LINKS)
  assert.deepEqual(pick(groups[2].links, ['label', 'href', 'module']), [
    { label: 'Families', href: '/families', module: undefined },
    { label: learners, href: '/students', module: undefined },
    { label: 'Enrollment', href: '/enrolment', module: 'admissions' },
    { label: 'Forms', href: '/forms', module: 'forms' },
  ])
  assert.deepEqual(pick(groups[3].links, ['label', 'href', 'module', 'submodule']), [
    { label: classesLabel, href: '/classes', module: 'scheduling', submodule: 'classes.rosters_cohorts' },
    { label: 'Montessori Records', href: '/montessori', module: 'curriculum', submodule: 'curriculum.montessori' },
    { label: 'Daily Log & Attendance', href: '/attendance', module: 'attendance', submodule: 'attendance.daily_roster' },
    ...learning,
  ])
  assert.deepEqual(pick(groups[4].links, ['label', 'href']), FINANCE_LINKS)
  assert.deepEqual(pick(groups[5].links, ['label', 'href']), ADMIN_LINKS)
}

const PARENT_EDUCATION = { label: 'Parent Education', href: '/courses', module: 'curriculum', submodule: 'curriculum.parent_education' }

test('operator primaryNavigation adapts structure and labels for childcare archetype', () => {
  assertOperatorNav('childcare', { learners: 'Children', classesLabel: 'Rooms', learning: [] })
})

test('operator primaryNavigation adapts structure and labels for microschool archetype', () => {
  assertOperatorNav('microschool', { learners: 'Students', classesLabel: 'Classes', learning: [PARENT_EDUCATION] })
})

test('operator primaryNavigation adapts structure and labels for elementary archetype', () => {
  assertOperatorNav('elementary', { learners: 'Students', classesLabel: 'Classrooms', learning: [] })
})

test('primaryNavigation fallback maintains default groups when archetype is omitted or custom', () => {
  assertOperatorNav(undefined, { learners: 'Students', classesLabel: 'Classes', learning: [PARENT_EDUCATION] })
  assertOperatorNav('custom', { learners: 'Students', classesLabel: 'Classes', learning: [PARENT_EDUCATION] })
  assertOperatorNav('hybrid_microschool', { learners: 'Students', classesLabel: 'Classes', learning: [PARENT_EDUCATION] })
})

test('filterNavigationByModules respects archetype preset module toggles', () => {
  const microPreset = mod.ARCHETYPE_PRESETS.microschool
  const microLabels = nav.filterNavigationByModules(nav.primaryNavigation('operator', 'microschool'), microPreset, 'microschool')
    .flatMap((g) => g.links.map((l) => l.label))
  assert.ok(microLabels.includes('Classes'))
  assert.ok(microLabels.includes('Parent Education'))
  // Montessori records are opt-in for every preset.
  assert.ok(!microLabels.includes('Montessori Records'))
  const withMontessori = nav.filterNavigationByModules(
    nav.primaryNavigation('operator', 'microschool'),
    mod.normalizeModuleVisibility({ ...microPreset, curriculum: true, 'curriculum.montessori': true }),
  ).flatMap((g) => g.links.map((l) => l.href))
  assert.ok(withMontessori.includes('/montessori'))

  // Childcare has daily care but no parent education
  const childPreset = mod.ARCHETYPE_PRESETS.childcare
  const childLabels = nav.filterNavigationByModules(nav.primaryNavigation('operator', 'childcare'), childPreset, 'childcare')
    .flatMap((g) => g.links.map((l) => l.label))
  assert.ok(childLabels.includes('Daily Log & Attendance'))
  assert.ok(childLabels.includes('Rooms'))
  assert.ok(childLabels.includes('Staff Directory'))
  assert.ok(!childLabels.includes('Parent Education'))
  const caregiverLinks = nav.filterNavigationByModules(nav.primaryNavigation('teacher_guide', 'childcare'), childPreset)
    .flatMap((group) => group.links)
  assert.ok(caregiverLinks.some((link) => link.href === '/classes/room-log'))
})

test('getArchetypeTaxonomy, telemetry cards, and quick actions work properly', () => {
  const taxonomy = tax.getArchetypeTaxonomy('microschool')
  assert.equal(taxonomy.modelEmoji, '🎒')
  assert.equal(taxonomy.modelLabel, 'Microschool')
  assert.equal(taxonomy.learnerLabel, 'Student')
  assert.equal(taxonomy.learnersLabel, 'Students')
  assert.equal(taxonomy.teacherLabel, 'Guide')
  assert.equal(taxonomy.teachersLabel, 'Guides')
  assert.equal(taxonomy.groupLabel, 'Class')
  assert.equal(taxonomy.groupsLabel, 'Classes')
  assert.equal(taxonomy.scheduleLabel, 'Schedule')
  assert.equal(taxonomy.assessmentLabel, 'Progress Reports')
  assert.ok(taxonomy.telemetry.card1.title.includes('Students'))
  assert.equal(taxonomy.telemetry.card3.actionHref, '/montessori')

  const cards = tax.getArchetypeTelemetryCards('childcare')
  assert.ok(cards.length > 0)
  assert.ok(cards.some((c) => c.id === 'presence' && c.title === 'Children in Care'))
  assert.ok(cards.some((c) => c.id === 'staff' && c.title === 'Caregivers on Shift'))

  const allActions = tax.getArchetypeQuickActions('microschool')
  assert.deepEqual(allActions.map((a) => a.id), ['kiosk', 'roster', 'montessori', 'classes', 'guides'])

  // With module filtering
  const filteredActions = tax.getArchetypeQuickActions('microschool', {
    curriculum: false,
    scheduling: false,
  })
  assert.ok(!filteredActions.some((a) => a.id === 'montessori'))
  assert.ok(!filteredActions.some((a) => a.id === 'classes'))
  assert.ok(filteredActions.some((a) => a.id === 'guides'))
})

test('quick actions and telemetry only link to removed-feature-free routes', () => {
  const removed = /^\/(sessions|curriculum|gradebook|assignments|whiteboard|weekly-theme|programs|learning-progress|student-)/
  for (const archetype of ['microschool', 'hybrid_microschool', 'childcare', 'elementary', 'custom']) {
    for (const action of tax.getArchetypeQuickActions(archetype)) assert.ok(!removed.test(action.href), `${archetype}: ${action.href}`)
    for (const card of tax.getArchetypeTelemetryCards(archetype)) assert.ok(!removed.test(card.href), `${archetype}: ${card.href}`)
    const t = tax.getArchetypeTaxonomy(archetype).telemetry
    for (const card of [t.card1, t.card2, t.card3, t.card4]) assert.ok(!removed.test(card.actionHref), `${archetype}: ${card.actionHref}`)
  }
})

test('Dashboard page integrates archetype model pill, dynamic telemetry, and vocabulary', () => {
  const dashboardContent = readSource('src/app/(dashboard)/dashboard/page.tsx')

  // Header model badge
  assert.ok(!dashboardContent.includes('taxonomy.modelLabel'), 'Header no longer repeats the sidebar school-type pill')
  assert.ok(!dashboardContent.includes('Change school type'), 'Header does not include school-type change link')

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

  // The session-based "Today" rhythm was removed; the Montessori daily rhythm returns in Phase 2.
  assert.ok(!dashboardContent.includes('learning_sessions'), 'Dashboard no longer reads scheduled sessions')
})

test('Settings explains the effects of switching models and individual features', () => {
  const settingsContent = readSource('src/app/(dashboard)/settings/SettingsClient.tsx')
  assert.ok(settingsContent.includes('Choosing a school model loads its default features'))
  assert.ok(settingsContent.includes('Feature changes keep your school model and its terminology'))
  assert.ok(settingsContent.includes('Restore model defaults'))
})
