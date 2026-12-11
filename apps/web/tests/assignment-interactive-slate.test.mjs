import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

// Load modules via loadTypescript
const td = loadTypescript(path.join(root, 'src/lib/template-doctor.ts'))
const wb = loadTypescript(path.join(root, 'src/lib/whiteboard.ts'))

// ─── In-Progress Detection Logic (Requirement 5) ─────────────────────────────

/**
 * Determines if a student has active draft work on an interactive whiteboard/slate.
 * An active draft exists when the student has not yet submitted (status === 'not_submitted'
 * or 'draft') but has drawn one or more strokes/objects on the board document.
 *
 * @param {Record<string, unknown> | null | undefined} submission
 * @returns {boolean}
 */
export function hasActiveDraftSlate(submission) {
  if (!submission || typeof submission !== 'object' || Array.isArray(submission)) return false
  const status = submission.status || 'not_submitted'
  if (status !== 'not_submitted' && status !== 'draft') return false

  const quizAnswers = submission.quiz_answers
  if (!quizAnswers || typeof quizAnswers !== 'object' || Array.isArray(quizAnswers)) return false

  const boardDoc = quizAnswers._board_doc
  if (!boardDoc || typeof boardDoc !== 'object' || Array.isArray(boardDoc)) return false

  const objects = boardDoc.objects
  return Array.isArray(objects) && objects.length > 0
}

// ─── 1. Template Material Detection & Whiteboard Annotation Flag ─────────────

test('detectTemplateType: identifies .pdf files from direct URL', () => {
  assert.equal(td.detectTemplateType('https://example.com/curriculum/fractions-worksheet.pdf'), 'pdf')
})

test('detectTemplateType: identifies .pdf with query strings and case insensitivity', () => {
  assert.equal(td.detectTemplateType('https://example.com/worksheet.PDF?download=1&v=2'), 'pdf')
})

test('detectTemplateType: identifies .pdf from learning-files path and title hint', () => {
  assert.equal(td.detectTemplateType('/api/learning-files/doc-12345?preview=1', 'algebra-practice.pdf'), 'pdf')
  assert.equal(td.detectTemplateType('/api/learning-files/doc-67890.pdf'), 'pdf')
})

test('detectTemplateType: identifies image files (.png, .jpg, .jpeg, .webp, .svg)', () => {
  assert.equal(td.detectTemplateType('https://example.com/assets/mind-map.png'), 'image')
  assert.equal(td.detectTemplateType('https://example.com/assets/biology-cell.jpg'), 'image')
  assert.equal(td.detectTemplateType('https://example.com/assets/photo.jpeg?size=large'), 'image')
  assert.equal(td.detectTemplateType('https://example.com/assets/diagram.webp'), 'image')
  assert.equal(td.detectTemplateType('https://example.com/assets/grid.svg'), 'image')
})

test('detectTemplateType: identifies image files from learning-files path with title hint', () => {
  assert.equal(td.detectTemplateType('/api/learning-files/img-999', 'worksheet-diagram.png'), 'image')
  assert.equal(td.detectTemplateType('/api/learning-files/img-888', 'historical-map.jpg'), 'image')
})

test('detectTemplateType: identifies Google Docs templates', () => {
  assert.equal(
    td.detectTemplateType('https://docs.google.com/document/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit?usp=sharing'),
    'google_docs',
  )
})

test('createTemplateMaterial: sets allow_whiteboard_annotation: true for PDF worksheet', () => {
  const material = td.createTemplateMaterial({
    title: 'Fractions Worksheet.pdf',
    url: '/api/learning-files/test-123.pdf',
    type: 'pdf',
    allowCopy: true,
    allowWhiteboardAnnotation: true,
  })

  assert.equal(material.type, 'pdf')
  assert.equal(material.title, 'Fractions Worksheet.pdf')
  assert.equal(material.url, '/api/learning-files/test-123.pdf')
  assert.equal(material.allow_whiteboard_annotation, true)
  assert.equal(material.allow_copy, true)
})

test('createTemplateMaterial: sets allow_whiteboard_annotation: true for Image worksheet', () => {
  const material = td.createTemplateMaterial({
    title: 'Cell Labeling Activity.png',
    url: '/api/learning-files/cell-456.png',
    type: 'image',
    allowCopy: true,
    allowWhiteboardAnnotation: true,
  })

  assert.equal(material.type, 'image')
  assert.equal(material.title, 'Cell Labeling Activity.png')
  assert.equal(material.url, '/api/learning-files/cell-456.png')
  assert.equal(material.allow_whiteboard_annotation, true)
})

