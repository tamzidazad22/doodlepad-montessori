import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const wb = loadTypescript(file('src/lib/whiteboard.ts'))
const sh = loadTypescript(file('src/lib/whiteboard-shared.ts'), { './whiteboard': wb })

const teacher = { staff: true, by: 'user-teacher', byName: 'Maya' }
const ana = { staff: false, by: 'stu-ana', byName: 'Ana' }
const ben = { staff: false, by: 'stu-ben', byName: 'Ben' }
const stroke = (id, extra = {}) => ({ id, type: 'stroke', tool: 'pen', color: '#0f172a', width: 4, points: [10, 10, 20, 20], ...extra })
const board = (objects = [], collaborative = true) => ({ ...wb.createEmptyBoard(), objects, ...(collaborative ? { collaborative: true } : {}) })
const ids = (doc) => doc.objects.map((o) => o.id)

test('two people adding at once both survive when each change is merged onto the latest doc', () => {
  let doc = board()
  const a = sh.applySharedChange(doc, { add: [stroke('a1')] }, ana)
  doc = a.doc
  const b = sh.applySharedChange(doc, { add: [stroke('b1')] }, ben) // re-read after a version conflict
  assert.deepEqual(ids(b.doc), ['a1', 'b1'])
})
test('adding the same id again replaces it instead of duplicating', () => {
  const first = sh.applySharedChange(board(), { add: [stroke('a1')] }, ana).doc
  const again = sh.applySharedChange(first, { add: [stroke('a1', { points: [1, 1, 2, 2, 3, 3] })] }, ana)
  assert.equal(again.doc.objects.length, 1)
  assert.equal(again.doc.objects[0].points.length, 6)
})
test('a student can remove their own drawing', () => {
  const doc = sh.applySharedChange(board(), { add: [stroke('a1'), stroke('a2')] }, ana).doc
  const r = sh.applySharedChange(doc, { remove: ['a1'] }, ana)
  assert.equal(r.ok, true)
  assert.deepEqual(ids(r.doc), ['a2'])
})
test('removing a drawing that is already gone is fine', () => {
  const r = sh.applySharedChange(board(), { remove: ['nope'] }, ana)
  assert.equal(r.ok, true)
})
test('students and parents cannot remove other people drawings; staff can', () => {
  const doc = sh.applySharedChange(board(), { add: [stroke('a1')] }, ana).doc
  const denied = sh.applySharedChange(doc, { remove: ['a1'] }, ben)
  assert.equal(denied.ok, false)
  assert.equal(denied.status, 403)
  const staff = sh.applySharedChange(doc, { remove: ['a1'] }, teacher)
  assert.equal(staff.ok, true)
  assert.deepEqual(ids(staff.doc), [])
})
test('a denied remove changes nothing, even when other ids in the request are fine', () => {
  const doc = sh.applySharedChange(sh.applySharedChange(board(), { add: [stroke('a1')] }, ana).doc, { add: [stroke('b1')] }, ben).doc
  const r = sh.applySharedChange(doc, { remove: ['b1', 'a1'] }, ben)
  assert.equal(r.ok, false)
  assert.deepEqual(ids(doc), ['a1', 'b1'])
})
test('clear is staff only', () => {
  const doc = sh.applySharedChange(board(), { add: [stroke('a1')] }, ana).doc
  assert.equal(sh.applySharedChange(doc, { clear: true }, ana).status, 403)
  const r = sh.applySharedChange(doc, { clear: true }, teacher)
  assert.equal(r.ok, true)
  assert.equal(r.doc.objects.length, 0)
  assert.equal(r.doc.collaborative, true)
})
test('clear then add in one request keeps the new drawing', () => {
  const doc = board([stroke('x')])
  const r = sh.applySharedChange(doc, { clear: true, add: [stroke('n1')] }, teacher)
  assert.deepEqual(ids(r.doc), ['n1'])
})
test('a forged author is replaced by the server stamp', () => {
  const r = sh.applySharedChange(board(), { add: [stroke('a1', { by: 'stu-ben', byName: 'Ben' })] }, ana)
  assert.equal(r.doc.objects[0].by, 'stu-ana')
  assert.equal(r.doc.objects[0].byName, 'Ana')
  const steal = sh.applySharedChange(r.doc, { remove: ['a1'] }, ben)
  assert.equal(steal.status, 403)
})
test('a student cannot overwrite another author object by reusing its id', () => {
  const doc = sh.applySharedChange(board(), { add: [stroke('a1')] }, ana).doc
  const r = sh.applySharedChange(doc, { add: [stroke('a1', { points: [5, 5, 6, 6] })] }, ben)
  assert.equal(r.ok, false)
  assert.equal(r.status, 403)
})
test('only staff switch collaboration on or off, and students are blocked while it is off', () => {
  assert.equal(sh.applySharedChange(board([], false), { collaborative: true }, ana).status, 403)
  assert.equal(sh.applySharedChange(board([], false), { add: [stroke('a1')] }, ana).status, 403)
  const on = sh.applySharedChange(board([], false), { collaborative: true }, teacher)
  assert.equal(on.doc.collaborative, true)
  assert.equal(sh.applySharedChange(on.doc, { add: [stroke('a1')] }, ana).ok, true)
  const off = sh.applySharedChange(on.doc, { collaborative: false }, teacher)
  assert.equal(off.doc.collaborative, undefined)
})
test('permission lock freezes student drawing and staff can toggle lock', () => {
  // Staff toggles locked: true
  const lockedDoc = sh.applySharedChange(board([], true), { locked: true }, teacher)
  assert.equal(lockedDoc.ok, true)
  assert.equal(lockedDoc.doc.locked, true)
  assert.equal(lockedDoc.doc.collaborative, undefined)

  // Non-staff submission is rejected when board is locked
  const studentAdd = sh.applySharedChange(lockedDoc.doc, { add: [stroke('s1')] }, ana)
  assert.equal(studentAdd.ok, false)
  assert.equal(studentAdd.status, 403)

  // Staff can still draw when board is locked (teacher presenting)
  const teacherAdd = sh.applySharedChange(lockedDoc.doc, { add: [stroke('t1')] }, teacher)
  assert.equal(teacherAdd.ok, true)
  assert.deepEqual(ids(teacherAdd.doc), ['t1'])

  // Staff unlocks board
  const unlockedDoc = sh.applySharedChange(teacherAdd.doc, { locked: false, collaborative: true }, teacher)
  assert.equal(unlockedDoc.ok, true)
  assert.equal(unlockedDoc.doc.locked, undefined)
  assert.equal(unlockedDoc.doc.collaborative, true)

  // Student can draw again after unlock
  const studentAddAfter = sh.applySharedChange(unlockedDoc.doc, { add: [stroke('s2')] }, ana)
  assert.equal(studentAddAfter.ok, true)
  assert.deepEqual(ids(studentAddAfter.doc), ['t1', 's2'])
})
test('limits: adds per request, removes per request, board size', () => {
  const many = Array.from({ length: sh.SHARED_MAX_ADD + 1 }, (_, i) => stroke(`s${i}`))
  assert.equal(sh.applySharedChange(board(), { add: many }, ana).status, 413)
  const manyIds = Array.from({ length: sh.SHARED_MAX_REMOVE + 1 }, (_, i) => `s${i}`)
  assert.equal(sh.applySharedChange(board(), { remove: manyIds }, teacher).status, 413)
  const full = board(Array.from({ length: wb.MAX_OBJECTS }, (_, i) => stroke(`f${i}`, { by: 'stu-ana', byName: 'Ana' })))
  assert.equal(sh.applySharedChange(full, { add: [stroke('one-more')] }, ana).status, 413)
  assert.equal(sh.applySharedChange(full, { remove: ['f0'], add: [stroke('swap')] }, ana).ok, true)
})
test('objects without a usable id or with bad geometry are ignored', () => {
  const r = sh.applySharedChange(board(), { add: [{ type: 'stroke', points: [1, 1, 2, 2] }, { id: 'bad', type: 'stroke', points: ['x'] }, stroke('ok')] }, ana)
  assert.deepEqual(ids(r.doc), ['ok'])
  assert.equal(sh.applySharedChange(board(), { add: 'nope' }, ana).status, 400)
})
test('the input document is not mutated', () => {
  const doc = board([stroke('a1', { by: 'stu-ana', byName: 'Ana' })])
  const before = JSON.stringify(doc)
  sh.applySharedChange(doc, { add: [stroke('b1')], remove: ['a1'] }, teacher)
  assert.equal(JSON.stringify(doc), before)
})

