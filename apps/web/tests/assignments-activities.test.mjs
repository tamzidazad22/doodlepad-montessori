import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8')

const modules = loadTypescript(file('src/lib/modules.ts'))
const nav = loadTypescript(file('src/lib/navigation.ts'))
const roles = loadTypescript(file('src/lib/auth/roles.ts'))

// -----------------------------------------------------------------------------
// 1. Module Registration in src/lib/modules.ts
// -----------------------------------------------------------------------------
test('curriculum.assignments is registered in SUBMODULE_DEFINITIONS', () => {
  const def = modules.SUBMODULE_DEFINITIONS.find((s) => s.key === 'curriculum.assignments')
  assert.ok(def, 'curriculum.assignments definition must exist')
  assert.equal(def.module, 'curriculum_pedagogy')
  assert.equal(def.name, 'Assignments & Activities')
  assert.match(def.description, /Assignments/i)
})

test('curriculum.assignments is in LEGACY_MODULE_SUBMODULES under curriculum', () => {
  const subs = modules.LEGACY_MODULE_SUBMODULES.curriculum
  assert.ok(Array.isArray(subs))
  assert.ok(subs.includes('curriculum.assignments'))
})

// -----------------------------------------------------------------------------
// 2. Navigation Routing in src/lib/navigation.ts
// -----------------------------------------------------------------------------
test('navigationSection returns assignments for /assignments path', () => {
  assert.equal(nav.navigationSection('operator', '/assignments'), 'assignments')
  assert.equal(nav.navigationSection('teacher_guide', '/assignments'), 'assignments')
  assert.equal(nav.navigationSection('student', '/assignments'), 'assignments')
})

test('primaryNavigation includes /assignments for operator archetypes', () => {
  for (const archetype of ['microschool', 'hybrid_microschool', 'elementary', 'childcare', undefined]) {
    const groups = nav.primaryNavigation('operator', archetype)
    const learningGroup = groups.find((g) => g.groupTitle === 'Learning & Studios')
    assert.ok(learningGroup, `Learning & Studios group must exist for operator archetype ${archetype}`)
    const link = learningGroup.links.find((l) => l.href === '/assignments')
    assert.ok(link, `Assignments link must exist in operator navigation for ${archetype}`)
    assert.equal(link.label, 'Assignments')
    assert.equal(link.section, 'assignments')
    assert.equal(link.module, 'curriculum')
    assert.equal(link.submodule, 'curriculum.assignments')
  }
})

test('primaryNavigation includes /assignments for teacher_guide', () => {
  const groups = nav.primaryNavigation('teacher_guide')
  const links = groups.flatMap((g) => g.links)
  const link = links.find((l) => l.href === '/assignments')
  assert.ok(link, 'Assignments link must exist for teacher_guide')
  assert.equal(link.label, 'Assignments')
  assert.equal(link.section, 'assignments')
})

test('primaryNavigation includes /assignments for student', () => {
  const groups = nav.primaryNavigation('student')
  const links = groups.flatMap((g) => g.links)
  const link = links.find((l) => l.href === '/assignments')
  assert.ok(link, 'Assignments link must exist for student')
  assert.equal(link.label, 'Assignments')
  assert.equal(link.section, 'assignments')
})

test('filterNavigationByModules respects curriculum and curriculum.assignments visibility', () => {
  const groups = nav.primaryNavigation('operator', 'microschool')
  const hasLink = (vis) =>
    nav
      .filterNavigationByModules(groups, vis)
      .flatMap((g) => g.links)
      .some((l) => l.href === '/assignments')

  // When curriculum is active and assignments submodule is enabled
  assert.equal(hasLink({ curriculum: true, 'curriculum.assignments': true }), true)

  // When curriculum module is explicitly false
  assert.equal(hasLink({ curriculum: false }), false)

  // When curriculum is true but submodule is explicitly false
  assert.equal(hasLink({ curriculum: true, 'curriculum.assignments': false }), false)
})

// -----------------------------------------------------------------------------
// 3. Role Access in src/lib/auth/roles.ts
// -----------------------------------------------------------------------------
test('canAccessPath allows operator and teacher_guide to access /assignments', () => {
  assert.equal(roles.canAccessPath('operator', '/assignments'), true)
  assert.equal(roles.canAccessPath('super_admin', '/assignments'), true)
  assert.equal(roles.canAccessPath('admin', '/assignments'), true)
  assert.equal(roles.canAccessPath('teacher_guide', '/assignments'), true)
})

test('canAccessPath denies parent from accessing /assignments', () => {
  assert.equal(roles.canAccessPath('parent', '/assignments'), false)
})

// -----------------------------------------------------------------------------
// 4. Migration SQL schema in supabase/migrations/20261211_assignments_and_activities.sql
// -----------------------------------------------------------------------------
test('migration SQL file contains table definitions, upgrade columns, and check constraints', () => {
  const sql = read('../../supabase/migrations/20261211_assignments_and_activities.sql')
  // Table creation
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.assignments/)
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.assignment_submissions/)

  // Additive columns for schema upgrade
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS class_id/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS session_id/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS objectives/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS submission_types/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS grading_type/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS points/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS quiz_data/)

  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS submission_type/)
  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS attachments/)
  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS quiz_answers/)
  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS score/)
  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS mastery_rating/)
  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS revision_note/)

  // Security: RLS and service_role only
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/)
  assert.match(sql, /REVOKE ALL ON public\.assignments FROM anon, authenticated/)
  assert.match(sql, /GRANT ALL ON public\.assignments TO service_role/)
  assert.match(sql, /REVOKE ALL ON public\.assignment_submissions FROM anon, authenticated/)
  assert.match(sql, /GRANT ALL ON public\.assignment_submissions TO service_role/)
})

// -----------------------------------------------------------------------------
// 5. Teacher / operator access helpers
// -----------------------------------------------------------------------------
test('requireTeacherOrOperatorSchool is exported from src/lib/auth/operator.ts', () => {
  const operatorSrc = read('src/lib/auth/operator.ts')
  assert.match(operatorSrc, /export async function requireTeacherOrOperatorSchool/)
})

test('requireTeacherOrOperatorSchool handles teacher_guide role path', () => {
  const operatorSrc = read('src/lib/auth/operator.ts')
  assert.match(operatorSrc, /role === 'teacher_guide'/)
  assert.match(operatorSrc, /getTeacherWorkspace/)
  assert.match(operatorSrc, /isTeacher: true/)
})

test('requireTeacherOrOperatorSchool handles operator role path', () => {
  const operatorSrc = read('src/lib/auth/operator.ts')
  assert.match(operatorSrc, /isOperatorRole\(role\)/)
  assert.match(operatorSrc, /isOperator: true/)
})

test('requireTeacherOrOperatorSchool rejects non-teacher non-operator roles', () => {
  const operatorSrc = read('src/lib/auth/operator.ts')
  assert.match(operatorSrc, /Only teachers and school operators can do this/)
})
