import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8')
const nav = loadTypescript(file('src/lib/navigation.ts'))
const roles = loadTypescript(file('src/lib/auth/roles.ts'))
const wb = loadTypescript(file('src/lib/whiteboard.ts'))

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const stroke = (over = {}) => ({ id: 'a', type: 'stroke', tool: 'pen', color: '#0f172a', width: 4, points: [1, 2, 30, 40, 55.5, 60], ...over })

// ---- navigation and access ---------------------------------------------------------------------

test('Whiteboard Studio is in Learning & Studios for every operator archetype and for teachers', () => {
  for (const archetype of ['microschool', 'hybrid_microschool', 'elementary', 'childcare', undefined]) {
    const group = nav.primaryNavigation('operator', archetype).find((g) => g.groupTitle === 'Learning & Studios')
    const link = group.links.find((l) => l.href === '/whiteboard')
    assert.ok(link, `operator ${archetype}`)
    assert.deepEqual(
      { label: link.label, section: link.section, icon: link.icon, module: link.module, submodule: link.submodule },
      { label: 'Whiteboard', section: 'whiteboard', icon: 'classes', module: 'curriculum', submodule: 'curriculum.whiteboard_studio' },
    )
  }
  for (const archetype of ['microschool', 'hybrid_microschool', 'elementary', undefined]) {
    const links = nav.flatPrimaryNavigation('teacher_guide', archetype)
    assert.ok(links.some((l) => l.href === '/whiteboard'), `teacher ${archetype}`)
  }
})

test('students and parents do not get the teacher whiteboard link', () => {
  for (const role of ['student', 'parent']) assert.ok(!nav.flatPrimaryNavigation(role).some((l) => l.href === '/whiteboard'), role)
})

test('students have whiteboard link in primary navigation pointing to student-work/whiteboard', () => {
  const links = nav.flatPrimaryNavigation('student')
  const wbLink = links.find((l) => l.href === '/student-work/whiteboard')
  assert.ok(wbLink, 'student must have whiteboard link')
  assert.equal(wbLink.label, 'Whiteboard')
  assert.equal(wbLink.section, 'whiteboard')
  assert.equal(wbLink.submodule, 'curriculum.whiteboard_studio')
  const workIdx = links.findIndex((l) => l.href === '/student-work')
  const wbIdx = links.findIndex((l) => l.href === '/student-work/whiteboard')
  const messagesIdx = links.findIndex((l) => l.href === '/student-messages')
  assert.equal(wbIdx, workIdx + 1, 'Whiteboard link is directly after My Work')
  assert.equal(messagesIdx, wbIdx + 1, 'Messages link is directly after Whiteboard')
  assert.ok(!links.some((l) => l.href === '/assignments'), 'Redundant assignments link is removed for student')
})

test('the whiteboard link follows the curriculum module and submodule gates', () => {
  const groups = nav.primaryNavigation('operator', 'microschool')
  const has = (vis) => nav.filterNavigationByModules(groups, vis).flatMap((g) => g.links).some((l) => l.href === '/whiteboard')
  assert.equal(has({ curriculum: true }), true)
  assert.equal(has({ curriculum: false }), false)
  assert.equal(has({ curriculum: true, 'curriculum.whiteboard_studio': false }), false)
  assert.equal(has({ curriculum: true, 'curriculum.whiteboard_studio': true }), true)
})

test('whiteboard routes highlight their own section and only teaching staff can open them', () => {
  assert.equal(nav.navigationSection('operator', '/whiteboard'), 'whiteboard')
  assert.equal(nav.navigationSection('teacher_guide', '/whiteboard'), 'whiteboard')
  assert.equal(roles.canAccessPath('teacher_guide', '/whiteboard'), true)
  assert.equal(roles.canAccessPath('operator', '/whiteboard'), true)
  assert.equal(roles.canAccessPath('student', '/whiteboard'), false)
  assert.equal(roles.canAccessPath('parent', '/whiteboard'), false)
  // The student surface lives under its own whiteboard section.
  assert.equal(roles.canAccessPath('student', '/student-work/whiteboard'), true)
  assert.equal(nav.navigationSection('student', '/student-work/whiteboard'), 'whiteboard')
})