test('unknown-kind and missing-table errors are detected as "not available yet"', () => {
  assert.equal(sh.isSharedBoardUnavailable({ code: '23514', message: 'new row violates check constraint "whiteboard_boards_kind_check"' }), true)
  assert.equal(sh.isSharedBoardUnavailable({ message: 'violates check constraint "whiteboard_boards_kind_check"' }), true)
  assert.equal(sh.isSharedBoardUnavailable({ code: '42P01' }), true)
  assert.equal(sh.isSharedBoardUnavailable({ code: 'PGRST205', message: 'Could not find the table' }), true)
  assert.equal(sh.isSharedBoardUnavailable({ code: '23505', message: 'duplicate key' }), false)
  assert.equal(sh.isSharedBoardUnavailable(null), false)
  assert.equal(sh.isMissingBoardsTableError({ code: '23514' }), false)
  const body = sh.sharedUnavailableBody()
  assert.equal(body.unavailable, true)
  assert.equal(body.reason, 'shared_board_not_migrated')
})

test('deserialize keeps by/byName, caps them, and old boards still parse', () => {
  const doc = wb.deserializeBoard({ objects: [stroke('a', { by: 'stu-ana', byName: ` ${'N'.repeat(100)} ` }), stroke('b', { by: 'x'.repeat(200), byName: 42 }), stroke('c')] })
  assert.equal(doc.objects[0].by, 'stu-ana')
  assert.equal(doc.objects[0].byName.length, wb.MAX_AUTHOR_NAME_LENGTH)
  assert.equal('by' in doc.objects[1], false)
  assert.equal('byName' in doc.objects[1], false)
  assert.equal('by' in doc.objects[2], false)
  const legacy = wb.deserializeBoard(JSON.stringify({ v: 1, template: 'blank', objects: [stroke('o1')], broadcasting: true }))
  assert.deepEqual(legacy.objects, [stroke('o1')])
  assert.equal(legacy.broadcasting, true)
  assert.equal(legacy.collaborative, undefined)
  assert.equal(wb.deserializeBoard({ collaborative: true }).collaborative, true)
  assert.equal(wb.deserializeBoard({ collaborative: 'yes' }).collaborative, undefined)
})
test('shared board key is distinct per scope and from other kinds', () => {
  const c = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  const s = 'ssssssss-ssss-4sss-8sss-ssssssssssss'
  const keys = [
    wb.boardKey({ classId: c, kind: 'shared' }),
    wb.boardKey({ classId: c, sessionId: s, kind: 'shared' }),
    wb.boardKey({ classId: c, kind: 'teacher' }),
    wb.boardKey({ classId: c, studentId: 'x', kind: 'student' }),
  ]
  assert.equal(new Set(keys).size, 4)
  assert.equal(wb.boardKey({ classId: c, kind: 'shared', studentId: 'ignored' }), keys[0])
})

