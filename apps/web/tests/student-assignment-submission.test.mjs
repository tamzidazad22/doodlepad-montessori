import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

// A fakeDatabase that also implements upsert (not in the base helper).
// After upsert, filters are reset to match only the upserted row so that
// the subsequent .select().single() chain returns the saved record.
function fakeDbWithUpsert(tables) {
  return {
    from(table) {
      let filters = [], patch = null, single = false, optional = false
      const q = {
        select() { return q },
        eq(k, v) { filters.push((r) => r[k] === v); return q },
        neq(k, v) { filters.push((r) => r[k] !== v); return q },
        maybeSingle() { single = true; optional = true; return q },
        single() { single = true; return q },
        order() { return q },
        limit() { return q },
        insert(rows) {
          const arr = Array.isArray(rows) ? rows : [rows]
          if (!tables[table]) tables[table] = []
          for (const row of arr) tables[table].push(row)
          return q
        },
        update(v) { patch = v; return q },
        upsert(rows, _opts) {
          const arr = Array.isArray(rows) ? rows : [rows]
          if (!tables[table]) tables[table] = []
          filters = []
          for (const row of arr) {
            const idx = tables[table].findIndex(
              (r) => r.assignment_id === row.assignment_id && r.student_id === row.student_id,
            )
            if (idx >= 0) {
              Object.assign(tables[table][idx], row)
              const ref = tables[table][idx]
              filters.push((r) => r === ref)
            } else {
              const newRow = { id: `id-${Math.random().toString(36).slice(2)}`, ...row }
              tables[table].push(newRow)
              filters.push((r) => r === newRow)
            }
          }
          return q
        },
        then(resolve) {
          const rows = (tables[table] || []).filter((r) => filters.every((f) => f(r)))
          if (patch) rows.forEach((r) => Object.assign(r, patch))
          return Promise.resolve(
            resolve({
              data: single ? (rows[0] ?? null) : rows,
              error:
                single && (rows.length > 1 || (!optional && rows.length !== 1))
                  ? { message: 'Record not found' }
                  : null,
            }),
          )
        },
      }
      return q
    },
  }
}

const lib = loadTypescript(file('src/lib/assignments-server.ts'))
const { createSubmission, fetchStudentSubmission, gradeSubmission } = lib

// ---------------------------------------------------------------------------
// 1. createSubmission — text type
// ---------------------------------------------------------------------------
test('createSubmission stores a text submission', async () => {
  const tables = { assignment_submissions: [] }
  const db = fakeDbWithUpsert(tables)
  const result = await createSubmission(db, {
    assignment_id: 'a1',
    student_id: 's1',
    school_id: 'sc1',
    submission_type: 'text',
    response: 'Hello world',
    attachments: [],
    quiz_answers: {},
  })
  assert.equal(result.assignment_id, 'a1')
  assert.equal(result.submission_type, 'text')
  assert.equal(result.response, 'Hello world')
  assert.equal(tables.assignment_submissions.length, 1)
})

// ---------------------------------------------------------------------------
// 2. createSubmission — file attachment
// ---------------------------------------------------------------------------
test('createSubmission stores file attachment metadata', async () => {
  const tables = { assignment_submissions: [] }
  const db = fakeDbWithUpsert(tables)
  const attachment = { name: 'hw.pdf', url: 'https://example.com/hw.pdf', size: 1024, type: 'application/pdf' }
  const result = await createSubmission(db, {
    assignment_id: 'a2',
    student_id: 's1',
    school_id: 'sc1',
    submission_type: 'file',
    response: '',
    attachments: [attachment],
    quiz_answers: {},
  })
  assert.equal(result.submission_type, 'file')
  assert.ok(Array.isArray(result.attachments))
  assert.equal(result.attachments.length, 1)
  assert.equal(result.attachments[0].name, 'hw.pdf')
  assert.equal(result.attachments[0].url, 'https://example.com/hw.pdf')
})

// ---------------------------------------------------------------------------
// 3. createSubmission — quiz answers
// ---------------------------------------------------------------------------
test('createSubmission stores quiz answers', async () => {
  const tables = { assignment_submissions: [] }
  const db = fakeDbWithUpsert(tables)
  const result = await createSubmission(db, {
    assignment_id: 'a3',
    student_id: 's1',
    school_id: 'sc1',
    submission_type: 'quiz',
    response: '',
    attachments: [],
    quiz_answers: { q1: 'answer A', q2: 'B' },
  })
  assert.equal(result.submission_type, 'quiz')
  const { _attempts, ...answers } = result.quiz_answers
  assert.deepEqual(answers, { q1: 'answer A', q2: 'B' })
  assert.equal(Array.isArray(_attempts), true)
  assert.equal(_attempts.length, 1)
  assert.equal(_attempts[0].attempt_number, 1)
  assert.equal(typeof _attempts[0].submitted_at, 'string')
  assert.deepEqual(_attempts[0].quiz_answers, { q1: 'answer A', q2: 'B' })
  assert.equal(_attempts[0].submission_type, 'quiz')
  assert.equal(_attempts[0].response, '')
  assert.deepEqual(_attempts[0].attachments, [])
})

