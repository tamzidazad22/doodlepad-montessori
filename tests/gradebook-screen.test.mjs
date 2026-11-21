import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')
const g = loadTypescript(file('src/lib/gradebook.ts'))
const access = loadTypescript(file('src/lib/gradebook-access.ts'), { '@/lib/gradebook': g })
const grid = loadTypescript(file('src/lib/gradebook-grid.ts'), { '@/lib/gradebook': g })
const roles = loadTypescript(file('src/lib/auth/roles.ts'))
const guard = loadTypescript(file('src/lib/auth/route-guard.ts'), { './roles': roles })
const nav = loadTypescript(file('src/lib/navigation.ts'), { './auth/roles': roles })
const modules = loadTypescript(file('src/lib/modules.ts'))

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const CLASS_A = { id: id(1), name: 'Algebra', student_ids: [id(10), id(11)] }
const CLASS_B = { id: id(2), name: 'Biology', student_ids: [id(12)] }
const on = { gradebook: true }
const off = { gradebook: false }
const ctx = (role, vis = on, classes = [CLASS_A, CLASS_B]) => ({ role, moduleVisibility: vis, classes })

// ---- access rules ----------------------------------------------------------------------------

test('students, parents and unknown roles are refused with 403', () => {
  for (const role of ['student', 'parent', 'family', '', undefined]) {
    const r = access.authorizeGradebookClass(ctx(role), CLASS_A.id)
    assert.equal(r.ok, false, String(role))
    assert.equal(r.status, 403, String(role))
  }
})

test('the gradebook module flag gates every role, including operators', () => {
  for (const role of ['operator', 'teacher_guide']) {
    for (const vis of [off, {}, null, undefined, { gradebook: 'true' }]) {
      const r = access.authorizeGradebookClass({ role, moduleVisibility: vis, classes: [CLASS_A] }, CLASS_A.id)
      assert.equal(r.ok, false)
      assert.equal(r.status, 403)
      assert.match(r.error, /not turned on/)
    }
  }
})

test('operators and guides reach their classes when the module is on', () => {
  assert.equal(access.authorizeGradebookClass(ctx('operator'), CLASS_A.id).ok, true)
  assert.equal(access.authorizeGradebookClass(ctx('teacher_guide', on, [CLASS_A]), CLASS_A.id).klass.id, CLASS_A.id)
})

test('a teacher cannot reach a class they do not guide; an operator gets not found', () => {
  const teacher = access.authorizeGradebookClass(ctx('teacher_guide', on, [CLASS_A]), CLASS_B.id)
  assert.deepEqual([teacher.ok, teacher.status], [false, 403])
  const op = access.authorizeGradebookClass(ctx('operator', on, [CLASS_A]), CLASS_B.id)
  assert.deepEqual([op.ok, op.status], [false, 404])
})

test('a missing or malformed class id is a 400', () => {
  for (const bad of [undefined, null, '', 'abc', 5]) {
    assert.equal(access.authorizeGradebookClass(ctx('operator'), bad).status, 400)
  }
})

test('skill changes: teachers own class skills only, operators may change school-wide skills', () => {
  const teacher = ctx('teacher_guide', on, [CLASS_A])
  assert.equal(access.canManageSkill(teacher, { class_id: CLASS_A.id }).ok, true)
  assert.equal(access.canManageSkill(teacher, { class_id: CLASS_B.id }).status, 403)
  assert.equal(access.canManageSkill(teacher, { class_id: null }).status, 403)
  assert.equal(access.canManageSkill(ctx('operator'), { class_id: null }).ok, true)
  assert.equal(access.canManageSkill(ctx('operator', off), { class_id: CLASS_A.id }).status, 403)
  assert.equal(access.canManageSkill(ctx('student'), { class_id: CLASS_A.id }).status, 403)
})

// ---- request parsing -------------------------------------------------------------------------

const body = (over = {}) => ({ studentId: id(10), skillId: id(50), level: 3, ...over })