test('author colors are deterministic and come from the participant palette', () => {
  assert.equal(sh.sharedAuthorColor('stu-ana'), sh.sharedAuthorColor('stu-ana'))
  assert.ok(wb.PARTICIPANT_COLORS.includes(sh.sharedAuthorColor('stu-ben')))
  assert.ok(wb.PARTICIPANT_COLORS.includes(sh.sharedAuthorColor(undefined)))
  const used = new Set(Array.from({ length: 40 }, (_, i) => sh.sharedAuthorColor(`student-${i}`)))
  assert.ok(used.size >= 3)
})
test('first names for labels', () => {
  assert.equal(sh.firstNameOf('Ana Lopez', 'Student'), 'Ana')
  assert.equal(sh.firstNameOf('  ', 'Teacher'), 'Teacher')
  assert.equal(sh.firstNameOf(null, 'Teacher'), 'Teacher')
  assert.equal(sh.firstNameOf('x'.repeat(80), 'T').length, wb.MAX_AUTHOR_NAME_LENGTH)
})
test('legend lists each author once, busiest first', () => {
  const objs = [stroke('1', { by: 'a', byName: 'Ana' }), stroke('2', { by: 'b', byName: 'Ben' }), stroke('3', { by: 'b', byName: 'Ben' }), stroke('4')]
  const list = sh.sharedParticipants(objs)
  assert.deepEqual(list.map((p) => [p.name, p.count]), [['Ben', 2], ['Ana', 1]])
})