test('the page redirects other roles home and the session link opens the studio', () => {
  const page = read('src/app/(dashboard)/whiteboard/page.tsx')
  assert.match(page, /if \(role === 'student'\) \{[\s\S]*redirect\(`\/student-work\/whiteboard\$\{qs \? `\?\$\{qs\}` : ''\}`\)/)
  assert.match(page, /!isOperatorRole\(role\) && role !== 'teacher_guide'\) redirect\(getRoleHomePath\(role\)\)/)
  assert.match(page, /searchParams: Promise</)
  const workspace = read('src/components/LearningWorkspace.tsx')
  assert.match(workspace, /Launch Live Whiteboard|Open Whiteboard/)
  assert.match(workspace, /whiteboardHref\((?:openSession|s)\.id, (?:openSession|s)\.class_id\)/)
  assert.equal(wb.whiteboardHref(id(1), id(2)), `/whiteboard?session=${id(1)}&class=${id(2)}`)
})

// ---- serialization ---------------------------------------------------------------------------

test('a board round-trips through serialize and deserialize', () => {
  const doc = {
    ...wb.createEmptyBoard('graph_grid'),
    objects: [
      stroke(),
      { id: 'b', type: 'shape', shape: 'arrow', color: '#dc2626', width: 8, x1: 10, y1: 20, x2: 300, y2: 400 },
      { id: 'c', type: 'text', variant: 'sticky', color: '#2563eb', x: 50, y: 60, text: 'Why 7?', size: 30 },
      { id: 'img-1', type: 'image', url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', x: 100, y: 150, width: 200, height: 180 },
    ],
  }
  const back = wb.deserializeBoard(wb.serializeBoard(doc))
  assert.equal(back.template, 'graph_grid')
  assert.deepEqual(back.objects, doc.objects)
  assert.equal(wb.serializeBoard(back), wb.serializeBoard(doc))
})

test('image objects: deserialize, validation, and eraser hit testing', () => {
  const validImg = {
    id: 'valid-img',
    type: 'image',
    url: 'https://example.com/drawing.png',
    x: 200,
    y: 100,
    width: 300,
    height: 200,
    by: 'usr-1',
    byName: 'Teacher',
  }
  const boardWithImg = wb.deserializeBoard({ objects: [validImg] })
  assert.equal(boardWithImg.objects.length, 1)
  assert.equal(boardWithImg.objects[0].type, 'image')
  assert.equal(boardWithImg.objects[0].width, 300)
  assert.equal(boardWithImg.objects[0].height, 200)

  // Erasing within image bounds removes it
  const erased = wb.eraseAt(boardWithImg.objects, 250, 150, 10)
  assert.equal(erased.length, 0)

  // Erasing outside image bounds leaves it
  const notErased = wb.eraseAt(boardWithImg.objects, 50, 50, 10)
  assert.equal(notErased.length, 1)

  // Invalid image objects (e.g. invalid url scheme) are filtered out
  const invalidImg = {
    id: 'bad-img',
    type: 'image',
    url: 'javascript:alert(1)',
    x: 100,
    y: 100,
    width: 200,
    height: 150,
  }
  const cleaned = wb.deserializeBoard({ objects: [invalidImg] })
  assert.equal(cleaned.objects.length, 0)
})

test('an empty or damaged canvas becomes an empty board, never an error', () => {
  for (const bad of [null, undefined, '', 'not json', '[]', 42, { objects: 'x' }]) {
    const d = wb.deserializeBoard(bad)
    assert.equal(d.objects.length, 0)
    assert.equal(d.template, 'blank')
    assert.equal(wb.isBoardEmpty(d), true)
  }
  const mixed = wb.deserializeBoard({ template: 'nope', objects: [stroke(), { type: 'stroke', points: [1] }, { type: 'script' }, null, stroke({ color: 'url(x)' })] })
  assert.equal(mixed.template, 'blank')
  assert.equal(mixed.objects.length, 2)
  assert.equal(mixed.objects[1].color, '#0f172a')
})

test('snapshot export carries the PNG, the JSON strokes and an empty flag', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo='
  const filled = wb.buildSnapshotExport({ title: 'Fractions: Warm-up!', doc: { ...wb.createEmptyBoard(), objects: [stroke()] }, pngDataUrl: png, stamp: '2026-11-22T10:00:00Z' })
  assert.equal(filled.filename, 'fractions-warm-up-2026-11-22.png')
  assert.equal(filled.png_data_url, png)
  assert.equal(filled.object_count, 1)
  assert.equal(filled.empty, false)
  assert.equal(wb.deserializeBoard(filled.json).objects.length, 1)
  const empty = wb.buildSnapshotExport({ title: '  ', doc: wb.createEmptyBoard(), pngDataUrl: png })
  assert.equal(empty.empty, true)
  assert.equal(empty.title, 'Whiteboard')
  assert.equal(wb.isPngDataUrl(png), true)
  assert.equal(wb.isPngDataUrl('data:text/html;base64,AAAA'), false)
})