test('createTemplateMaterial: allow_whiteboard_annotation defaults to false when omitted', () => {
  const material = td.createTemplateMaterial({
    title: 'Reference Article.pdf',
    url: 'https://example.com/article.pdf',
  })
  assert.equal(material.allow_whiteboard_annotation, false)
})

test('AssignmentsClient: file upload automatically configures allowWhiteboardAnnotation: true for uploaded files', () => {
  const src = readSource('src/app/(dashboard)/assignments/AssignmentsClient.tsx')
  assert.match(src, /allowWhiteboardAnnotation:\s*true/)
  assert.match(src, /handleBuilderFileUpload/)
})

// ─── 2. BoardDoc Creation, Objects, and Serialization Round-Trip ─────────────

test('createEmptyBoard: initializes board with a backgroundUrl (e.g. learning file PDF)', () => {
  const backgroundUrl = '/api/learning-files/test-123.pdf'
  const board = wb.createEmptyBoard('blank', undefined, 'Interactive Worksheet', backgroundUrl)

  assert.equal(board.v, 1)
  assert.equal(board.width, wb.BOARD_WIDTH)
  assert.equal(board.height, wb.BOARD_HEIGHT)
  assert.equal(board.template, 'blank')
  assert.equal(board.title, 'Interactive Worksheet')
  assert.equal(board.backgroundUrl, backgroundUrl)
  assert.deepEqual(board.objects, [])
})

test('BoardDoc: adding pen strokes, highlighter strokes, and text objects', () => {
  const board = wb.createEmptyBoard('blank', undefined, 'Math Slate', '/api/learning-files/test-123.pdf')

  // 1. Pen stroke (drawing on worksheet)
  const penStroke = wb.cleanObject({
    id: 'pen-stroke-1',
    type: 'stroke',
    tool: 'pen',
    color: '#0f172a',
    width: 4,
    points: [120, 200, 130, 210, 145, 225],
  }, 0)
  assert.ok(penStroke)
  assert.equal(penStroke.type, 'stroke')
  assert.equal(penStroke.tool, 'pen')
  assert.equal(penStroke.color, '#0f172a')
  assert.equal(penStroke.width, 4)

  // 2. Highlighter stroke (highlighting a question)
  const highlighterStroke = wb.cleanObject({
    id: 'highlighter-1',
    type: 'stroke',
    tool: 'highlighter',
    color: '#fbbf24',
    width: 24,
    points: [100, 150, 250, 150],
  }, 1)
  assert.ok(highlighterStroke)
  assert.equal(highlighterStroke.type, 'stroke')
  assert.equal(highlighterStroke.tool, 'highlighter')
  assert.equal(highlighterStroke.color, '#fbbf24')
  assert.equal(highlighterStroke.width, 24)

  // 3. Text answer object
  const textObject = wb.cleanObject({
    id: 'text-ans-1',
    type: 'text',
    variant: 'text',
    color: '#0f172a',
    x: 150,
    y: 300,
    text: 'Student Answer: x = 14.5',
    size: 28,
  }, 2)
  assert.ok(textObject)
  assert.equal(textObject.type, 'text')
  assert.equal(textObject.text, 'Student Answer: x = 14.5')
  assert.equal(textObject.size, 28)

  // 4. Sticky note annotation
  const stickyObject = wb.cleanObject({
    id: 'sticky-note-1',
    type: 'text',
    variant: 'sticky',
    color: '#fef08a',
    x: 400,
    y: 100,
    text: 'Check units in step 2',
    size: 24,
  }, 3)
  assert.ok(stickyObject)
  assert.equal(stickyObject.variant, 'sticky')

  board.objects.push(penStroke, highlighterStroke, textObject, stickyObject)
  assert.equal(board.objects.length, 4)
})

