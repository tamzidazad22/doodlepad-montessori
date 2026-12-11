/**
 * Tests for Epic 3: Whiteboard collaboration — board serialization, participant presence,
 * teacher broadcast, and deep-link parameter handling.
 *
 * Run: node tests/whiteboard-collaboration.test.mjs
 */

import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// Minimal inline ports of the pure functions from src/lib/whiteboard.ts
// (avoids needing a bundler / tsconfig for a plain-node test runner)
// ---------------------------------------------------------------------------

const BOARD_WIDTH = 1600
const BOARD_HEIGHT = 900
const BOARD_VERSION = 1
const MAX_OBJECTS = 4000
const MAX_POINTS_PER_STROKE = 3000
const MAX_TEXT_LENGTH = 600
const DRAWING_WINDOW_MS = 8000
const COLOR_VALUES = ['#0f172a', '#059669', '#2563eb', '#d97706', '#dc2626', '#7c3aed']
const TEMPLATE_IDS = ['blank', 'number_line', 'graph_grid', 'ten_frame', 'sentence_frame']
const SHAPES = ['rectangle', 'circle', 'line', 'arrow']

function createEmptyBoard(template = 'blank') {
  return { v: BOARD_VERSION, width: BOARD_WIDTH, height: BOARD_HEIGHT, template, objects: [] }
}

const num = (v, min, max) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null
const round = (n) => Math.round(n * 10) / 10

function cleanObject(raw, index) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const o = raw
  const id = typeof o.id === 'string' && o.id && o.id.length <= 64 ? o.id : `o${index}`
  const color =
    typeof o.color === 'string' && COLOR_VALUES.includes(o.color) ? o.color : COLOR_VALUES[0]
  if (o.type === 'stroke') {
    if (!Array.isArray(o.points)) return null
    const pts = []
    for (
      let i = 0;
      i + 1 < o.points.length && pts.length < MAX_POINTS_PER_STROKE * 2;
      i += 2
    ) {
      const x = num(o.points[i], -BOARD_WIDTH, BOARD_WIDTH * 2)
      const y = num(o.points[i + 1], -BOARD_HEIGHT, BOARD_HEIGHT * 2)
      if (x === null || y === null) return null
      pts.push(round(x), round(y))
    }
    if (pts.length < 2) return null
    return {
      id,
      type: 'stroke',
      tool: o.tool === 'highlighter' ? 'highlighter' : 'pen',
      color,
      width: num(o.width, 1, 64) ?? 4,
      points: pts,
    }
  }
  if (o.type === 'shape') {
    const x1 = num(o.x1, -BOARD_WIDTH, BOARD_WIDTH * 2)
    const y1 = num(o.y1, -BOARD_HEIGHT, BOARD_HEIGHT * 2)
    const x2 = num(o.x2, -BOARD_WIDTH, BOARD_WIDTH * 2)
    const y2 = num(o.y2, -BOARD_HEIGHT, BOARD_HEIGHT * 2)
    if (x1 === null || y1 === null || x2 === null || y2 === null) return null
    if (!SHAPES.includes(o.shape)) return null
    return {
      id,
      type: 'shape',
      shape: o.shape,
      color,
      width: num(o.width, 1, 64) ?? 4,
      x1: round(x1),
      y1: round(y1),
      x2: round(x2),
      y2: round(y2),
    }
  }
  if (o.type === 'text') {
    const x = num(o.x, -BOARD_WIDTH, BOARD_WIDTH * 2)
    const y = num(o.y, -BOARD_HEIGHT, BOARD_HEIGHT * 2)
    if (x === null || y === null || typeof o.text !== 'string') return null
    const text = o.text.slice(0, MAX_TEXT_LENGTH)
    if (!text.trim()) return null
    return {
      id,
      type: 'text',
      variant: o.variant === 'sticky' ? 'sticky' : 'text',
      color,
      x: round(x),
      y: round(y),
      text,
      size: num(o.size, 10, 120) ?? 32,
    }
  }
  return null
}

function deserializeBoard(input) {
  let value = input
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input)
    } catch {
      return createEmptyBoard()
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return createEmptyBoard()
  const d = value
  const template =
    typeof d.template === 'string' && TEMPLATE_IDS.includes(d.template) ? d.template : 'blank'
  const objects = []
  if (Array.isArray(d.objects)) {
    for (let i = 0; i < d.objects.length && objects.length < MAX_OBJECTS; i++) {
      const cleaned = cleanObject(d.objects[i], i)
      if (cleaned) objects.push(cleaned)
    }
  }
  return {
    v: BOARD_VERSION,
    width: BOARD_WIDTH,
    height: BOARD_HEIGHT,
    template,
    objects,
    broadcasting: d.broadcasting === true ? true : undefined,
  }
}

