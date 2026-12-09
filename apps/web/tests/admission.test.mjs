import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const grades = loadTypescript(file('src/lib/grades.ts'))
const a = loadTypescript(file('src/lib/admission.ts'), { './grades': grades })

const list = [
  { id: 'g-k', name: 'K', admission_fee: 300 },
  { id: 'g-3', name: 'Grade 3', admission_fee: 450.5 },
  { id: 'g-free', name: 'Grade 4', admission_fee: null },
]

test('a school without grades admits every child straight away', () => {
  const r = a.planAdmissions([0, 1], undefined, [])
  assert.equal(r.ok, true)
  assert.deepEqual(r.plans.map((p) => [p.status, p.fee, p.gradeId]), [
    ['admitted', null, null],
    ['admitted', null, null],
  ])
})

test('a grade with a fee leaves the child pending payment; a free grade admits them', () => {
  const r = a.planAdmissions([0, 1, 2], ['g-3', 'g-free', 'g-k'], list)
  assert.equal(r.ok, true)
  assert.deepEqual(r.plans.map((p) => [p.gradeName, p.status, p.fee]), [
    ['Grade 3', 'pending_payment', 450.5],
    ['Grade 4', 'admitted', null],
    ['K', 'pending_payment', 300],
  ])
})

test('grades are matched by child position, so a child already in the family is skipped cleanly', () => {
  // Child 0 is already at the school; only child 1 is new and uses the grade chosen for slot 1.
  const r = a.planAdmissions([1], ['ignored', 'g-k'], list)
  assert.equal(r.ok, true)
  assert.equal(r.plans.length, 1)
  assert.equal(r.plans[0].index, 1)
  assert.equal(r.plans[0].gradeId, 'g-k')
})

test('a school with grades needs a valid grade for every new child', () => {
  assert.equal(a.planAdmissions([0], undefined, list).ok, false)
  assert.equal(a.planAdmissions([0, 1], ['g-k'], list).ok, false)
  assert.equal(a.planAdmissions([0], ['not-a-grade'], list).ok, false)
  assert.equal(a.planAdmissions([0], 'g-k', list).ok, false)
  assert.match(a.planAdmissions([0], [], list).error, /grade for each child/)
})

test('planAdmissions matches grade by ID or by name (case-insensitive)', () => {
  // match by ID
  const byId = a.planAdmissions([0], ['g-3'], list)
  assert.equal(byId.ok, true)
  assert.equal(byId.plans[0].gradeId, 'g-3')
  assert.equal(byId.plans[0].gradeName, 'Grade 3')

  // match by exact name
  const byName = a.planAdmissions([0], ['Grade 3'], list)
  assert.equal(byName.ok, true)
  assert.equal(byName.plans[0].gradeId, 'g-3')

  // match by name case-insensitively
  const byNameCI = a.planAdmissions([0], ['grade 3'], list)
  assert.equal(byNameCI.ok, true)
  assert.equal(byNameCI.plans[0].gradeId, 'g-3')

  // unknown value still fails
  assert.equal(a.planAdmissions([0], ['does-not-exist'], list).ok, false)
})

test('due dates count calendar days across month and year ends', () => {
  assert.equal(a.addDays('2026-11-20', 14), '2026-12-04')
  assert.equal(a.addDays('2026-12-25', 14), '2027-01-08')
  assert.equal(a.addDays('2028-02-20', 14), '2028-03-05')
})

test('the admission invoice is sent, due in two weeks, and keeps the list price', () => {
  const row = a.admissionInvoiceRow({
    schoolId: 's1',
    familyId: 'f1',
    studentId: 'st1',
    parentEmail: ' Parent@Example.COM ',
    childName: 'Mira Khan',
    fee: 450.5,
    currency: 'cad',
    today: '2026-11-20',
    now: new Date('2026-11-20T10:00:00Z'),
  })
  assert.equal(row.kind, 'admission')
  assert.equal(row.status, 'sent')
  assert.equal(row.parent_email, 'parent@example.com')
  assert.equal(row.currency, 'CAD')
  assert.equal(row.amount, 450.5)
  assert.equal(row.list_amount, 450.5)
  assert.equal(row.discount_amount, 0)
  assert.equal(row.due_date, '2026-12-04')
  assert.equal(row.sent_at, '2026-11-20T10:00:00.000Z')
  assert.match(row.title, /Mira Khan/)
  assert.equal(row.student_id, 'st1')
  assert.equal(row.family_id, 'f1')
})

test('only an admission invoice tied to a child admits anyone', () => {
  assert.equal(a.isAdmissionInvoice({ kind: 'admission', student_id: 'st1' }), true)
  assert.equal(a.isAdmissionInvoice({ kind: 'admission', student_id: null }), false)
  assert.equal(a.isAdmissionInvoice({ kind: 'tuition', student_id: 'st1' }), false)
  assert.equal(a.isAdmissionInvoice({ student_id: 'st1' }), false)
})
