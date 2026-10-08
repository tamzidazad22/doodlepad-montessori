import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateCurriculum, validateSubject, safeResourceUrl } from '../src/lib/curriculum.ts'
const subjectId = '11111111-1111-4111-8111-111111111111'
const draft = () => ({ subject_id: subjectId, title: ' Plants ', source_type: 'blended', source_name: 'School + publisher', source_url: 'https://example.org/curriculum', overview: '', goals: ['Identify plant needs'], units: [{ title: 'Seeds', goals: ['Observe germination'], resources: [{ title: 'Field notes', url: 'https://example.org/notes' }] }] })
test('accepts a custom subject without grade or age fields', () => assert.deepEqual(validateSubject({ name: '  Nature   studies  ' }), { name: 'Nature studies' }))
test('ignores client-supplied school ownership', () => { assert.deepEqual(validateSubject({ name: 'Math', school_id: 'attacker' }), { name: 'Math' }); assert.equal('school_id' in validateCurriculum({ ...draft(), school_id: 'attacker' }), false) })
test('preserves ordered units, goals and external resource references', () => { const value = draft(); value.units.push({ title: 'Leaves', goals: [], resources: [] }); const result = validateCurriculum(value); assert.equal(result.title, 'Plants'); assert.deepEqual(result.units.map(unit => unit.title), ['Seeds', 'Leaves']); assert.equal(result.units[0].resources[0].url, 'https://example.org/notes') })
test('all three curriculum sources are accepted', () => { for (const source_type of ['existing', 'school_created', 'blended']) assert.equal(validateCurriculum({ ...draft(), source_type }).source_type, source_type) })
test('empty outlines and goals can be saved for later planning', () => assert.deepEqual(validateCurriculum({ ...draft(), units: [], goals: [] }).units, []))
test('rejects unsafe and credential-bearing links', () => { for (const url of ['javascript:alert(1)', 'data:text/html,test', 'file:///tmp/a', 'https://user:pass@example.com', '//example.com']) assert.throws(() => safeResourceUrl(url)) })
test('requires complete titled resources', () => { const value = draft(); value.units[0].resources[0].title = ''; assert.throws(() => validateCurriculum(value), /Resource title/) })
test('requires a school subject identifier', () => assert.throws(() => validateCurriculum({ ...draft(), subject_id: 'Math' }), /Choose a subject/))
test('rejects malformed bodies and unexpected source modes', () => { for (const body of [null, [], 'plan', { ...draft(), source_type: 'AI' }]) assert.throws(() => validateCurriculum(body)) })
test('bounds title, goal and unit sizes', () => { assert.throws(() => validateSubject({ name: 'x'.repeat(101) })); assert.throws(() => validateCurriculum({ ...draft(), goals: ['x'.repeat(1001)] })); assert.throws(() => validateCurriculum({ ...draft(), units: Array(61).fill(draft().units[0]) })) })