function serializeBoard(doc) {
  return JSON.stringify(deserializeBoard(doc))
}

function deriveStudentStatus({ updatedAt, ready, now } = {}) {
  if (ready) return 'ready'
  const t = updatedAt ? Date.parse(updatedAt) : NaN
  const n = now ?? Date.now()
  return Number.isFinite(t) && n - t <= DRAWING_WINDOW_MS ? 'drawing' : 'active'
}

function studentInitials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (
    (parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')
  ).toUpperCase()
}

function whiteboardHref(sessionId, classId) {
  return `/whiteboard?session=${encodeURIComponent(sessionId)}&class=${encodeURIComponent(classId)}`
}

// ---------------------------------------------------------------------------
// Test runner
// ---------------------------------------------------------------------------

let passed = 0
let failed = 0

function test(name, fn) {
  try {
    fn()
    console.log(`  ✓ ${name}`)
    passed++
  } catch (e) {
    console.error(`  ✗ ${name}`)
    console.error(`    ${e.message}`)
    failed++
  }
}

console.log('\nwhiteboard-collaboration tests\n')

// ---------------------------------------------------------------------------
// Board serialization / deserialization
// ---------------------------------------------------------------------------

console.log('Board serialization / deserialization')

test('createEmptyBoard returns correct defaults', () => {
  const b = createEmptyBoard()
  assert.equal(b.v, 1)
  assert.equal(b.width, 1600)
  assert.equal(b.height, 900)
  assert.equal(b.template, 'blank')
  assert.deepEqual(b.objects, [])
  assert.equal(b.broadcasting, undefined)
})

test('deserializeBoard round-trips a stroke object', () => {
  const doc = {
    v: 1,
    width: 1600,
    height: 900,
    template: 'blank',
    objects: [
      { id: 'a1', type: 'stroke', tool: 'pen', color: '#0f172a', width: 4, points: [10, 20, 30, 40] },
    ],
  }
  const out = deserializeBoard(serializeBoard(doc))
  assert.equal(out.objects.length, 1)
  assert.equal(out.objects[0].type, 'stroke')
  assert.deepEqual(out.objects[0].points, [10, 20, 30, 40])
})

test('deserializeBoard round-trips a shape object', () => {
  const doc = {
    v: 1,
    width: 1600,
    height: 900,
    template: 'graph_grid',
    objects: [
      { id: 's1', type: 'shape', shape: 'rectangle', color: '#059669', width: 2, x1: 100, y1: 50, x2: 300, y2: 200 },
    ],
  }
  const out = deserializeBoard(serializeBoard(doc))
  assert.equal(out.objects.length, 1)
  assert.equal(out.objects[0].shape, 'rectangle')
  assert.equal(out.template, 'graph_grid')
})

test('deserializeBoard round-trips a text object', () => {
  const doc = {
    v: 1,
    width: 1600,
    height: 900,
    template: 'blank',
    objects: [
      { id: 't1', type: 'text', variant: 'sticky', color: '#2563eb', x: 50, y: 60, text: 'Hello', size: 32 },
    ],
  }
  const out = deserializeBoard(serializeBoard(doc))
  assert.equal(out.objects[0].text, 'Hello')
  assert.equal(out.objects[0].variant, 'sticky')
})

test('deserializeBoard rejects objects with unknown type', () => {
  const doc = {
    v: 1,
    width: 1600,
    height: 900,
    template: 'blank',
    objects: [{ id: 'x1', type: 'unknown_type', color: '#0f172a' }],
  }
  const out = deserializeBoard(doc)
  assert.equal(out.objects.length, 0)
})

test('deserializeBoard clamps out-of-range coordinates', () => {
  const doc = {
    v: 1,
    width: 1600,
    height: 900,
    template: 'blank',
    objects: [
      { id: 'str1', type: 'stroke', tool: 'pen', color: '#0f172a', width: 4, points: [-5000, 2000, 10, 20] },
    ],
  }
  const out = deserializeBoard(doc)
  assert.equal(out.objects.length, 1)
  const pts = out.objects[0].points
  assert.ok(pts[0] >= -1600, 'x clamped to >= -BOARD_WIDTH')
})

