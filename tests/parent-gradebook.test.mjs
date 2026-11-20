import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')
const g = loadTypescript(file('src/lib/gradebook.ts'))
const pg = loadTypescript(file('src/lib/parent-gradebook.ts'), { '@/lib/gradebook': g })

const NOW = Date.parse('2026-11-20T00:00:00Z')
const S = 'student-1'
const skill = (id, name, subject = '', sort_order = 0) => ({ id, name, subject, sort_order })
const score = (skill_id, attempt, level, assessed_on = '2026-11-01', extra = {}) => ({
  student_id: S, skill_id, attempt, level, assessed_on, note: '', evidence: [], ...extra,
})
const build = (skills, scores, assignments) => pg.buildParentGradebook({ studentId: S, skills, scores, assignments, now: NOW })

test('groups by subject, blank subject becomes General and sorts last', () => {
  const r = build(
    [skill('a', 'Fractions', 'Maths'), skill('b', 'Reading aloud', ''), skill('c', 'Cells', 'Biology'), skill('d', 'Spacing', '   ')],
    [score('a', 1, 2), score('b', 1, 3), score('c', 1, 1), score('d', 1, 4)],
  )
  assert.deepEqual(r.subjects.map((x) => x.subject), ['Biology', 'Maths', 'General'])
  assert.deepEqual(r.subjects[2].skills.map((x) => x.name), ['Reading aloud', 'Spacing'])
})

test('skills ordered by sort_order then name; attempts ascending with dates and notes', () => {
  const r = build(
    [skill('a', 'Zed', 'M', 1), skill('b', 'Alpha', 'M', 2), skill('c', 'Beta', 'M', 1)],
    [score('a', 1, 1), score('b', 1, 1), score('c', 2, 3, '2026-11-10', { note: 'Great' }), score('c', 1, 2, '2026-11-02')],
  )
  const skills = r.subjects[0].skills
  assert.deepEqual(skills.map((x) => x.name), ['Beta', 'Zed', 'Alpha'])
  assert.deepEqual(skills[0].attempts.map((x) => x.attempt), [1, 2])
  assert.equal(skills[0].attempts[1].note, 'Great')
  assert.equal(skills[0].attempts[1].assessedOn, '2026-11-10')
})

test('latest, best, trend and revisit flag', () => {
  const r = build(
    [skill('a', 'Up', 'M'), skill('b', 'Down', 'M'), skill('c', 'Stale', 'M'), skill('d', 'Fresh', 'M')],
    [
      score('a', 1, 1), score('a', 2, 3, '2026-11-19'),
      score('b', 1, 4), score('b', 2, 2, '2026-11-19'),
      score('c', 1, 1, '2026-10-01'),
      score('d', 1, 1, '2026-11-18'),
    ],
  )
  const by = Object.fromEntries(r.subjects[0].skills.map((x) => [x.name, x]))
  assert.equal(by.Up.latest, 3); assert.equal(by.Up.trend, 'up'); assert.equal(by.Up.needsRevisit, false)
  assert.equal(by.Down.latest, 2); assert.equal(by.Down.best, 4); assert.equal(by.Down.trend, 'down')
  assert.equal(by.Stale.needsRevisit, true)
  assert.equal(by.Fresh.needsRevisit, false)
  assert.equal(by.Fresh.trend, 'new')
})

const U1 = '11111111-1111-4111-8111-111111111111'
const U2 = '22222222-2222-4222-8222-222222222222'

test('evidence: file id, http url, unsafe and malformed dropped', () => {
  const ev = pg.parentEvidence([
    { file_id: U1, title: 'photo.png' },
    { url: 'https://example.com/x.jpg' },
    { url: 'http://example.com/doc', title: 'Doc' },
    { url: 'javascript:alert(1)', title: 'bad' },
    { url: 'data:text/html,hi' },
    { file_id: 'abc 1', title: 'not-a-uuid.png' },
    { title: 'nothing' },
    null, 'str', 5, [],
  ])
  assert.equal(ev.length, 3)
  assert.equal(ev[0].href, `/api/learning-files/${U1}`)
  assert.equal(ev[0].isImage, true)
  assert.equal(ev[1].isImage, true)
  assert.equal(ev[1].title, 'https://example.com/x.jpg')
  assert.equal(ev[2].isImage, false)
  assert.deepEqual(pg.parentEvidence('nope'), [])
  assert.deepEqual(pg.parentEvidence(null), [])
})

test('evidence: parent sees at most 6 items and a duplicate file id once', () => {
  const eight = Array.from({ length: 8 }, (_, i) => ({ url: `https://example.com/${i}`, title: `Link ${i}` }))
  const r = build([skill('a', 'A', 'M')], [score('a', 1, 2, undefined, { evidence: eight })])
  assert.equal(r.subjects[0].skills[0].attempts[0].evidence.length, 6)
  const dup = pg.parentEvidence([{ file_id: U1, title: 'a.png' }, { file_id: U1, title: 'again.png' }, { file_id: U2, title: 'b.pdf' }])
  assert.deepEqual(dup.map((e) => e.href), [`/api/learning-files/${U1}`, `/api/learning-files/${U2}`])
})

test('fallback decision needs module on and at least one score', () => {
  assert.equal(pg.shouldUseRealGradebook({ gradebook: true }, 1), true)
  assert.equal(pg.shouldUseRealGradebook({ gradebook: true }, 0), false)
  assert.equal(pg.shouldUseRealGradebook({ gradebook: false }, 5), false)
  assert.equal(pg.shouldUseRealGradebook(undefined, 5), false)
  assert.equal(pg.shouldUseRealGradebook(null, 5), false)
})