test('pending adds stay visible until the server has them, so nothing flickers', () => {
  const server = [stroke('s1')]
  const mine = stroke('m1')
  const pending = { adds: [{ obj: mine, sentAt: null }], removes: [] }
  const a = sh.reconcileShared(server, pending, 1000)
  assert.deepEqual(a.objects.map((o) => o.id), ['s1', 'm1'])
  assert.equal(a.pending.adds.length, 1)
  const b = sh.reconcileShared([...server, mine], a.pending, 2000) // server acknowledged
  assert.deepEqual(b.objects.map((o) => o.id), ['s1', 'm1'])
  assert.equal(b.pending.adds.length, 0)
})
test('pending removes hide the object until the server drops it', () => {
  const server = [stroke('s1'), stroke('s2')]
  const pending = { adds: [], removes: [{ id: 's1', sentAt: 1000 }] }
  const a = sh.reconcileShared(server, pending, 1500)
  assert.deepEqual(a.objects.map((o) => o.id), ['s2'])
  const b = sh.reconcileShared([stroke('s2')], a.pending, 2000)
  assert.equal(b.pending.removes.length, 0)
})
test('sent changes the server never shows are retired after the grace period; unsent ones never are', () => {
  const sent = { adds: [{ obj: stroke('m1'), sentAt: 1000 }], removes: [] }
  assert.equal(sh.reconcileShared([], sent, 1000 + sh.SHARED_PENDING_GRACE_MS - 1).objects.length, 1)
  assert.equal(sh.reconcileShared([], sent, 1000 + sh.SHARED_PENDING_GRACE_MS + 1).objects.length, 0)
  const unsent = { adds: [{ obj: stroke('m2'), sentAt: null }], removes: [] }
  assert.equal(sh.reconcileShared([], unsent, 1e12).objects.length, 1)
})
test('a teacher clear is not undone by a stale local add once it was acknowledged and expired', () => {
  const pending = { adds: [{ obj: stroke('m1'), sentAt: 0 }], removes: [] }
  assert.deepEqual(sh.reconcileShared([], pending, 60_000).objects, [])
})

test('canvas diff: new objects become adds stamped locally, own erases become removes', () => {
  const current = [stroke('a1', { by: 'stu-ana', byName: 'Ana' }), stroke('b1', { by: 'stu-ben', byName: 'Ben' })]
  const next = [stroke('n1')]
  const d = sh.diffCanvasChange(current, next, ana)
  assert.deepEqual(d.add.map((o) => o.id), ['n1'])
  assert.equal(d.add[0].by, 'stu-ana')
  assert.deepEqual(d.remove, ['a1']) // Ben's drawing is not Ana's to erase
  assert.deepEqual(sh.diffCanvasChange(current, [], teacher).remove, ['a1', 'b1'])
})
test('undo targets only the latest drawing of this person that is still on the board', () => {
  const mine = (id) => stroke(id, { by: 'stu-ana', byName: 'Ana' })
  const theirs = (id) => stroke(id, { by: 'stu-ben', byName: 'Ben' })
  assert.equal(sh.lastOwnObjectId([mine('a1'), theirs('b1'), mine('a2'), theirs('b2')], ana), 'a2')
  assert.equal(sh.lastOwnObjectId([mine('a1'), theirs('b1')], ana), 'a1')
  assert.equal(sh.lastOwnObjectId([theirs('b1')], ana), null)
  assert.equal(sh.lastOwnObjectId([], ana), null)
})

// ---- clear suppression ----
const sup = (o) => sh.shouldIgnoreServerSnapshot({ clearPending: true, clearVersion: null, snapshotVersion: 5, clearedAt: 1000, now: 1500, ...o })
test('no clear pending: snapshots are never ignored', () => {
  assert.equal(sup({ clearPending: false }), false)
})
test('clear not yet acknowledged: old snapshots are ignored', () => {
  assert.equal(sup({ clearVersion: null }), true)
})
test('acknowledged clear: older snapshot ignored, snapshot at or after the clear version accepted', () => {
  assert.equal(sup({ clearVersion: 7, snapshotVersion: 6 }), true)
  assert.equal(sup({ clearVersion: 7, snapshotVersion: 7 }), false)
  assert.equal(sup({ clearVersion: 7, snapshotVersion: 9 }), false)
})
test('suppression always ends after the grace window', () => {
  assert.equal(sup({ clearVersion: null, now: 1000 + sh.SHARED_PENDING_GRACE_MS + 1 }), false)
  assert.equal(sup({ clearVersion: 7, snapshotVersion: 1, now: 1000 + sh.SHARED_PENDING_GRACE_MS + 1 }), false)
  assert.equal(sup({ clearVersion: null, now: 1000 + sh.SHARED_PENDING_GRACE_MS - 1 }), true)
})