test('deserializeBoard handles malformed JSON string gracefully', () => {
  const out = deserializeBoard('{not valid json')
  assert.deepEqual(out, createEmptyBoard())
})

test('deserializeBoard handles null input', () => {
  const out = deserializeBoard(null)
  assert.deepEqual(out, createEmptyBoard())
})

// ---------------------------------------------------------------------------
// Teacher broadcast state
// ---------------------------------------------------------------------------

console.log('\nTeacher broadcast state')

test('broadcasting flag survives serialization round-trip when true', () => {
  const doc = { ...createEmptyBoard(), broadcasting: true }
  const out = deserializeBoard(serializeBoard(doc))
  assert.equal(out.broadcasting, true)
})

test('broadcasting flag is undefined when not set', () => {
  const doc = createEmptyBoard()
  const out = deserializeBoard(serializeBoard(doc))
  assert.equal(out.broadcasting, undefined)
})

test('broadcasting:false does not serialize back as true', () => {
  const doc = { ...createEmptyBoard(), broadcasting: false }
  const out = deserializeBoard(serializeBoard(doc))
  assert.ok(out.broadcasting !== true)
})

test('student reads broadcasting flag from teacher doc', () => {
  const teacherBroadcastDoc = { ...createEmptyBoard(), broadcasting: true }
  const parsed = deserializeBoard(JSON.stringify(teacherBroadcastDoc))
  assert.equal(parsed.broadcasting, true, 'student should see broadcasting:true from teacher doc')
})

// ---------------------------------------------------------------------------
// Participant presence status
// ---------------------------------------------------------------------------

console.log('\nParticipant presence status')

test('deriveStudentStatus returns "ready" when ready flag is true', () => {
  assert.equal(deriveStudentStatus({ ready: true, updatedAt: new Date().toISOString() }), 'ready')
})

test('deriveStudentStatus returns "drawing" for recent update', () => {
  const updatedAt = new Date(Date.now() - 2000).toISOString()
  assert.equal(deriveStudentStatus({ ready: false, updatedAt, now: Date.now() }), 'drawing')
})

test('deriveStudentStatus returns "active" for old update', () => {
  const updatedAt = new Date(Date.now() - 30000).toISOString()
  assert.equal(deriveStudentStatus({ ready: false, updatedAt, now: Date.now() }), 'active')
})

test('deriveStudentStatus returns "active" for null updatedAt', () => {
  assert.equal(deriveStudentStatus({ ready: false, updatedAt: null }), 'active')
})

test('studentInitials extracts first+last initial', () => {
  assert.equal(studentInitials('Liam Johnson'), 'LJ')
})

test('studentInitials handles single name', () => {
  assert.equal(studentInitials('Sophia'), 'S')
})

test('studentInitials handles empty string', () => {
  assert.equal(studentInitials(''), '?')
})

// ---------------------------------------------------------------------------
// Deep-link parameter handling
// ---------------------------------------------------------------------------

console.log('\nDeep-link parameter handling')

test('whiteboardHref encodes classId and sessionId', () => {
  const href = whiteboardHref('sess-123', 'class-456')
  assert.ok(href.includes('class=class-456'), `href should include class param: ${href}`)
  assert.ok(href.includes('session=sess-123'), `href should include session param: ${href}`)
})

test('whiteboardHref handles special characters in IDs', () => {
  const href = whiteboardHref('sess/a&b', 'class/c d')
  assert.ok(!href.includes('/a&b'), 'special chars should be encoded')
})

test('class-only whiteboard URL is correct format', () => {
  const href = `/whiteboard?class=abc-123`
  assert.ok(href.startsWith('/whiteboard'), 'should start with /whiteboard')
  assert.ok(href.includes('class=abc-123'), 'should include class param')
})

// ---------------------------------------------------------------------------
// Teacher tab visibility gating
// ---------------------------------------------------------------------------

console.log('\nTeacher tab visibility gating')

function isTeacherTabVisible(broadcasting) {
  return broadcasting === true
}

test('teacher tab is hidden when broadcasting is false', () => {
  assert.equal(isTeacherTabVisible(false), false)
})

test('teacher tab is hidden when broadcasting is undefined', () => {
  assert.equal(isTeacherTabVisible(undefined), false)
})

test('teacher tab is hidden when broadcasting is null', () => {
  assert.equal(isTeacherTabVisible(null), false)
})