test('BoardDoc serialization: deserializeBoard / serializeBoard round-trips cleanly with backgroundUrl intact', () => {
  const bgUrl = '/api/learning-files/worksheet-geom-2024.pdf'
  const originalDoc = wb.createEmptyBoard('blank', undefined, 'Geometry Worksheet', bgUrl)

  originalDoc.objects.push(
    {
      id: 'p1',
      type: 'stroke',
      tool: 'pen',
      color: '#0f172a',
      width: 4,
      points: [50, 50, 100, 100, 150, 120],
    },
    {
      id: 'h1',
      type: 'stroke',
      tool: 'highlighter',
      color: '#fbbf24',
      width: 20,
      points: [200, 300, 400, 300],
    },
    {
      id: 't1',
      type: 'text',
      variant: 'text',
      color: '#0f172a',
      x: 220,
      y: 350,
      text: 'Area = 1/2 * base * height',
      size: 32,
    },
  )

  const serialized = wb.serializeBoard(originalDoc)
  assert.equal(typeof serialized, 'string')

  const parsed = wb.deserializeBoard(serialized)
  assert.equal(parsed.backgroundUrl, bgUrl)
  assert.equal(parsed.template, 'blank')
  assert.equal(parsed.objects.length, 3)

  // Verify pen stroke integrity
  assert.deepEqual(parsed.objects[0], {
    id: 'p1',
    type: 'stroke',
    tool: 'pen',
    color: '#0f172a',
    width: 4,
    points: [50, 50, 100, 100, 150, 120],
  })

  // Verify highlighter stroke integrity
  assert.deepEqual(parsed.objects[1], {
    id: 'h1',
    type: 'stroke',
    tool: 'highlighter',
    color: '#fbbf24',
    width: 20,
    points: [200, 300, 400, 300],
  })

  // Verify text object integrity
  assert.deepEqual(parsed.objects[2], {
    id: 't1',
    type: 'text',
    variant: 'text',
    color: '#0f172a',
    x: 220,
    y: 350,
    text: 'Area = 1/2 * base * height',
    size: 32,
  })
})

test('BoardDoc serialization: supports base64 data:image backgroundUrls', () => {
  const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const doc = wb.createEmptyBoard('blank', undefined, 'Snapshot Background', dataUrl)
  const roundTripped = wb.deserializeBoard(wb.serializeBoard(doc))
  assert.equal(roundTripped.backgroundUrl, dataUrl)
})

test('deserializeBoard: gracefully handles malformed inputs without throwing', () => {
  assert.deepEqual(wb.deserializeBoard('not-json'), wb.createEmptyBoard())
  assert.deepEqual(wb.deserializeBoard(null), wb.createEmptyBoard())
  assert.deepEqual(wb.deserializeBoard(123), wb.createEmptyBoard())
  assert.deepEqual(wb.deserializeBoard([]), wb.createEmptyBoard())
})

// ─── 3. Draft Saving Payload Validation ──────────────────────────────────────

test('draft saving: validates PATCH payload structure for boardDoc and snapshotUrl', () => {
  const sampleBoardDoc = {
    v: 1,
    width: 1200,
    height: 800,
    template: 'blank',
    backgroundUrl: '/api/learning-files/test-123.pdf',
    objects: [
      {
        id: 's1',
        type: 'stroke',
        tool: 'pen',
        color: '#0f172a',
        width: 4,
        points: [10, 20, 30, 40],
      },
    ],
  }
  const sampleSnapshotUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

  // Simulated valid PATCH payload
  const validPayload = {
    boardDoc: sampleBoardDoc,
    snapshotUrl: sampleSnapshotUrl,
  }

  // Helper simulating the validation and merging logic in /api/assignments/[id]/submissions/draft
  function validateAndProcessDraftPayload(body, prevAnswers = {}) {
    if (!body || typeof body !== 'object') throw new Error('Send the draft as JSON.')
    const { studentWorkLink, studentCanvasId, boardDoc, snapshotUrl } = body

    if (studentWorkLink !== undefined && studentWorkLink !== null && typeof studentWorkLink !== 'string') {
      throw new Error('studentWorkLink must be a string.')
    }
    if (boardDoc !== undefined && boardDoc !== null && (typeof boardDoc !== 'object' || Array.isArray(boardDoc))) {
      throw new Error('boardDoc must be an object.')
    }
    if (snapshotUrl !== undefined && snapshotUrl !== null && typeof snapshotUrl !== 'string') {
      throw new Error('snapshotUrl must be a string.')
    }

    const updatedAnswers = { ...prevAnswers }
    if (typeof studentWorkLink === 'string') updatedAnswers._work_link = studentWorkLink
    if (typeof studentCanvasId === 'string') updatedAnswers._canvas_id = studentCanvasId
    if (boardDoc && typeof boardDoc === 'object' && !Array.isArray(boardDoc)) updatedAnswers._board_doc = boardDoc
    if (typeof snapshotUrl === 'string') updatedAnswers._snapshot_url = snapshotUrl

    return updatedAnswers
  }

  // 1. Success case: boardDoc and snapshotUrl stored properly
  const updated = validateAndProcessDraftPayload(validPayload, { _work_link: 'https://docs.google.com/doc/1' })
  assert.equal(updated._work_link, 'https://docs.google.com/doc/1')
  assert.deepEqual(updated._board_doc, sampleBoardDoc)
  assert.equal(updated._snapshot_url, sampleSnapshotUrl)

  // 2. Error case: boardDoc must be an object
  assert.throws(
    () => validateAndProcessDraftPayload({ boardDoc: 'invalid-string' }),
    /boardDoc must be an object/,
  )
  assert.throws(
    () => validateAndProcessDraftPayload({ boardDoc: ['array', 'not', 'allowed'] }),
    /boardDoc must be an object/,
  )

  // 3. Error case: snapshotUrl must be a string
  assert.throws(
    () => validateAndProcessDraftPayload({ snapshotUrl: { not: 'a string' } }),
    /snapshotUrl must be a string/,
  )
})

