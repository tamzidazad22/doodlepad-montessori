import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import { loadTypescript } from './helpers/load-typescript.mjs'

const load = (rel) => loadTypescript(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)))
const m = load('lib/modules.ts')
const tax = load('lib/archetype-taxonomy.ts')
const nav = loadTypescript(fileURLToPath(new URL('../src/lib/navigation.ts', import.meta.url)), {
  './auth/roles': load('lib/auth/roles.ts'),
})

test('hybrid_microschool is a valid archetype with the expected preset', () => {
  assert.equal(m.isSchoolArchetype('hybrid_microschool'), true)
  assert.equal(m.isSchoolArchetype('hybrid'), false)
  const p = m.ARCHETYPE_PRESETS.hybrid_microschool
  assert.equal(p.school_model, 'hybrid_microschool')
  assert.equal(p.gradebook, true)
  assert.equal(p.daily_care, false)
  for (const key of ['portfolios', 'curriculum', 'health_safety', 'attendance', 'scheduling', 'billing', 'vouchers_esa', 'communication', 'forms']) {
    assert.equal(p[key], true, key)
  }
  assert.equal(m.ARCHETYPE_LABELS.hybrid_microschool.name, 'Hybrid Microschool')
})

test('detectArchetype round-trips hybrid and does not confuse it with microschool', () => {
  assert.equal(m.detectArchetype(m.ARCHETYPE_PRESETS.hybrid_microschool), 'hybrid_microschool')
  assert.equal(m.detectArchetype(m.ARCHETYPE_PRESETS.microschool), 'microschool')
  const { school_model, ...legacyHybrid } = m.ARCHETYPE_PRESETS.hybrid_microschool
  assert.equal(m.detectArchetype(legacyHybrid), 'hybrid_microschool')
  const { school_model: _s, ...legacyMicro } = m.ARCHETYPE_PRESETS.microschool
  assert.equal(m.detectArchetype(legacyMicro), 'microschool')
  const n = m.normalizeModuleVisibility({ ...m.ARCHETYPE_PRESETS.hybrid_microschool })
  assert.equal(n.school_model, 'hybrid_microschool')
  assert.equal(m.preserveSchoolModel(n, n).school_model, 'hybrid_microschool')
})

test('hybrid taxonomy vocabulary', () => {
  const v = tax.getArchetypeVocabulary('hybrid_microschool')
  assert.equal(v.learnerSingular, 'Student')
  assert.equal(v.learnerPlural, 'Students')
  assert.equal(v.educatorSingular, 'Teacher')
  assert.equal(v.educatorPlural, 'Teachers')
  assert.equal(v.classGroupSingular, 'Class')
  assert.equal(v.classGroupPlural, 'Classes')
  assert.equal(v.calendarUnit, 'Weekly Schedule')
  assert.equal(v.assessment, 'Mastery & Gradebook')
  assert.ok(v.pillLabel && v.badgeLabel && v.badgeDescription)
  const t = tax.getArchetypeTaxonomy('hybrid_microschool')
  assert.equal(t.assessmentLabel, 'Mastery & Gradebook')
  assert.equal(t.scheduleLabel, 'Weekly Schedule')
  assert.equal(tax.getArchetypeTelemetryCards('hybrid_microschool').length, 4)
  assert.ok(tax.getArchetypeQuickActions('hybrid_microschool').length > 0)
})

test('hybrid navigation reaches gradebook and gates modules', () => {
  const groups = nav.primaryNavigation('operator', 'hybrid_microschool')
  const links = groups.flatMap((g) => g.links)
  const gradebook = links.find((l) => l.href === '/gradebook')
  assert.ok(gradebook, 'hybrid has /gradebook link')
  assert.equal(gradebook.label, 'Gradebook')
  assert.ok(!links.some((l) => l.href === '/learning-progress'), '/learning-progress must not appear for hybrid')
  assert.ok(links.some((l) => l.label === 'Weekly Schedule'))

  const portfoliosOff = { ...m.ARCHETYPE_PRESETS.hybrid_microschool, portfolios: false }
  const kept = nav.filterNavigationByModules(groups, portfoliosOff).flatMap((g) => g.links)
  assert.ok(kept.some((l) => l.href === '/gradebook'), 'gradebook keeps gradebook link reachable when portfolios off')
  const bothOff = { ...portfoliosOff, gradebook: false }
  const pruned = nav.filterNavigationByModules(groups, bothOff).flatMap((g) => g.links)
  assert.ok(!pruned.some((l) => l.href === '/gradebook'), 'gradebook link pruned when both off')

  const micro = nav.primaryNavigation('operator', 'microschool').flatMap((g) => g.links)
  assert.equal(micro.find((l) => l.href === '/learning-progress').label, 'Progress Reports')
  assert.ok(!micro.some((l) => l.href === '/gradebook'), 'microschool has no /gradebook link')
})

test('hybrid type is offered in admin, settings and setup pickers', () => {
  for (const rel of ['src/app/admin/schools/page.tsx', 'src/components/SetupSchool.tsx', 'src/app/(dashboard)/settings/SettingsClient.tsx']) {
    const src = fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8')
    assert.ok(src.includes('hybrid_microschool'), rel)
    assert.ok(src.includes('Hybrid'), rel)
  }
})
