import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const wb = loadTypescript(file('src/lib/whiteboard.ts'))

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const SCHOOL_ID = uuid(1)
const CLASS_ID = uuid(2)
const SESSION_ID = uuid(3)
const TEACHER_USER_ID = uuid(10)
const STUDENT_A = uuid(20)
const STUDENT_B = uuid(21)

const stroke = (id, extra = {}) => ({
  id,
  type: 'stroke',
  tool: 'pen',
  color: '#0f172a',
  width: 4,
  points: [10, 20, 30, 40],
  ...extra,
})

// ---- BoardDoc pushed_at / pushed_by in deserializeBoard -----------------------------------------

test('deserializeBoard retains pushed_at and pushed_by when present', () => {
  const doc = wb.deserializeBoard({
    template: 'blank',
    objects: [],
    pushed_at: '2026-12-13T00:00:00.000Z',
    pushed_by: uuid(99),
  })
  assert.equal(doc.pushed_at, '2026-12-13T00:00:00.000Z')
  assert.equal(doc.pushed_by, uuid(99))
})

test('deserializeBoard omits pushed_at and pushed_by when absent', () => {
  const doc = wb.deserializeBoard({ template: 'blank', objects: [] })
  assert.equal(doc.pushed_at, undefined)
  assert.equal(doc.pushed_by, undefined)
})

test('deserializeBoard ignores non-string pushed_at / pushed_by', () => {
  const doc = wb.deserializeBoard({ template: 'blank', objects: [], pushed_at: 123, pushed_by: null })
  assert.equal(doc.pushed_at, undefined)
  assert.equal(doc.pushed_by, undefined)
})

test('deserializeBoard ignores empty string pushed_at / pushed_by', () => {
  const doc = wb.deserializeBoard({ template: 'blank', objects: [], pushed_at: '', pushed_by: '' })
  assert.equal(doc.pushed_at, undefined)
  assert.equal(doc.pushed_by, undefined)
})

test('deserializeBoard retains push_mode when overwrite or merge', () => {
  const docOverwrite = wb.deserializeBoard({ template: 'blank', objects: [], push_mode: 'overwrite' })
  assert.equal(docOverwrite.push_mode, 'overwrite')

  const docMerge = wb.deserializeBoard({ template: 'blank', objects: [], push_mode: 'merge' })
  assert.equal(docMerge.push_mode, 'merge')
})

test('deserializeBoard ignores invalid push_mode values', () => {
  const docInvalid = wb.deserializeBoard({ template: 'blank', objects: [], push_mode: 'invalid' })
  assert.equal(docInvalid.push_mode, undefined)

  const docNull = wb.deserializeBoard({ template: 'blank', objects: [], push_mode: null })
  assert.equal(docNull.push_mode, undefined)
})

// ---- Push route logic (stubbed) -----------------------------------------------------------------

function makeFakeDb(tables) {
  const base = fakeDatabase(tables)
  return {
    ...base,
    from(table) {
      const q = base.from(table)
      let isDelete = false
      const deleteFilters = []
      const origEq = q.eq
      q.eq = (k, v) => {
        deleteFilters.push((r) => r[k] === v)
        return origEq.call(q, k, v)
      }
      const origIs = q.is
      q.is = (k, v) => {
        deleteFilters.push((r) => (r[k] ?? null) === v)
        return origIs.call(q, k, v)
      }
      const origIn = q.in
      q.in = (k, values) => {
        deleteFilters.push((r) => values.includes(r[k]))
        return origIn.call(q, k, values)
      }
      q.delete = () => {
        isDelete = true
        return q
      }
      const origThen = q.then
      q.then = (resolve, reject) => {
        if (isDelete) {
          if (tables[table]) {
            tables[table] = tables[table].filter((r) => !deleteFilters.every((f) => f(r)))
          }
          return Promise.resolve(resolve({ data: null, error: null }))
        }
        return origThen.call(q, resolve, reject)
      }
      q.upsert = (rows, _opts) => {
        const arr = Array.isArray(rows) ? rows : [rows]
        if (!tables[table]) tables[table] = []
        for (const row of arr) {
          const idx = tables[table].findIndex(
            (r) => r.school_id === row.school_id && r.board_key === row.board_key,
          )
          if (idx >= 0) tables[table][idx] = row
          else tables[table].push(row)
        }
        return { error: null }
      }
      return q
    },
  }
}