test('undo and redo walk the object history and a new edit clears redo', () => {
  let h = wb.createHistory()
  h = wb.commit(h, [stroke({ id: '1' })])
  h = wb.commit(h, [stroke({ id: '1' }), stroke({ id: '2' })])
  assert.equal(wb.canUndo(h), true)
  h = wb.undo(h)
  assert.equal(h.present.length, 1)
  assert.equal(wb.canRedo(h), true)
  h = wb.redo(h)
  assert.equal(h.present.length, 2)
  h = wb.undo(wb.undo(h))
  assert.equal(h.present.length, 0)
  assert.equal(wb.undo(h), h)
  h = wb.commit(h, [stroke({ id: '3' })])
  assert.equal(wb.canRedo(h), false)
})

test('the eraser removes only the objects it touches', () => {
  const near = stroke({ id: 'near', points: [100, 100, 200, 100] })
  const far = stroke({ id: 'far', points: [800, 800, 900, 800] })
  assert.deepEqual(wb.eraseAt([near, far], 150, 102, 10).map((o) => o.id), ['far'])
  const untouched = [near, far]
  assert.equal(wb.eraseAt(untouched, 400, 400, 10), untouched)
})

// ---- session materials bridge -----------------------------------------------------------------

test('session materials payload has a stable shape and drops bad entries', () => {
  const payload = wb.buildSessionMaterialsPayload({
    sessionId: id(1),
    classId: id(2),
    teacher: { file_id: id(10), title: ' Board ' },
    students: [
      { student_id: id(20), file_id: id(11), title: 'Ada' },
      { student_id: id(20), file_id: id(12), title: 'Ada again' },
      { student_id: id(21), file_id: 'not-a-uuid', title: 'Bad' },
    ],
    savedAt: '2026-11-22T10:00:00.000Z',
  })
  assert.deepEqual(payload, {
    session_id: id(1),
    class_id: id(2),
    saved_at: '2026-11-22T10:00:00.000Z',
    teacher: { file_id: id(10), title: 'Board' },
    students: [{ student_id: id(20), file_id: id(11), title: 'Ada' }],
  })
  assert.equal(wb.buildSessionMaterialsPayload({ sessionId: id(1), classId: id(2), teacher: { file_id: 'x', title: 't' } }).teacher, null)
})