test('a valid new score parses with version 0 and no attempt', () => {
  const r = access.parseScoreRequest(body({ note: 'Nice work' }), CLASS_A)
  assert.equal(r.ok, true)
  assert.equal(r.value.version, 0)
  assert.equal(r.value.classId, CLASS_A.id)
  assert.equal(r.value.input.attempt, undefined)
  assert.equal(r.value.input.note, 'Nice work')
})

test('score levels outside 0 to 4 and non-integers are rejected', () => {
  for (const level of [-1, 5, 2.5, '3', null, undefined]) {
    const r = access.parseScoreRequest(body({ level }), CLASS_A)
    assert.equal(r.ok, false, String(level))
    assert.equal(r.status, 422)
  }
  for (const level of [0, 1, 2, 3, 4]) assert.equal(access.parseScoreRequest(body({ level }), CLASS_A).ok, true)
})

test('note over 2000 characters is rejected, 2000 is fine', () => {
  assert.equal(access.parseScoreRequest(body({ note: 'x'.repeat(2000) }), CLASS_A).ok, true)
  assert.equal(access.parseScoreRequest(body({ note: 'x'.repeat(2001) }), CLASS_A).ok, false)
})

test('editing an attempt needs the attempt and its current version', () => {
  const ok = access.parseScoreRequest(body({ attempt: 2, version: 3 }), CLASS_A)
  assert.equal(ok.ok, true)
  assert.deepEqual([ok.value.input.attempt, ok.value.version], [2, 3])
  for (const version of [undefined, 0, -1, 1.5, '2']) {
    const r = access.parseScoreRequest(body({ attempt: 2, version }), CLASS_A)
    assert.equal(r.ok, false, String(version))
    assert.equal(r.status, 409)
  }
  assert.equal(access.parseScoreRequest(body({ attempt: 0, version: 1 }), CLASS_A).ok, false)
})

test('the student must be on the class roster and ids must be uuids', () => {
  assert.equal(access.parseScoreRequest(body({ studentId: id(12) }), CLASS_A).ok, false)
  assert.equal(access.parseScoreRequest(body({ studentId: 'x' }), CLASS_A).ok, false)
  assert.equal(access.parseScoreRequest(body({ skillId: undefined }), CLASS_A).ok, false)
  assert.equal(access.parseScoreRequest(null, CLASS_A).ok, false)
})

test('a school id in the body never reaches the parsed request', () => {
  const r = access.parseScoreRequest(body({ school_id: id(99), schoolId: id(99) }), CLASS_A)
  assert.equal(r.ok, true)
  assert.equal(JSON.stringify(r.value).includes(id(99)), false)
})

test('skill requests trim names and enforce limits', () => {
  const ok = access.parseSkillRequest({ name: '  Add   fractions ', subject: ' Math ', description: ' d ' })
  assert.deepEqual({ ...ok.value }, { name: 'Add fractions', subject: 'Math', description: 'd' })
  assert.equal(access.parseSkillRequest({ name: '   ' }).ok, false)
  assert.equal(access.parseSkillRequest({ name: 'x'.repeat(161) }).ok, false)
  assert.equal(access.parseSkillRequest({ name: 'ok', subject: 'x'.repeat(81) }).ok, false)
  assert.equal(access.parseSkillRequest(undefined).ok, false)
})

// ---- route wiring (source level; Next route handlers cannot be imported here) -----------------

const routes = [
  'src/app/api/gradebook/route.ts',
  'src/app/api/gradebook/skills/route.ts',
  'src/app/api/gradebook/skills/sync/route.ts',
  'src/app/api/gradebook/scores/route.ts',
]