test("other students' rows and unknown skills are ignored", () => {
  const r = build(
    [skill('a', 'Mine', 'M')],
    [score('a', 1, 2), { ...score('a', 2, 4), student_id: 'other' }, score('ghost', 1, 4)],
  )
  assert.equal(r.subjects[0].skills.length, 1)
  assert.equal(r.subjects[0].skills[0].attempts.length, 1)
  assert.equal(build([skill('a', 'x')], [{ ...score('a', 1, 1), student_id: 'other' }]).subjects.length, 0)
})

test('assignments pass through and default to null', () => {
  const a = { assigned: 5, submitted: 4, onTime: 3, late: 1, missing: 1 }
  assert.deepEqual(build([], [], a).assignments, a)
  assert.equal(build([], []).assignments, null)
})

test('loader wiring: server-only, school scoped, no private notes, own children only', () => {
  const src = read('src/lib/parent-gradebook-server.ts')
  assert.match(src, /^import 'server-only'/)
  assert.equal((src.match(/\.eq\('school_id', schoolId\)/g) || []).length, 2)
  assert.match(src, /\.in\('student_id', studentIds\)/)
  assert.match(src, /base\.children/)
  assert.match(src, /gradebookEnabled\(base\.moduleVisibility\)/)
  assert.match(src, /loadStudentAssignmentStats/)
  assert.doesNotMatch(src, /private_note/)
  assert.doesNotMatch(src, /select\('\*'\)/)
  assert.doesNotMatch(read('src/lib/parent-gradebook.ts'), /private_note/)
  assert.doesNotMatch(read('src/components/mastery/ParentGradebookView.tsx'), /private_note/)
})

test('page and client fall back to the legacy mastery view', () => {
  const page = read('src/app/(dashboard)/parents/mastery/page.tsx')
  assert.match(page, /loadGradebookForChildren\(base\)/)
  assert.match(page, /loadMasteryForChildren\(base\)/)
  const client = read('src/app/(dashboard)/parents/mastery/ParentMasteryClient.tsx')
  assert.match(client, /active && gradebook \? \(/)
  assert.match(client, /<MasteryRubricView/)
})

test('view uses shared level labels and opens evidence in a new tab', () => {
  const v = read('src/components/mastery/ParentGradebookView.tsx')
  assert.match(v, /from '@\/lib\/gradebook-grid'/)
  assert.match(v, /LEVEL_LABELS/)
  assert.match(v, /target="_blank"/)
  assert.match(v, /noopener noreferrer/)
  assert.match(v, /Being revisited/)
  assert.match(v, /See how your child approached it/)
})

// ---- archived skills hidden from parents ----
const archivedSkill = (id, name, subject = '', sort_order = 0) => ({ ...skill(id, name, subject, sort_order), archived: true })

test('archived skill and its scores are hidden from the parent view', () => {
  const r = build([skill('a', 'Fractions', 'Maths'), archivedSkill('b', 'Old skill', 'Maths')], [score('a', 1, 2), score('b', 1, 4)])
  assert.deepEqual(r.subjects.flatMap((x) => x.skills.map((k) => k.id)), ['a'])
})

test('a subject with only archived skills disappears', () => {
  const r = build([archivedSkill('b', 'Old', 'Art')], [score('b', 1, 3)])
  assert.deepEqual(r.subjects, [])
})

test('restored skill shows its scores again', () => {
  const scores = [score('b', 1, 3), score('b', 2, 4)]
  assert.equal(build([archivedSkill('b', 'Old', 'Art')], scores).subjects.length, 0)
  const r = build([{ ...archivedSkill('b', 'Old', 'Art'), archived: false }], scores)
  assert.equal(r.subjects[0].skills[0].attempts.length, 2)
})

test('visibleParentScores keeps only scores on non-archived known skills', () => {
  const skills = [skill('a', 'A'), archivedSkill('b', 'B')]
  const scores = [score('a', 1, 1), score('b', 1, 2), score('zzz', 1, 3)]
  assert.deepEqual(pg.visibleParentScores(skills, scores).map((s) => s.skill_id), ['a'])
})

test('fallback: only archived scores means no real view; mixed keeps real view', () => {
  const skills = [skill('a', 'A'), archivedSkill('b', 'B')]
  const onlyArchived = pg.visibleParentScores(skills, [score('b', 1, 2)])
  assert.equal(pg.shouldUseRealGradebook({ gradebook: true }, onlyArchived.length), false)
  const mixed = pg.visibleParentScores(skills, [score('a', 1, 2), score('b', 1, 2)])
  assert.equal(pg.shouldUseRealGradebook({ gradebook: true }, mixed.length), true)
})

test('assignment summary is unchanged by archived filtering', () => {
  const a = { assigned: 3, submitted: 2, onTime: 1, late: 1, missing: 1 }
  assert.deepEqual(build([skill('a', 'A'), archivedSkill('b', 'B')], [score('a', 1, 2), score('b', 1, 2)], a).assignments, a)
})

test('loader selects archived and filters scores through the visible helper', () => {
  const src = read('src/lib/parent-gradebook-server.ts')
  assert.match(src, /select\('id,name,subject,sort_order,archived'\)/)
  assert.match(src, /visibleParentScores\(skills,/)
})