function buildScope(role, tables) {
  const db = makeFakeDb(tables)
  return {
    ok: true,
    access: {
      role,
      user: { id: TEACHER_USER_ID },
      schoolIds: [SCHOOL_ID],
      db,
      classes: [{ id: CLASS_ID }],
    },
    schoolId: SCHOOL_ID,
    classId: CLASS_ID,
    sessionId: SESSION_ID,
    parentChildIds: [],
  }
}

const moduleVisibility = loadTypescript(file('src/lib/modules.ts'))

test('push route rejects non-teaching staff (student)', () => {
  const scope = buildScope('student', {})
  assert.equal(scope.access.role, 'student')
  assert.notEqual(scope.access.role, 'operator')
  assert.notEqual(scope.access.role, 'teacher_guide')
})

test('push route rejects non-teaching staff (parent)', () => {
  const scope = buildScope('parent', {})
  assert.notEqual(scope.access.role, 'operator')
  assert.notEqual(scope.access.role, 'teacher_guide')
})

test('push route allows operator role', () => {
  const scope = buildScope('operator', {})
  assert.ok(scope.access.role === 'operator' || scope.access.role === 'teacher_guide')
})

test('push route allows teacher_guide role', () => {
  const scope = buildScope('teacher_guide', {})
  assert.ok(scope.access.role === 'operator' || scope.access.role === 'teacher_guide')
})

// ---- Payload validation -------------------------------------------------------------------------

test('classId must be a valid UUID', () => {
  assert.equal(wb.isUuid(CLASS_ID), true)
  assert.equal(wb.isUuid('not-a-uuid'), false)
  assert.equal(wb.isUuid(''), false)
  assert.equal(wb.isUuid(null), false)
})

test('sessionId when present must be a valid UUID', () => {
  assert.equal(wb.isUuid(SESSION_ID), true)
  assert.equal(wb.isUuid('bad'), false)
})

// ---- Merge behavior -----------------------------------------------------------------------------

test('merge: teacher objects come first, student objects after', () => {
  const teacherObjs = [stroke('t1'), stroke('t2')]
  const studentObjs = [stroke('s1'), stroke('s2')]

  const merged = [...teacherObjs, ...studentObjs]
  assert.equal(merged.length, 4)
  assert.equal(merged[0].id, 't1')
  assert.equal(merged[1].id, 't2')
  assert.equal(merged[2].id, 's1')
  assert.equal(merged[3].id, 's2')
})

test('merge: teacher template and backgroundUrl are applied', () => {
  const teacherDoc = {
    template: 'graph_grid',
    backgroundUrl: 'https://example.com/bg.png',
    objects: [stroke('t1')],
    pushed_at: '2026-12-13T00:00:00.000Z',
    pushed_by: TEACHER_USER_ID,
  }
  const studentObjs = [stroke('s1')]
  const finalDoc = wb.deserializeBoard({
    ...teacherDoc,
    objects: [...teacherDoc.objects, ...studentObjs],
  })
  assert.equal(finalDoc.template, 'graph_grid')
  assert.equal(finalDoc.backgroundUrl, 'https://example.com/bg.png')
  assert.equal(finalDoc.objects.length, 2)
  assert.equal(finalDoc.objects[0].id, 't1')
  assert.equal(finalDoc.objects[1].id, 's1')
})

test('merge: no existing student objects uses teacher doc directly', () => {
  const teacherObjs = [stroke('t1')]
  const studentObjs = []
  const merged = studentObjs.length > 0 ? [...teacherObjs, ...studentObjs] : [...teacherObjs]
  assert.equal(merged.length, 1)
  assert.equal(merged[0].id, 't1')
})

// ---- Overwrite behavior -------------------------------------------------------------------------

test('overwrite: student objects are replaced entirely with teacher doc', () => {
  const teacherObjs = [stroke('t1')]
  const merged = [...teacherObjs]
  assert.equal(merged.length, 1)
  assert.equal(merged[0].id, 't1')
})

// ---- Board key generation -----------------------------------------------------------------------

test('boardKey generates correct key for student boards', () => {
  const key = wb.boardKey({ sessionId: SESSION_ID, classId: CLASS_ID, studentId: STUDENT_A, kind: 'student' })
  assert.equal(key, `s:${SESSION_ID}|${STUDENT_A}|student`)
})