test('merging into a session snapshot is additive, idempotent and keeps student work teacher-side', () => {
  const payload = wb.buildSessionMaterialsPayload({ sessionId: id(1), classId: id(2), teacher: { file_id: id(10), title: 'Board' }, students: [{ student_id: id(20), file_id: id(11), title: 'Ada' }], savedAt: 'now' })
  const snapshot = { title: 'Fractions', resources: [{ title: 'Worksheet', url: 'https://example.com/w' }] }
  const once = wb.mergeSessionMaterials(snapshot, payload)
  assert.equal(once.title, 'Fractions')
  assert.deepEqual(once.resources, [{ title: 'Worksheet', url: 'https://example.com/w' }, { title: 'Board', file_id: id(10) }])
  assert.deepEqual(once.whiteboard_work, [{ saved_at: 'now', student_id: id(20), file_id: id(11), title: 'Ada' }])
  const twice = wb.mergeSessionMaterials(once, payload)
  assert.deepEqual(twice, once)
  assert.equal(snapshot.resources.length, 1, 'input is not mutated')
  // A session with no snapshot still works (older rows).
  assert.equal(wb.mergeSessionMaterials(null, payload).resources.length, 1)
  const full = { resources: Array.from({ length: 30 }, (_, i) => ({ title: `r${i}`, url: 'https://example.com' })) }
  assert.throws(() => wb.mergeSessionMaterials(full, payload), /30 materials/)
})