// ---------------------------------------------------------------------------
// 4. createSubmission — upsert updates existing record
// ---------------------------------------------------------------------------
test('createSubmission upserts: updates existing submission for same student+assignment', async () => {
  const tables = { assignment_submissions: [] }
  const db = fakeDbWithUpsert(tables)
  await createSubmission(db, {
    assignment_id: 'a4',
    student_id: 's1',
    school_id: 'sc1',
    submission_type: 'text',
    response: 'First attempt',
    attachments: [],
    quiz_answers: {},
  })
  assert.equal(tables.assignment_submissions.length, 1)

  const updated = await createSubmission(db, {
    assignment_id: 'a4',
    student_id: 's1',
    school_id: 'sc1',
    submission_type: 'text',
    response: 'Revised attempt',
    attachments: [],
    quiz_answers: {},
  })
  assert.equal(tables.assignment_submissions.length, 1, 'should not add a duplicate row')
  assert.equal(updated.response, 'Revised attempt')
})

// ---------------------------------------------------------------------------
// 5. fetchStudentSubmission — returns matching record
// ---------------------------------------------------------------------------
test('fetchStudentSubmission returns the student\'s submission', async () => {
  const sub = {
    id: 'sub-5',
    assignment_id: 'a5',
    student_id: 's5',
    school_id: 'sc1',
    submission_type: 'text',
    response: 'My answer',
    attachments: [],
    quiz_answers: {},
    status: 'submitted',
  }
  const db = fakeDatabase({ assignment_submissions: [sub] })
  const result = await fetchStudentSubmission(db, 'sc1', 'a5', 's5')
  assert.ok(result !== null)
  assert.equal(result.id, 'sub-5')
  assert.equal(result.response, 'My answer')
})

// ---------------------------------------------------------------------------
// 6. fetchStudentSubmission — returns null when no match
// ---------------------------------------------------------------------------
test('fetchStudentSubmission returns null for unknown student', async () => {
  const sub = { id: 'sub-6', assignment_id: 'a6', student_id: 's6', school_id: 'sc1' }
  const db = fakeDatabase({ assignment_submissions: [sub] })
  const result = await fetchStudentSubmission(db, 'sc1', 'a6', 'other-student')
  assert.equal(result, null)
})

// ---------------------------------------------------------------------------
// 7. gradeSubmission — reviewed
// ---------------------------------------------------------------------------
test('gradeSubmission marks a submission as reviewed with score and feedback', async () => {
  const tables = {
    assignment_submissions: [
      { id: 'sub1', school_id: 'sc1', status: 'submitted', score: null, feedback: null, revision_note: null },
    ],
  }
  const db = fakeDatabase(tables)
  const result = await gradeSubmission(db, 'sc1', 'sub1', {
    status: 'reviewed',
    score: 95,
    mastery_rating: 4,
    feedback: 'Excellent work!',
    reviewed_by: 'teacher1',
  })
  assert.equal(result.status, 'reviewed')
  assert.equal(result.score, 95)
  assert.equal(result.feedback, 'Excellent work!')
  assert.equal(result.mastery_rating, 4)
})

// ---------------------------------------------------------------------------
// 8. gradeSubmission — revision_requested
// ---------------------------------------------------------------------------
test('gradeSubmission marks a submission as revision_requested with revision note', async () => {
  const tables = {
    assignment_submissions: [
      { id: 'sub2', school_id: 'sc1', status: 'submitted', score: null, feedback: null, revision_note: null },
    ],
  }
  const db = fakeDatabase(tables)
  const result = await gradeSubmission(db, 'sc1', 'sub2', {
    status: 'revision_requested',
    score: null,
    mastery_rating: null,
    feedback: null,
    revision_note: 'Please add more detail',
    reviewed_by: 'teacher1',
  })
  assert.equal(result.status, 'revision_requested')
  assert.equal(result.revision_note, 'Please add more detail')
})

// ---------------------------------------------------------------------------
// 9. Submit API route file exists
// ---------------------------------------------------------------------------
test('src/app/api/assignments/[id]/submit/route.ts exists', () => {
  const routePath = file('src/app/api/assignments/[id]/submit/route.ts')
  assert.ok(fs.existsSync(routePath), `Expected route file to exist at ${routePath}`)
})

// ---------------------------------------------------------------------------
// 10. Parent assignments page exists
// ---------------------------------------------------------------------------
test('src/app/(dashboard)/parents/assignments/page.tsx exists', () => {
  const pagePath = file('src/app/(dashboard)/parents/assignments/page.tsx')
  assert.ok(fs.existsSync(pagePath), `Expected parent assignments page to exist at ${pagePath}`)
})