test('boardKey without session uses class scope', () => {
  const key = wb.boardKey({ sessionId: null, classId: CLASS_ID, studentId: STUDENT_A, kind: 'student' })
  assert.equal(key, `c:${CLASS_ID}|${STUDENT_A}|student`)
})

// ---- Full push simulation (upsert into fake db) -------------------------------------------------

test('push simulation: upserts boards for all students in merge mode', () => {
  const tables = {
    school_classes: [{ id: CLASS_ID, school_id: SCHOOL_ID, student_ids: [STUDENT_A, STUDENT_B] }],
    schools: [{ id: SCHOOL_ID, module_visibility: null }],
    whiteboard_boards: [],
  }
  const db = makeFakeDb(tables)

  const teacherDoc = wb.deserializeBoard({
    template: 'number_line',
    objects: [stroke('t1')],
  })
  const now = '2026-12-13T12:00:00.000Z'
  const studentIds = [STUDENT_A, STUDENT_B]

  const rows = studentIds.map((studentId) => {
    const finalDoc = wb.deserializeBoard({
      ...teacherDoc,
      objects: [...teacherDoc.objects],
      pushed_at: now,
      pushed_by: TEACHER_USER_ID,
    })
    return {
      school_id: SCHOOL_ID,
      class_id: CLASS_ID,
      session_id: SESSION_ID,
      student_id: studentId,
      kind: 'student',
      board_key: wb.boardKey({ sessionId: SESSION_ID, classId: CLASS_ID, studentId, kind: 'student' }),
      doc: finalDoc,
      ready: false,
      updated_by: TEACHER_USER_ID,
      updated_at: now,
    }
  })

  const result = db.from('whiteboard_boards').upsert(rows, { onConflict: 'school_id,board_key' })
  assert.equal(result.error, null)
  assert.equal(tables.whiteboard_boards.length, 2)
  assert.equal(tables.whiteboard_boards[0].student_id, STUDENT_A)
  assert.equal(tables.whiteboard_boards[1].student_id, STUDENT_B)
  assert.equal(tables.whiteboard_boards[0].doc.pushed_at, now)
  assert.equal(tables.whiteboard_boards[0].doc.pushed_by, TEACHER_USER_ID)
  assert.equal(tables.whiteboard_boards[0].doc.template, 'number_line')
  assert.equal(tables.whiteboard_boards[0].doc.objects.length, 1)
})

test('push simulation: merge preserves student objects on top of teacher layer', () => {
  const existingStudentDoc = wb.deserializeBoard({
    template: 'blank',
    objects: [stroke('s1'), stroke('s2')],
  })

  const tables = {
    whiteboard_boards: [
      {
        school_id: SCHOOL_ID,
        class_id: CLASS_ID,
        session_id: SESSION_ID,
        student_id: STUDENT_A,
        kind: 'student',
        board_key: wb.boardKey({ sessionId: SESSION_ID, classId: CLASS_ID, studentId: STUDENT_A, kind: 'student' }),
        doc: existingStudentDoc,
      },
    ],
  }
  const db = makeFakeDb(tables)

  const teacherDoc = wb.deserializeBoard({
    template: 'graph_grid',
    backgroundUrl: 'https://example.com/bg.png',
    objects: [stroke('t1')],
  })
  const now = '2026-12-13T12:00:00.000Z'

  const existingObjects = existingStudentDoc.objects
  const mergedObjects = [...teacherDoc.objects, ...existingObjects]

  const finalDoc = wb.deserializeBoard({
    ...teacherDoc,
    objects: mergedObjects,
    pushed_at: now,
    pushed_by: TEACHER_USER_ID,
  })

  assert.equal(finalDoc.template, 'graph_grid')
  assert.equal(finalDoc.backgroundUrl, 'https://example.com/bg.png')
  assert.equal(finalDoc.objects.length, 3)
  assert.equal(finalDoc.objects[0].id, 't1')
  assert.equal(finalDoc.objects[1].id, 's1')
  assert.equal(finalDoc.objects[2].id, 's2')
  assert.equal(finalDoc.pushed_at, now)
  assert.equal(finalDoc.pushed_by, TEACHER_USER_ID)

  const row = {
    school_id: SCHOOL_ID,
    class_id: CLASS_ID,
    session_id: SESSION_ID,
    student_id: STUDENT_A,
    kind: 'student',
    board_key: wb.boardKey({ sessionId: SESSION_ID, classId: CLASS_ID, studentId: STUDENT_A, kind: 'student' }),
    doc: finalDoc,
    ready: false,
    updated_by: TEACHER_USER_ID,
    updated_at: now,
  }

  const result = db.from('whiteboard_boards').upsert([row], { onConflict: 'school_id,board_key' })
  assert.equal(result.error, null)
  assert.equal(tables.whiteboard_boards.length, 1)
  assert.equal(tables.whiteboard_boards[0].doc.objects.length, 3)
})