test('the materials route only touches the snapshot and checks the class and files', () => {
  const route = read('src/app/api/whiteboard/materials/route.ts')
  assert.match(route, /resolveWhiteboardScope/)
  assert.match(route, /from\('learning_files'\)[\s\S]*eq\('school_id', schoolId\)/)
  assert.match(route, /update\(\{ activity_snapshot: merged/)
  assert.match(route, /eq\('version', session\.version\)/)
  const migration = read('../../supabase/migrations/20261210_whiteboard_boards.sql')
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/)
  assert.match(migration, /NOT applied/)
})

// ---- gradebook evidence ----------------------------------------------------------------------

test('evidence payload matches what POST /api/gradebook/scores accepts', () => {
  const g = loadTypescript(file('src/lib/gradebook.ts'))
  const body = wb.buildEvidencePayload({ classId: id(2), studentId: id(20), skillId: id(30), level: 2, fileId: id(11), title: '  Ada number line  ', note: 'Counted on' })
  assert.deepEqual(body, { classId: id(2), studentId: id(20), skillId: id(30), level: 2, note: 'Counted on', evidence: [{ file_id: id(11), title: 'Ada number line' }] })
  const checked = g.validateScoreInput({ level: body.level, note: body.note, evidence: body.evidence })
  assert.equal(checked.ok, true)
  assert.equal(checked.value.evidence[0].file_id, id(11))
  assert.equal(wb.buildEvidencePayload({ ...body, fileId: id(11), level: 99, skillId: id(30) }).level, 4)
  assert.throws(() => wb.buildEvidencePayload({ ...body, fileId: 'unsaved' }), /Save the drawing first/)
})

// ---- live sync helpers ------------------------------------------------------------------------

test('student status, board keys and heading helpers', () => {
  const now = Date.parse('2026-11-22T10:00:10Z')
  assert.equal(wb.deriveStudentStatus({ updatedAt: '2026-11-22T10:00:05Z', now }), 'drawing')
  assert.equal(wb.deriveStudentStatus({ updatedAt: '2026-11-22T09:00:00Z', now }), 'active')
  assert.equal(wb.deriveStudentStatus({ updatedAt: '2026-11-22T10:00:09Z', ready: true, now }), 'ready')
  assert.equal(wb.deriveStudentStatus({ now }), 'active')
  assert.equal(wb.STATUS_LABEL.ready, 'Ready for review')
  const a = wb.boardKey({ sessionId: id(1), classId: id(2), studentId: id(3), kind: 'student' })
  const b = wb.boardKey({ sessionId: id(1), classId: id(2), studentId: id(3), kind: 'feedback' })
  assert.notEqual(a, b)
  assert.notEqual(wb.boardKey({ classId: id(2), kind: 'teacher' }), wb.boardKey({ sessionId: id(1), classId: id(2), kind: 'teacher' }))
  assert.equal(wb.studentInitials('Ada Lovelace King'), 'AK')
  assert.equal(wb.studentInitials(''), '?')
  assert.equal(wb.sessionHeading({ title: 'Fractions' }, 'Maple'), 'Session: Fractions - Maple')
  assert.equal(wb.sessionHeading(null, 'Maple'), 'Whiteboard')
})

test('the client polls on a bounded timer and cleans up on unmount', () => {
  const client = read('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  assert.match(client, /setTimeout\(tick, LIVE_POLL_MS\)/)
  assert.match(client, /stopped = true/)
  assert.match(client, /clearTimeout\(timer\)/)
  assert.ok(wb.LIVE_POLL_MS >= 1000 && wb.LIVE_POLL_MS <= 10000)
  const canvas = read('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.match(canvas, /devicePixelRatio/)
  assert.match(canvas, /touchAction: 'none'/)
})

test('templatePrompts survives serializeBoard / deserializeBoard round-trip', () => {
  const prompts = ['Claim:', 'Evidence:', 'Reasoning:']
  const doc = wb.createEmptyBoard('sentence_frame', prompts)
  assert.deepEqual(doc.templatePrompts, prompts)

  const json = wb.serializeBoard(doc)
  const restored = wb.deserializeBoard(json)
  assert.deepEqual(restored.templatePrompts, prompts)

  // strips blank and over-length entries
  const messy = wb.createEmptyBoard('sentence_frame', ['  Good  ', '', 'x'.repeat(200), 'Last'])
  const r2 = wb.deserializeBoard(wb.serializeBoard(messy))
  assert.deepEqual(r2.templatePrompts, ['Good', 'x'.repeat(100), 'Last'])

  // absent when no prompts
  const blank = wb.createEmptyBoard('blank')
  const r3 = wb.deserializeBoard(wb.serializeBoard(blank))
  assert.equal(r3.templatePrompts, undefined)
})

// ---- session range and prep studio -------------------------------------------------------------

test('whiteboard page queries past 60 days and future 90 days with limit 200', () => {
  const page = read('src/app/(dashboard)/whiteboard/page.tsx')
  assert.match(page, /Past 60 days and upcoming 90 days of sessions plus the one asked for in the URL/)
  assert.match(page, /\.gte\('starts_at', new Date\(now - 60 \* DAY\)\.toISOString\(\)\)/)
  assert.match(page, /\.lte\('starts_at', new Date\(now \+ 90 \* DAY\)\.toISOString\(\)\)/)
  assert.match(page, /\.limit\(200\)/)
})

test('whiteboard client has session & date filters, prep for session, and session reassignment', () => {
  const client = read('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  // Filters state and calculation
  assert.match(client, /sessionFilter/)
  assert.match(client, /dateFilter/)
  assert.match(client, /searchQuery/)
  assert.match(client, /filteredBoards/)
  assert.match(client, /sessionFilter === 'upcoming'/)
  assert.match(client, /sessionFilter === 'past'/)
  assert.match(client, /sessionFilter === 'none'/)
  assert.match(client, /dateFilter === 'today'/)
  assert.match(client, /dateFilter === 'week'/)
  assert.match(client, /dateFilter === 'month'/)

  // Filter toolbar UI
  assert.match(client, /<option value="all">All Sessions<\/option>/)
  assert.match(client, /<option value="upcoming">🔮 Upcoming Sessions \(Prep\)<\/option>/)
  assert.match(client, /<option value="past">📅 Past Sessions<\/option>/)
  assert.match(client, /<option value="none">No Session \(General\)<\/option>/)
  assert.match(client, /<optgroup label="Specific Sessions">/)
  assert.match(client, /<option value="all">All Dates<\/option>/)
  assert.match(client, /<option value="today">Today<\/option>/)
  assert.match(client, /<option value="week">Past 7 Days<\/option>/)
  assert.match(client, /<option value="month">Past 30 Days<\/option>/)
  assert.match(client, /Showing \{filteredBoards\.length\} of \{myBoards\.length\} boards/)
  assert.match(client, /Reset filters/)

  // Prep for Session feature & modal
  assert.match(client, /Prep for Session/)
  assert.match(client, /prepModalOpen/)
  assert.match(client, /handlePrepForSession/)
  assert.match(client, /Prep: \$\{targetSession\.title\}/)

  // Card improvements
  assert.match(client, /🔮 Upcoming:/)
  assert.match(client, /📅 Past:/)
  assert.match(client, /General Board/)
  assert.match(client, /aria-label="Change session"/)
  assert.match(client, /handleOpenBoard/)
})

test('ThemePromptModal starter switching correctly replaces prefix and preserves custom question text', () => {
  const client = read('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  // Theme starters list verification
  assert.deepEqual(wb.THEME_STARTERS, [
    'Notice & Wonder',
    'What if...',
    'Why do you think...',
    'How might we...',
    'What do you notice about...',
  ])

  // 1. Empty value initial click -> sets starter with trailing space
  assert.equal(wb.applyThemeStarter('', 'Notice & Wonder'), 'Notice & Wonder ')
  assert.equal(wb.applyThemeStarter('   ', 'What if...'), 'What if... ')

  // 2. Starter only (no custom text) -> switches to new starter with trailing space
  assert.equal(wb.applyThemeStarter('Notice & Wonder', 'What if...'), 'What if... ')
  assert.equal(wb.applyThemeStarter('Notice & Wonder ', 'What if...'), 'What if... ')
  assert.equal(wb.applyThemeStarter('Notice & Wonder: ', 'What if...'), 'What if... ')
  assert.equal(wb.applyThemeStarter('What if...', 'Why do you think...'), 'Why do you think... ')
  assert.equal(wb.applyThemeStarter('What if... ', 'Why do you think...'), 'Why do you think... ')

  // 3. Starter with custom question text -> replaces starter prefix, preserving custom text
  assert.equal(
    wb.applyThemeStarter('Notice & Wonder how plants grow', 'What if...'),
    'What if... how plants grow'
  )
  assert.equal(
    wb.applyThemeStarter('Notice & Wonder: how plants grow', 'What if...'),
    'What if... how plants grow'
  )
  assert.equal(
    wb.applyThemeStarter('What if... how plants grow', 'Why do you think...'),
    'Why do you think... how plants grow'
  )
  assert.equal(
    wb.applyThemeStarter('Why do you think... how plants grow', 'How might we...'),
    'How might we... how plants grow'
  )
  assert.equal(
    wb.applyThemeStarter('How might we... how plants grow', 'What do you notice about...'),
    'What do you notice about... how plants grow'
  )

  // 4. Custom text without any starter prefix -> prepends starter
  assert.equal(
    wb.applyThemeStarter('how plants grow in the dark?', 'What if...'),
    'What if... how plants grow in the dark?'
  )
  assert.equal(
    wb.applyThemeStarter('Do fish sleep at night?', 'Notice & Wonder'),
    'Notice & Wonder Do fish sleep at night?'
  )

  // 5. WhiteboardClient ThemePromptModal implementation checks:
  // - Focuses textarea on pill click
  assert.match(client, /inputRef\.current\?\.focus\(\)/)
  // - Uses applyThemeStarter on click
  assert.match(client, /applyThemeStarter/)
  // - Active pill styling and visual feedback
  assert.match(client, /border-emerald-500 bg-emerald-50 px-2\.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-500\/20/)
  assert.match(client, /border-\[var\(--line\)\] bg-\[var\(--bg-soft\)\] px-2\.5 py-1 text-xs font-semibold text-\[var\(--navy\)\]/)
})