test('every gradebook route resolves the gated context first and never trusts a school id from the client', () => {
  for (const rel of routes) {
    const src = read(rel)
    assert.match(src, /await gradebookContext\(\)/, rel)
    assert.doesNotMatch(src, /school_id|schoolId\s*[:=]\s*(body|b)\b|body\.schoolId|searchParams\.get\('school/i, rel)
    // The gate runs before any body or query is read.
    assert.ok(src.indexOf('await gradebookContext()') < src.search(/readBody\(req\)|searchParams\./), rel)
  }
  const helper = read('src/lib/gradebook-route.ts')
  assert.match(helper, /authorizeGradebookAccess/)
  assert.match(helper, /module_visibility/)
})

test('routes expose the expected verbs', () => {
  assert.match(read(routes[0]), /export async function GET/)
  assert.match(read(routes[1]), /export async function POST/)
  assert.match(read(routes[1]), /export async function PATCH/)
  assert.match(read(routes[2]), /export async function POST/)
  assert.match(read(routes[3]), /export async function POST/)
  assert.match(read(routes[3]), /saveScore/)
})

// ---- route guard and navigation --------------------------------------------------------------

test('route guard: operators and teachers reach /gradebook, students and parents do not', () => {
  for (const p of ['/gradebook', '/gradebook/anything']) {
    assert.equal(guard.routeDecision(p, 'operator'), null)
    assert.equal(guard.routeDecision(p, 'teacher_guide'), null)
    assert.equal(guard.routeDecision(p, 'student'), '/student-home')
    assert.equal(guard.routeDecision(p, 'parent'), '/parents')
    assert.equal(guard.routeDecision(p, null), '/login')
  }
  assert.equal(guard.routeDecision('/gradebooks', 'teacher_guide'), '/teacher-home')
})

test('hybrid navigation shows Gradebook for operators and teachers when the module is on', () => {
  const hybrid = modules.ARCHETYPE_PRESETS.hybrid_microschool
  for (const role of ['operator', 'teacher_guide']) {
    const links = nav.filterNavigationByModules(nav.primaryNavigation(role, 'hybrid_microschool'), hybrid).flatMap((x) => x.links)
    const link = links.find((l) => l.href === '/gradebook')
    assert.ok(link, role)
    assert.equal(link.label, 'Gradebook')
    assert.equal(link.module, 'gradebook')
    assert.equal(link.section, 'gradebook')
    const hidden = nav.filterNavigationByModules(nav.primaryNavigation(role, 'hybrid_microschool'), { ...hybrid, gradebook: false }).flatMap((x) => x.links)
    assert.ok(!hidden.some((l) => l.href === '/gradebook'), `${role} hidden when module off`)
  }
})

test('other archetypes and roles do not get a Gradebook link', () => {
  for (const archetype of ['microschool', 'childcare', 'elementary', 'custom', undefined]) {
    for (const role of ['operator', 'teacher_guide']) {
      const links = nav.primaryNavigation(role, archetype).flatMap((x) => x.links)
      assert.ok(!links.some((l) => l.href === '/gradebook'), `${role}/${archetype}`)
    }
  }
  for (const role of ['student', 'parent'])
    assert.ok(!nav.primaryNavigation(role, 'hybrid_microschool').flatMap((x) => x.links).some((l) => l.href === '/gradebook'), role)
})

test('gradebook paths highlight the Gradebook nav section', () => {
  assert.equal(nav.navigationSection('operator', '/gradebook'), 'gradebook')
  assert.equal(nav.navigationSection('teacher_guide', '/gradebook'), 'gradebook')
})

// ---- grid view-model -------------------------------------------------------------------------

const skill = (n, over = {}) => ({
  id: id(100 + n), school_id: id(9), class_id: CLASS_A.id, subject: '', name: `Skill ${n}`, description: '',
  source: 'custom', source_activity_id: null, source_goal: null, archived: false, sort_order: 0,
  created_by: id(8), created_at: '', updated_at: '', version: 1, ...over,
})
const score = (studentN, skillN, attempt, level, assessed_on = '2026-11-20', over = {}) => ({
  id: id(1000 + studentN * 100 + skillN * 10 + attempt), school_id: id(9), student_id: id(studentN), skill_id: id(100 + skillN),
  class_id: CLASS_A.id, level, attempt, assessed_on, session_id: null, note: '', evidence: [], created_by: id(8),
  created_at: '', updated_at: '', version: 1, ...over,
})
const NOW = '2026-11-21T12:00:00Z'
const students = [{ id: id(11), name: 'Zoe Adams' }, { id: id(10), name: 'amir Khan' }]

test('grid orders skills by sort_order then name and hides archived ones', () => {
  const skills = [skill(1, { name: 'Zebra', sort_order: 0 }), skill(2, { name: 'apple', sort_order: 0 }), skill(3, { name: 'First', sort_order: -1 }), skill(4, { name: 'Gone', archived: true })]
  const v = grid.buildGradebookGrid({ students, skills, scores: [], now: NOW })
  assert.deepEqual(v.skills.map((s) => s.name), ['First', 'apple', 'Zebra'])
  assert.equal(v.rows[0].cells.length, 3)
})

test('grid orders students by name regardless of case', () => {
  const v = grid.buildGradebookGrid({ students, skills: [skill(1)], scores: [], now: NOW })
  assert.deepEqual(v.rows.map((r) => r.student.name), ['amir Khan', 'Zoe Adams'])
})

test('missing cells are not assessed with zero attempts and no revisit', () => {
  const v = grid.buildGradebookGrid({ students, skills: [skill(1), skill(2)], scores: [score(10, 1, 1, 3)], now: NOW })
  const amir = v.rows[0].cells
  assert.equal(amir[0].level, 3)
  assert.equal(amir[1].level, null)
  assert.equal(amir[1].label, 'Not assessed')
  assert.equal(amir[1].attempts, 0)
  assert.equal(amir[1].revisit, false)
  assert.equal(v.rows[1].cells[0].latest, null)
})

test('a cell shows the latest attempt, the attempt count and history in order', () => {
  const scores = [score(10, 1, 2, 4), score(10, 1, 1, 1), score(10, 1, 3, 2)]
  const cell = grid.buildGradebookGrid({ students, skills: [skill(1)], scores, now: NOW }).rows[0].cells[0]
  assert.equal(cell.level, 2)
  assert.equal(cell.label, 'Practising')
  assert.equal(cell.attempts, 3)
  assert.deepEqual(cell.scores.map((s) => s.attempt), [1, 2, 3])
})

test('revisit marker needs a low latest level that is at least 14 days old', () => {
  const old = '2026-11-01'
  const v = grid.buildGradebookGrid({
    students,
    skills: [skill(1), skill(2), skill(3)],
    scores: [score(10, 1, 1, 2, old), score(10, 2, 1, 4, old), score(10, 3, 1, 2, '2026-11-20')],
    now: NOW,
  })
  assert.deepEqual(v.rows[0].cells.map((c) => c.revisit), [true, false, false])
})

test('scores for archived skills or students outside the roster are ignored', () => {
  const skills = [skill(1), skill(2, { archived: true })]
  const scores = [score(10, 2, 1, 4), score(99, 1, 1, 4)]
  const v = grid.buildGradebookGrid({ students, skills, scores, now: NOW })
  assert.equal(v.rows.length, 2)
  assert.ok(v.rows.every((r) => r.cells.every((c) => c.level === null)))
})

test('every level has a text label so colour is never the only signal', () => {
  for (const l of [0, 1, 2, 3, 4]) assert.ok(grid.LEVEL_LABELS[l].length > 0)
})

// ---- UI source guards ------------------------------------------------------------------------

test('the grading screen uses grid roles, labels and no colour-only meaning', () => {
  const src = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  assert.match(src, /role="grid"/)
  assert.match(src, /role="gridcell"/)
  assert.match(src, /role="dialog"/)
  assert.match(src, /aria-modal="true"/)
  assert.match(src, /Sync skills from class goals/)
  assert.match(src, /Add skill/)
  assert.match(src, /MAX_NOTE_LENGTH/)
  assert.match(src, /attempt = latest\.attempt/)
  assert.match(src, /body\.version = latest\.version/)
  assert.match(src, /ArrowRight/)
  assert.ok(fs.existsSync(file('src/app/(dashboard)/gradebook/loading.tsx')))
})

test('the page sends students and parents home and shows a notice when the module is off', () => {
  const src = read('src/app/(dashboard)/gradebook/page.tsx')
  assert.match(src, /!isOperatorRole\(role\) && role !== 'teacher_guide'/)
  assert.match(src, /getRoleHomePath/)
  assert.match(src, /gradebookContext\(\)/)
})