test('draft route source: confirms boardDoc and snapshotUrl handling in draft/route.ts', () => {
  const src = readSource('src/app/api/assignments/[id]/submissions/draft/route.ts')
  assert.match(src, /boardDoc/)
  assert.match(src, /snapshotUrl/)
  assert.match(src, /_board_doc/)
  assert.match(src, /_snapshot_url/)
  assert.match(src, /boardDoc must be an object/)
  assert.match(src, /snapshotUrl must be a string/)
})

// ─── 4. Submission Payload Validation ────────────────────────────────────────

test('submission payload: validates POST payload for whiteboard_drawing with boardDoc and snapshot attachment', () => {
  const boardDoc = wb.createEmptyBoard('blank', undefined, 'Annotated Exercise', '/api/learning-files/test-123.pdf')
  boardDoc.objects.push({
    id: 's1',
    type: 'stroke',
    tool: 'pen',
    color: '#0f172a',
    width: 4,
    points: [100, 100, 150, 150],
  })

  const snapshotDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

  // Client POST payload
  const postPayload = {
    submission_type: 'whiteboard_drawing',
    content: JSON.stringify(boardDoc),
    attachments: [
      {
        file_name: 'annotated_worksheet.png',
        url: snapshotDataUrl,
        mime_type: 'image/png',
      },
    ],
    boardDoc,
  }

  // Simulation of /api/assignments/[id]/submit logic
  function processSubmitPayload(body) {
    const { submission_type, content, attachments, boardDoc } = body
    const subType = typeof submission_type === 'string' ? submission_type : 'text'
    const responseValue = typeof content === 'string' ? content : ''

    const mappedAttachments = Array.isArray(attachments)
      ? attachments.map((a) => ({
          name: typeof a.file_name === 'string' ? a.file_name : '',
          url: typeof a.url === 'string' ? a.url : '',
          size: typeof a.file_size === 'number' ? a.file_size : undefined,
          type: typeof a.mime_type === 'string' ? a.mime_type : undefined,
        }))
      : []

    const quizAnswers = {}
    if (boardDoc && typeof boardDoc === 'object' && !Array.isArray(boardDoc)) {
      quizAnswers._board_doc = boardDoc
    }

    return {
      submission_type: subType,
      response: responseValue,
      attachments: mappedAttachments,
      quiz_answers: quizAnswers,
      status: 'submitted',
    }
  }

  const result = processSubmitPayload(postPayload)

  // Verifications
  assert.equal(result.submission_type, 'whiteboard_drawing')
  assert.equal(result.status, 'submitted')

  // 1. Parsing response as BoardDoc
  const parsedBoard = wb.deserializeBoard(result.response)
  assert.equal(parsedBoard.backgroundUrl, '/api/learning-files/test-123.pdf')
  assert.equal(parsedBoard.objects.length, 1)
  assert.equal(parsedBoard.objects[0].id, 's1')

  // 2. Verifying quiz_answers._board_doc structure
  assert.deepEqual(result.quiz_answers._board_doc, boardDoc)

  // 3. Extracting and validating attachments
  assert.equal(result.attachments.length, 1)
  const att = result.attachments[0]
  assert.equal(att.name, 'annotated_worksheet.png')
  assert.equal(att.type, 'image/png')
  assert.equal(att.url, snapshotDataUrl)
})

test('submit route source: confirms boardDoc capture in submit/route.ts', () => {
  const src = readSource('src/app/api/assignments/[id]/submit/route.ts')
  assert.match(src, /boardDoc/)
  assert.match(src, /quizAnswers\._board_doc\s*=\s*boardDoc/)
})