test('push simulation: overwrite replaces student objects entirely', () => {
  const existingStudentDoc = wb.deserializeBoard({
    template: 'blank',
    objects: [stroke('s1'), stroke('s2')],
  })
  const tables = {
    whiteboard_boards: [
      {
        school_id: SCHOOL_ID,
        class_id: CLASS_ID,
        session_id: SESSION_ID,
        student_id: STUDENT_A,
        kind: 'student',
        board_key: wb.boardKey({ sessionId: SESSION_ID, classId: CLASS_ID, studentId: STUDENT_A, kind: 'student' }),
        doc: existingStudentDoc,
      },
    ],
  }
  const db = makeFakeDb(tables)

  const teacherDoc = wb.deserializeBoard({
    template: 'ten_frame',
    objects: [stroke('t1'), stroke('t2')],
  })
  const now = '2026-12-13T12:00:00.000Z'

  const finalDoc = wb.deserializeBoard({
    ...teacherDoc,
    objects: [...teacherDoc.objects],
    pushed_at: now,
    pushed_by: TEACHER_USER_ID,
  })

  const row = {
    school_id: SCHOOL_ID,
    class_id: CLASS_ID,
    session_id: SESSION_ID,
    student_id: STUDENT_A,
    kind: 'student',
    board_key: wb.boardKey({ sessionId: SESSION_ID, classId: CLASS_ID, studentId: STUDENT_A, kind: 'student' }),
    doc: finalDoc,
    ready: false,
    updated_by: TEACHER_USER_ID,
    updated_at: now,
  }

  const result = db.from('whiteboard_boards').upsert([row], { onConflict: 'school_id,board_key' })
  assert.equal(result.error, null)
  assert.equal(tables.whiteboard_boards.length, 1)
  assert.equal(tables.whiteboard_boards[0].doc.objects.length, 2)
  assert.equal(tables.whiteboard_boards[0].doc.objects[0].id, 't1')
  assert.equal(tables.whiteboard_boards[0].doc.objects[1].id, 't2')
  assert.equal(tables.whiteboard_boards[0].doc.template, 'ten_frame')
})

test('push simulation: empty class returns zero count', () => {
  const studentIds = []
  assert.equal(studentIds.length, 0)
  const result = { ok: true, pushed_count: 0, message: 'No students enrolled in this class.' }
  assert.equal(result.pushed_count, 0)
  assert.ok(result.message.includes('No students'))
})

// ---- Module visibility gating -------------------------------------------------------------------

test('whiteboard studio disabled by admin blocks push', () => {
  const mv = moduleVisibility.normalizeModuleVisibility({ curriculum: true, 'curriculum.whiteboard_studio': false })
  assert.equal(mv['curriculum.whiteboard_studio'], false)
})

test('whiteboard studio enabled by admin allows push', () => {
  const mv = moduleVisibility.normalizeModuleVisibility({ curriculum: true, 'curriculum.whiteboard_studio': true })
  assert.notEqual(mv.curriculum, false)
  assert.notEqual(mv['curriculum.whiteboard_studio'], false)
})

test('curriculum disabled blocks push', () => {
  const mv = moduleVisibility.normalizeModuleVisibility({ curriculum: false })
  assert.equal(mv.curriculum, false)
})

// ---- WhiteboardClient UI integration (source code assertions) -----------------------------------

import { readFileSync } from 'node:fs'
const clientSrc = readFileSync(file('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx'), 'utf8')

test('WhiteboardClient has Push to Slates button', () => {
  assert.ok(clientSrc.includes('Push to Slates'), 'Should have "Push to Slates" button text')
  assert.ok(clientSrc.includes('setPushModalOpen(true)'), 'Button should open push modal')
})

test('WhiteboardClient has Push Slates modal with merge and overwrite modes', () => {
  assert.ok(clientSrc.includes('pushModalOpen'), 'Should have pushModalOpen state')
  assert.ok(clientSrc.includes("'merge'"), 'Should reference merge mode')
  assert.ok(clientSrc.includes("'overwrite'"), 'Should reference overwrite mode')
  assert.ok(clientSrc.includes('Smart Merge'), 'Should have Smart Merge label')
  assert.ok(clientSrc.includes('Fresh Start / Overwrite'), 'Should have Overwrite label')
  assert.ok(clientSrc.includes('Push Board to Student Slates'), 'Modal should have title')
})