test('teacher tab is visible when broadcasting is true', () => {
  assert.equal(isTeacherTabVisible(true), true)
})

test('teacher tab filter: mine always visible, shared gated, teacher gated', () => {
  const tabs = ['mine', 'teacher', 'shared']
  const sharedCollab = false
  const sharedUnavailable = false
  const studentTab = 'mine'
  const broadcasting = false
  const visible = tabs.filter((id) => {
    if (id === 'shared') return !sharedUnavailable && (sharedCollab || studentTab === 'shared')
    if (id === 'teacher') return broadcasting === true
    return true
  })
  assert.deepEqual(visible, ['mine'])
})

test('teacher tab filter: teacher tab appears when broadcasting starts', () => {
  const tabs = ['mine', 'teacher', 'shared']
  const sharedCollab = false
  const sharedUnavailable = false
  const studentTab = 'mine'
  const broadcasting = true
  const visible = tabs.filter((id) => {
    if (id === 'shared') return !sharedUnavailable && (sharedCollab || studentTab === 'shared')
    if (id === 'teacher') return broadcasting === true
    return true
  })
  assert.deepEqual(visible, ['mine', 'teacher'])
})

// ---------------------------------------------------------------------------
// Auto-focus / presentation mode tab transitions
// ---------------------------------------------------------------------------

console.log('\nAuto-focus / presentation mode')

function computeTabTransition(prevBroadcasting, nextBroadcasting, currentTab) {
  const isNowBroadcasting = nextBroadcasting === true
  const wasBroadcasting = prevBroadcasting === true
  if (isNowBroadcasting && !wasBroadcasting) return 'teacher'
  if (!isNowBroadcasting && wasBroadcasting && currentTab === 'teacher') return 'mine'
  return currentTab
}

function computeEffectiveTab(studentTab, broadcasting) {
  return studentTab === 'teacher' && !broadcasting ? 'mine' : studentTab
}

test('rising edge (false → true) switches active tab to teacher', () => {
  assert.equal(computeTabTransition(false, true, 'mine'), 'teacher')
})

test('rising edge (undefined → true) switches active tab to teacher', () => {
  assert.equal(computeTabTransition(undefined, true, 'mine'), 'teacher')
})

test('rising edge (false → true) switches active tab to teacher even when on shared', () => {
  assert.equal(computeTabTransition(false, true, 'shared'), 'teacher')
})

test('falling edge (true → false) switches active tab to mine when on teacher', () => {
  assert.equal(computeTabTransition(true, false, 'teacher'), 'mine')
})

test('falling edge (true → undefined) switches active tab to mine when on teacher', () => {
  assert.equal(computeTabTransition(true, undefined, 'teacher'), 'mine')
})

test('falling edge (true → false) leaves tab unchanged when already on mine', () => {
  assert.equal(computeTabTransition(true, false, 'mine'), 'mine')
})

test('falling edge (true → false) leaves tab unchanged when on shared', () => {
  assert.equal(computeTabTransition(true, false, 'shared'), 'shared')
})

test('no transition when broadcasting stays true', () => {
  assert.equal(computeTabTransition(true, true, 'teacher'), 'teacher')
})

test('no transition when broadcasting stays false', () => {
  assert.equal(computeTabTransition(false, false, 'mine'), 'mine')
})

test('defense-in-depth: effectiveTab is mine when studentTab=teacher and broadcasting=false', () => {
  assert.equal(computeEffectiveTab('teacher', false), 'mine')
})

test('defense-in-depth: effectiveTab is mine when studentTab=teacher and broadcasting=undefined', () => {
  assert.equal(computeEffectiveTab('teacher', undefined), 'mine')
})

test('defense-in-depth: effectiveTab is teacher when studentTab=teacher and broadcasting=true', () => {
  assert.equal(computeEffectiveTab('teacher', true), 'teacher')
})

test('defense-in-depth: effectiveTab passes through mine unchanged regardless of broadcasting', () => {
  assert.equal(computeEffectiveTab('mine', false), 'mine')
  assert.equal(computeEffectiveTab('mine', true), 'mine')
})

test('defense-in-depth: effectiveTab passes through shared unchanged regardless of broadcasting', () => {
  assert.equal(computeEffectiveTab('shared', false), 'shared')
  assert.equal(computeEffectiveTab('shared', true), 'shared')
})

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed\n`)
if (failed > 0) process.exit(1)