// ---- keepalive chunking ----
const bytes = (c) => new TextEncoder().encode(JSON.stringify({ add: c.add, remove: c.remove, clear: c.clear || undefined })).length
const bigStroke = (id, n) => stroke(id, { points: Array.from({ length: n }, (_, i) => i * 1.5) })
test('a small queue is a single chunk', () => {
  const chunks = sh.chunkSharedQueue({ clear: false, add: [stroke('a'), stroke('b')], remove: ['x'] })
  assert.equal(chunks.length, 1)
  assert.deepEqual(chunks[0].remove, ['x'])
  assert.equal(chunks[0].add.length, 2)
})
test('an empty queue yields no chunks', () => {
  assert.deepEqual(sh.chunkSharedQueue({ clear: false, add: [], remove: [] }), [])
})
test('a large stroke list splits into chunks under the limit, in order, losing nothing', () => {
  const adds = Array.from({ length: 40 }, (_, i) => bigStroke(`s${i}`, 600))
  const chunks = sh.chunkSharedQueue({ clear: false, add: adds, remove: [] }, 10_000)
  assert.ok(chunks.length > 1)
  for (const c of chunks) {
    assert.ok(bytes(c) <= 10_000, `chunk is ${bytes(c)} bytes`)
    assert.ok(c.add.length <= sh.SHARED_MAX_ADD)
  }
  assert.deepEqual(chunks.flatMap((c) => c.add.map((o) => o.id)), adds.map((o) => o.id))
})
test('server limits hold per chunk even for tiny objects', () => {
  const adds = Array.from({ length: 120 }, (_, i) => stroke(`t${i}`))
  const removes = Array.from({ length: 450 }, (_, i) => `r${i}`)
  const chunks = sh.chunkSharedQueue({ clear: false, add: adds, remove: removes }, 1_000_000)
  for (const c of chunks) {
    assert.ok(c.add.length <= sh.SHARED_MAX_ADD)
    assert.ok(c.remove.length <= sh.SHARED_MAX_REMOVE)
  }
  assert.equal(chunks.flatMap((c) => c.add).length, 120)
  assert.equal(chunks.flatMap((c) => c.remove).length, 450)
})
test('an oversized single object is sent alone, not dropped', () => {
  const huge = bigStroke('huge', 5000)
  const chunks = sh.chunkSharedQueue({ clear: false, add: [stroke('a'), huge, stroke('b')], remove: [] }, 5_000)
  const hugeChunk = chunks.find((c) => c.add.some((o) => o.id === 'huge'))
  assert.ok(hugeChunk)
  assert.deepEqual(hugeChunk.add.map((o) => o.id), ['huge'])
  assert.deepEqual(chunks.flatMap((c) => c.add.map((o) => o.id)), ['a', 'huge', 'b'])
})
test('clear goes in the first chunk, then removes, then adds', () => {
  const adds = Array.from({ length: 10 }, (_, i) => bigStroke(`s${i}`, 600))
  const chunks = sh.chunkSharedQueue({ clear: true, add: adds, remove: ['r1', 'r2'] }, 6_000)
  assert.equal(chunks[0].clear, true)
  assert.ok(chunks.slice(1).every((c) => !c.clear))
  assert.deepEqual(chunks[0].remove, ['r1', 'r2'])
  const firstAddChunk = chunks.findIndex((c) => c.add.length)
  const lastRemoveChunk = chunks.map((c) => c.remove.length > 0).lastIndexOf(true)
  assert.ok(lastRemoveChunk <= firstAddChunk)
})
test('a clear-only queue still produces a chunk', () => {
  const chunks = sh.chunkSharedQueue({ clear: true, add: [], remove: [] })
  assert.equal(chunks.length, 1)
  assert.equal(chunks[0].clear, true)
})

test('isCursorFresh returns true when cursor is within maxAgeMs', () => {
  const now = Date.now()
  const cursor = { by: 'u1', byName: 'Alice', x: 100, y: 100, color: '#2563eb', updatedAt: now - 1000 }
  assert.equal(sh.isCursorFresh(cursor, now), true)
})
test('isCursorFresh returns false when cursor is older than maxAgeMs', () => {
  const now = Date.now()
  const cursor = { by: 'u1', byName: 'Alice', x: 100, y: 100, color: '#2563eb', updatedAt: now - 5000 }
  assert.equal(sh.isCursorFresh(cursor, now), false)
})
test('isCursorFresh respects custom maxAgeMs', () => {
  const now = Date.now()
  const cursor = { by: 'u1', byName: 'Alice', x: 100, y: 100, color: '#2563eb', updatedAt: now - 500 }
  assert.equal(sh.isCursorFresh(cursor, now, 300), false)
  assert.equal(sh.isCursorFresh(cursor, now, 1000), true)
})