// ─── 5. In-Progress Detection Logic ──────────────────────────────────────────

test('hasActiveDraftSlate: returns true when status is not_submitted with active board objects', () => {
  const submission = {
    id: 'sub-1',
    status: 'not_submitted',
    quiz_answers: {
      _board_doc: {
        v: 1,
        objects: [{ id: 'stroke-1', type: 'stroke', points: [1, 2, 3, 4] }],
      },
    },
  }
  assert.equal(hasActiveDraftSlate(submission), true)
})

test('hasActiveDraftSlate: returns true when status is draft with active board objects', () => {
  const submission = {
    id: 'sub-2',
    status: 'draft',
    quiz_answers: {
      _board_doc: {
        v: 1,
        objects: [{ id: 'text-1', type: 'text', text: 'Work in progress' }],
      },
    },
  }
  assert.equal(hasActiveDraftSlate(submission), true)
})

test('hasActiveDraftSlate: returns false when board objects array is empty', () => {
  const submission = {
    id: 'sub-3',
    status: 'not_submitted',
    quiz_answers: {
      _board_doc: {
        v: 1,
        objects: [],
      },
    },
  }
  assert.equal(hasActiveDraftSlate(submission), false)
})

test('hasActiveDraftSlate: returns false when _board_doc is missing or quiz_answers is empty', () => {
  assert.equal(hasActiveDraftSlate({ status: 'not_submitted', quiz_answers: {} }), false)
  assert.equal(hasActiveDraftSlate({ status: 'not_submitted', quiz_answers: null }), false)
  assert.equal(hasActiveDraftSlate({ status: 'not_submitted' }), false)
})

test('hasActiveDraftSlate: returns false when work has already been submitted or reviewed', () => {
  const submitted = {
    status: 'submitted',
    quiz_answers: {
      _board_doc: {
        objects: [{ id: 's1' }],
      },
    },
  }
  const reviewed = {
    status: 'reviewed',
    quiz_answers: {
      _board_doc: {
        objects: [{ id: 's1' }],
      },
    },
  }
  assert.equal(hasActiveDraftSlate(submitted), false)
  assert.equal(hasActiveDraftSlate(reviewed), false)
})

test('hasActiveDraftSlate: safely handles malformed or non-object submissions without throwing', () => {
  assert.equal(hasActiveDraftSlate(null), false)
  assert.equal(hasActiveDraftSlate(undefined), false)
  assert.equal(hasActiveDraftSlate('bad-input'), false)
  assert.equal(hasActiveDraftSlate([]), false)
  assert.equal(hasActiveDraftSlate({ status: 'not_submitted', quiz_answers: { _board_doc: 'string' } }), false)
  assert.equal(hasActiveDraftSlate({ status: 'not_submitted', quiz_answers: { _board_doc: { objects: 'not-array' } } }), false)
})

test('hasActiveDraftSlate: filters assignment roster accurately to find in-progress students', () => {
  const roster = [
    {
      studentId: 'student-1',
      studentName: 'Alice',
      status: 'submitted',
      quiz_answers: { _board_doc: { objects: [{ id: 'o1' }] } },
    },
    {
      studentId: 'student-2',
      studentName: 'Bob',
      status: 'not_submitted',
      quiz_answers: {},
    },
    {
      studentId: 'student-3',
      studentName: 'Charlie',
      status: 'not_submitted',
      quiz_answers: {
        _board_doc: {
          backgroundUrl: '/api/learning-files/math-worksheet.pdf',
          objects: [
            { id: 's1', type: 'stroke', points: [10, 20, 30, 40] },
            { id: 't1', type: 'text', text: 'Answer = 42' },
          ],
        },
      },
    },
    {
      studentId: 'student-4',
      studentName: 'Dana',
      status: 'draft',
      quiz_answers: {
        _board_doc: {
          objects: [{ id: 's2', type: 'stroke', points: [5, 5, 10, 10] }],
        },
      },
    },
    {
      studentId: 'student-5',
      studentName: 'Evan',
      status: 'reviewed',
      quiz_answers: null,
    },
  ]

  const inProgressStudents = roster.filter((student) => hasActiveDraftSlate(student))

  assert.equal(inProgressStudents.length, 2)
  assert.deepEqual(
    inProgressStudents.map((s) => s.studentName),
    ['Charlie', 'Dana'],
  )
})