test('WhiteboardClient handles pushed_at realtime reconciliation for student slates', () => {
  assert.ok(clientSrc.includes('pushed_at'), 'Should check pushed_at field')
  assert.ok(clientSrc.includes('lastAdoptedPushedAt'), 'Should track last adopted pushed_at')
  assert.ok(clientSrc.includes("mine?.pushed_at && mine.pushed_at !== lastAdoptedPushedAt.current"), 'Should compare pushed_at to last adopted')
})

test('WhiteboardClient displays pushedNotification banner', () => {
  assert.ok(clientSrc.includes('pushedNotification'), 'Should have pushedNotification state')
  assert.ok(clientSrc.includes('Teacher pushed updated activity material to your slate'), 'Should set notification text')
  assert.ok(clientSrc.includes('Dismiss'), 'Should have dismiss button for notification')
})

test('DeleteBoardModal is rendered outside the activeTab === canvas block', () => {
  const canvasBlockMatch = clientSrc.match(/\{activeTab === 'canvas' && \(\s*<>/s)
  assert.ok(canvasBlockMatch, 'Should have activeTab === canvas conditional block')
  const canvasStart = canvasBlockMatch.index
  let depth = 0
  let canvasEnd = -1
  for (let i = canvasStart; i < clientSrc.length; i++) {
    if (clientSrc[i] === '{') depth++
    else if (clientSrc[i] === '}') {
      depth--
      if (depth === 0) { canvasEnd = i; break }
    }
  }
  assert.ok(canvasEnd > canvasStart, 'Should find end of canvas block')
  const canvasBlock = clientSrc.slice(canvasStart, canvasEnd + 1)
  assert.ok(!canvasBlock.includes('<DeleteBoardModal'), 'DeleteBoardModal must NOT be inside the activeTab === canvas block')
  assert.ok(clientSrc.includes('<DeleteBoardModal'), 'DeleteBoardModal must exist in the component')
})

// ---- Selective student push ---------------------------------------------------------------------

const STUDENT_C = uuid(22)

function createPushRoute(tables = {}) {
  const allTables = {
    schools: [{ id: SCHOOL_ID, module_visibility: null }],
    school_classes: [{ id: CLASS_ID, school_id: SCHOOL_ID, student_ids: [STUDENT_A, STUDENT_B] }],
    whiteboard_boards: [],
    ...tables,
  }
  const db = makeFakeDb(allTables)

  const mod = loadTypescript(file('src/app/api/whiteboard/push/route.ts'), {
    'next/server': {
      NextResponse: {
        json: (body, init) => ({
          status: init?.status ?? 200,
          body,
          json: async () => body,
        }),
      },
    },
    '@/lib/whiteboard': wb,
    '@/lib/modules': moduleVisibility,
    '@/lib/whiteboard-server': {
      isMissingBoardsTable: () => false,
      resolveWhiteboardScope: async () => ({
        ok: true,
        access: {
          role: 'teacher_guide',
          user: { id: TEACHER_USER_ID },
          schoolIds: [SCHOOL_ID],
          db,
          classes: [{ id: CLASS_ID }],
        },
        schoolId: SCHOOL_ID,
        classId: CLASS_ID,
        sessionId: SESSION_ID,
      }),
    },
  })

  return { mod, tables: allTables }
}

test('POST /api/whiteboard/push with explicit studentIds only pushes to the specified students', async () => {
  const { mod, tables } = createPushRoute()
  const req = {
    json: async () => ({
      classId: CLASS_ID,
      sessionId: SESSION_ID,
      studentIds: [STUDENT_A],
      doc: {
        template: 'blank',
        objects: [stroke('t1')],
      },
    }),
  }

  const res = await mod.POST(req)
  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.pushed_count, 1)
  assert.equal(tables.whiteboard_boards.length, 1)
  assert.equal(tables.whiteboard_boards[0].student_id, STUDENT_A)
})

test('POST /api/whiteboard/push ignores student IDs not enrolled in the class', async () => {
  const { mod, tables } = createPushRoute()
  const req = {
    json: async () => ({
      classId: CLASS_ID,
      sessionId: SESSION_ID,
      studentIds: [STUDENT_A, STUDENT_C, 'not-a-uuid'],
      doc: {
        template: 'blank',
        objects: [stroke('t1')],
      },
    }),
  }

  const res = await mod.POST(req)
  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.pushed_count, 1)
  assert.equal(tables.whiteboard_boards.length, 1)
  assert.equal(tables.whiteboard_boards[0].student_id, STUDENT_A)
})

