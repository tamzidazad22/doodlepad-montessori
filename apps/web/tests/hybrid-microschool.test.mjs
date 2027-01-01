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
  assert.equal(p.daily_care, false)
  assert.equal('gradebook' in p, false, 'the gradebook was removed')
  assert.equal('portfolios' in p, false, 'mastery portfolios were removed')
  for (const key of ['curriculum', 'health_safety', 'attendance', 'scheduling', 'billing', 'vouchers_esa', 'communication', 'forms']) {
    assert.equal(p[key], true, key)
  }
  assert.equal(m.ARCHETYPE_LABELS.hybrid_microschool.name, 'Hybrid Microschool')
})

test('detectArchetype round-trips hybrid and does not confuse it with microschool', () => {
  assert.equal(m.detectArchetype(m.ARCHETYPE_PRESETS.hybrid_microschool), 'hybrid_microschool')
  assert.equal(m.detectArchetype(m.ARCHETYPE_PRESETS.microschool), 'microschool')
  // A record written before the gradebook was removed still carries gradebook: true and stays hybrid.
  const legacyHybrid = {
    portfolios: true, curriculum: true, gradebook: true, daily_care: false, health_safety: true, attendance: true,
    scheduling: true, billing: true, vouchers_esa: true, feed: false, communication: true, forms: true,
  }
  assert.equal(m.detectArchetype(legacyHybrid), 'hybrid_microschool')
  assert.equal(m.detectArchetype({ ...legacyHybrid, gradebook: false }), 'microschool')
  assert.equal(m.normalizeModuleVisibility(legacyHybrid).school_model, 'hybrid_microschool')
  assert.equal(m.preserveSchoolModel(undefined, legacyHybrid).school_model, 'hybrid_microschool')
  const n = m.normalizeModuleVisibility({ ...m.ARCHETYPE_PRESETS.hybrid_microschool })
  assert.equal(n.school_model, 'hybrid_microschool')
  assert.equal(m.preserveSchoolModel(n, n).school_model, 'hybrid_microschool')
  // Without the gradebook the two presets carry the same features, so only school_model tells them apart.
  const modelLess = { ...m.ARCHETYPE_PRESETS.hybrid_microschool }
  delete modelLess.school_model
  assert.equal(m.detectArchetype(modelLess), 'microschool')
})

test('hybrid taxonomy vocabulary', () => {
  const v = tax.getArchetypeVocabulary('hybrid_microschool')
  assert.equal(v.learnerSingular, 'Student')
  assert.equal(v.learnerPlural, 'Students')
  assert.equal(v.educatorSingular, 'Teacher')
  assert.equal(v.educatorPlural, 'Teachers')
  assert.equal(v.classGroupSingular, 'Class')
  assert.equal(v.classGroupPlural, 'Classes')
  assert.equal(v.calendarUnit, 'Schedule')
  assert.equal(v.assessment, 'Progress Notes')
  assert.ok(v.pillLabel && v.badgeLabel && v.badgeDescription)
  const t = tax.getArchetypeTaxonomy('hybrid_microschool')
  assert.equal(t.assessmentLabel, 'Progress Notes')
  assert.equal(t.scheduleLabel, 'Schedule')
  assert.equal(tax.getArchetypeTelemetryCards('hybrid_microschool').length, 4)
  assert.ok(tax.getArchetypeQuickActions('hybrid_microschool').length > 0)
})

test('hybrid navigation matches microschool now that the gradebook is gone', () => {
  const links = nav.primaryNavigation('operator', 'hybrid_microschool').flatMap((g) => g.links)
  for (const removed of ['/gradebook', '/learning-progress', '/sessions']) {
    assert.ok(!links.some((l) => l.href === removed), `${removed} must not appear for hybrid`)
  }
  assert.deepEqual(
    links.map((l) => l.href),
    nav.primaryNavigation('operator', 'microschool').flatMap((g) => g.links).map((l) => l.href),
  )
  const teacher = nav.primaryNavigation('teacher_guide', 'hybrid_microschool').flatMap((g) => g.links)
  assert.ok(!teacher.some((l) => l.href === '/gradebook'))
})

test('hybrid type is offered in settings and setup pickers, never in the Montessori admin Create School form', () => {
  for (const rel of ['src/components/SetupSchool.tsx', 'src/app/(dashboard)/settings/SettingsClient.tsx']) {
    const src = fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8')
    assert.ok(src.includes('hybrid_microschool'), rel)
    assert.ok(src.includes('Hybrid'), rel)
  }
  const admin = fs.readFileSync(fileURLToPath(new URL('../src/app/admin/schools/page.tsx', import.meta.url)), 'utf8')
  assert.ok(!admin.includes('hybrid_microschool'), 'admin Create School has no archetype picker')
})
