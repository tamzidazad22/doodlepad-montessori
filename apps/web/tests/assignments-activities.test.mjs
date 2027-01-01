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
// 1-3. Assignments were removed in Phase 0: no submodule, navigation entry or teacher route remains.
// The tables stay (no migrations in Phase 0), so the schema checks below still apply.
// -----------------------------------------------------------------------------
test('curriculum.assignments is no longer a submodule', () => {
  assert.equal(modules.SUBMODULE_DEFINITIONS.some((s) => s.key === 'curriculum.assignments'), false)
  assert.equal(modules.LEGACY_MODULE_SUBMODULES.curriculum.includes('curriculum.assignments'), false)
  // A stored legacy flag is accepted and dropped.
  assert.equal('curriculum.assignments' in modules.normalizeModuleVisibility({ 'curriculum.assignments': true }), false)
})

test('no role or archetype navigation links to /assignments', () => {
  for (const role of ['operator', 'teacher_guide', 'parent']) {
    for (const archetype of ['microschool', 'hybrid_microschool', 'elementary', 'childcare', 'custom', undefined]) {
      const hrefs = nav.primaryNavigation(role, archetype).flatMap((g) => g.links.map((l) => l.href))
      assert.ok(!hrefs.some((h) => h.startsWith('/assignments')), `${role}/${archetype}`)
    }
  }
})

test('teacher_guide and parent can no longer open /assignments', () => {
  assert.equal(roles.canAccessPath('teacher_guide', '/assignments'), false)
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