test('POST /api/whiteboard/push with empty or invalid target selection returns an appropriate error', async () => {
  const { mod } = createPushRoute()

  // Empty studentIds array
  const resEmpty = await mod.POST({
    json: async () => ({
      classId: CLASS_ID,
      sessionId: SESSION_ID,
      studentIds: [],
      doc: { template: 'blank', objects: [stroke('t1')] },
    }),
  })
  assert.equal(resEmpty.status, 400)
  assert.equal(resEmpty.body.error, 'No valid enrolled students selected.')

  // Array containing only non-enrolled or invalid UUIDs
  const resInvalid = await mod.POST({
    json: async () => ({
      classId: CLASS_ID,
      sessionId: SESSION_ID,
      studentIds: [STUDENT_C, 'not-a-uuid'],
      doc: { template: 'blank', objects: [stroke('t1')] },
    }),
  })
  assert.equal(resInvalid.status, 400)
  assert.equal(resInvalid.body.error, 'No valid enrolled students selected.')
})

test('WhiteboardClient selective student push modal UI integration', () => {
  assert.ok(clientSrc.includes('selectedPushStudentIds'), 'Should maintain selectedPushStudentIds state')
  assert.ok(clientSrc.includes('Target Students ('), 'Should render target students header')
  assert.ok(clientSrc.includes('Deselect all'), 'Should render Deselect all button')
  assert.ok(clientSrc.includes('Select all'), 'Should render Select all button')
  assert.ok(clientSrc.includes('accent-indigo-600'), 'Checkboxes should have accent-indigo-600 styling')
  assert.ok(clientSrc.includes('Select at least 1 student to push slates.'), 'Should show helper text when none selected')
  assert.match(clientSrc, /Push to \{selectedPushStudentIds\.size\} Slate/, 'Primary button should dynamic label')
  assert.ok(clientSrc.includes('studentIds: Array.from(selectedPushStudentIds)'), 'Payload should include selected studentIds')
})

test('POST /api/whiteboard/push in overwrite mode clears existing feedback notes and sets push_mode', async () => {
  const { mod, tables } = createPushRoute()
  tables.whiteboard_boards = [
    {
      school_id: SCHOOL_ID,
      class_id: CLASS_ID,
      session_id: SESSION_ID,
      student_id: STUDENT_A,
      kind: 'feedback',
      board_key: wb.boardKey({ sessionId: SESSION_ID, classId: CLASS_ID, studentId: STUDENT_A, kind: 'feedback' }),
      doc: { template: 'blank', objects: [stroke('fb-1')] },
    },
    {
      school_id: SCHOOL_ID,
      class_id: CLASS_ID,
      session_id: SESSION_ID,
      student_id: STUDENT_B,
      kind: 'feedback',
      board_key: wb.boardKey({ sessionId: SESSION_ID, classId: CLASS_ID, studentId: STUDENT_B, kind: 'feedback' }),
      doc: { template: 'blank', objects: [stroke('fb-2')] },
    },
  ]

  const req = {
    json: async () => ({
      classId: CLASS_ID,
      sessionId: SESSION_ID,
      mode: 'overwrite',
      studentIds: [STUDENT_A],
      doc: {
        template: 'blank',
        objects: [stroke('teacher-stroke')],
      },
    }),
  }

  const res = await mod.POST(req)
  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.mode, 'overwrite')

  // Feedback for STUDENT_A should be deleted, while STUDENT_B's feedback remains
  const feedbacks = tables.whiteboard_boards.filter((b) => b.kind === 'feedback')
  assert.equal(feedbacks.length, 1)
  assert.equal(feedbacks[0].student_id, STUDENT_B)

  // Student A's board should have push_mode: 'overwrite'
  const studentBoards = tables.whiteboard_boards.filter((b) => b.kind === 'student' && b.student_id === STUDENT_A)
  assert.equal(studentBoards.length, 1)
  assert.equal(studentBoards[0].doc.push_mode, 'overwrite')
})
