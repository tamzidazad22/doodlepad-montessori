import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parentAllowedChildIds, authorizeParentWrite, parentCanSeeBoard, boardKey } from '../src/lib/whiteboard.ts'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333' // other family's child
const D = '44444444-4444-4444-8444-444444444444'

test('allowed set is linked children enrolled in the class only', () => {
  assert.deepEqual(parentAllowedChildIds([A, B], [A, B, C]), [A, B])
  assert.deepEqual(parentAllowedChildIds([A, B], [B, C]), [B])
  assert.deepEqual(parentAllowedChildIds([A, B], [C, D]), [])
})
test('child removed from class loses access', () => {
  assert.deepEqual(parentAllowedChildIds([A, B], [A, B]), [A, B])
  assert.deepEqual(parentAllowedChildIds([A, B], [A]), [A])
  assert.deepEqual(parentAllowedChildIds([A], []), [])
  assert.deepEqual(parentAllowedChildIds([A], null), [])
})
test('session narrows the set to children in the session', () => {
  assert.deepEqual(parentAllowedChildIds([A, B], [A, B], [B]), [B])
  assert.deepEqual(parentAllowedChildIds([A, B], [A, B], []), [])
  assert.deepEqual(parentAllowedChildIds([A, A, B], [A, B], null), [A, B])
})
test('parent may write a student board for an allowed child', () => {
  assert.deepEqual(authorizeParentWrite('student', A, [A, B]), { ok: true, studentId: A })
})
test('parent cannot write for a non-linked or not-enrolled child', () => {
  const r = authorizeParentWrite('student', C, [A, B])
  assert.equal(r.ok, false)
  assert.equal(r.status, 403)
})
test('parent cannot write teacher or feedback boards', () => {
  for (const kind of ['teacher', 'feedback', 'x', undefined]) {
    const r = authorizeParentWrite(kind, A, [A])
    assert.equal(r.ok, false)
    assert.equal(r.status, 403)
  }
})
test('missing or malformed child id is rejected', () => {
  for (const id of [undefined, null, '', 'not-a-uuid', 42]) {
    const r = authorizeParentWrite('student', id, [A])
    assert.equal(r.ok, false)
    assert.equal(r.status, 400)
  }
})
test('parent sees teacher board and only allowed children boards', () => {
  assert.equal(parentCanSeeBoard({ kind: 'teacher', student_id: null }, [A]), true)
  assert.equal(parentCanSeeBoard({ kind: 'student', student_id: A }, [A]), true)
  assert.equal(parentCanSeeBoard({ kind: 'feedback', student_id: A }, [A]), true)
  assert.equal(parentCanSeeBoard({ kind: 'student', student_id: C }, [A]), false)
  assert.equal(parentCanSeeBoard({ kind: 'student', student_id: null }, [A]), false)
})
test('siblings get separate board keys', () => {
  const k = (studentId) => boardKey({ sessionId: 's1', classId: 'c1', studentId, kind: 'student' })
  assert.notEqual(k(A), k(B))
})
