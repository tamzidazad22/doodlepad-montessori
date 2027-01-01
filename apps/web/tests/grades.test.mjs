import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const g = loadTypescript(file('src/lib/grades.ts'))

test('grade names match without regard to case or spaces', () => {
  const grades = [
    { name: 'Grade 3', archived: false },
    { name: 'Grade 4', archived: true },
  ]
  assert.equal(g.matchGrade(grades, '  grade 3 '), grades[0])
  assert.equal(g.matchGrade(grades, 'Grade 4'), null, 'archived grades are not matched')
  assert.equal(g.matchGrade(grades, ''), null)
  assert.equal(g.matchGrade(grades, null), null)
})

test('fees accept plain amounts and reject everything else', () => {
  assert.deepEqual(g.parseFee('500'), { ok: true, fee: 500 })
  assert.deepEqual(g.parseFee('500.50'), { ok: true, fee: 500.5 })
  assert.deepEqual(g.parseFee(250), { ok: true, fee: 250 })
  assert.deepEqual(g.parseFee(''), { ok: true, fee: null })
  assert.deepEqual(g.parseFee(null), { ok: true, fee: null })
  for (const bad of ['0', '-5', '1e3', '5.005', 'abc', '1000000', 1000000])
    assert.equal(g.parseFee(bad).ok, false, String(bad))
})

test('a grade needs a name and a valid fee', () => {
  assert.deepEqual(g.parseGradeInput({ name: '  Grade   3 ', admission_fee: '400' }), {
    ok: true,
    value: { name: 'Grade 3', admission_fee: 400 },
  })
  assert.deepEqual(g.parseGradeInput({ name: 'K' }).value, { name: 'K', admission_fee: null })
  assert.equal(g.parseGradeInput({ name: '   ' }).ok, false)
  assert.equal(g.parseGradeInput({ name: 'x'.repeat(61) }).ok, false)
  assert.equal(g.parseGradeInput({ name: 'K', admission_fee: 'free' }).ok, false)
  assert.equal(g.parseGradeInput(null).ok, false)
})

test('an edit only carries the fields that were sent', () => {
  assert.deepEqual(g.parseGradeInput({ admission_fee: '' }, { partial: true }).value, { admission_fee: null })
  assert.deepEqual(g.parseGradeInput({ archived: true }, { partial: true }).value, { archived: true })
  assert.deepEqual(g.parseGradeInput({}, { partial: true }).value, {})
  assert.equal(g.parseGradeInput({ name: '' }, { partial: true }).ok, false)
  assert.equal(g.parseGradeInput({ archived: 'yes' }, { partial: true }).ok, false)
})

test('the admission fee for a grade is null when there is none', () => {
  assert.equal(g.admissionFeeFor({ admission_fee: 450 }), 450)
  assert.equal(g.admissionFeeFor({ admission_fee: '450.5' }), 450.5)
  assert.equal(g.admissionFeeFor({ admission_fee: null }), null)
  assert.equal(g.admissionFeeFor({ admission_fee: 0 }), null)
  assert.equal(g.admissionFeeFor(null), null)
  assert.equal(g.admissionFeeFor(undefined), null)
})

test('suggests the Montessori age ranges in order', () => {
  assert.deepEqual(g.missingStandardGrades([]), [
    'Nido (0-18m)',
    'Toddler (18m-3y)',
    'Primary (3-6y)',
    'Lower Elementary (6-9y)',
    'Upper Elementary (9-12y)',
    'Adolescent (12-15y)',
  ])
})

test('only suggests missing age ranges, including for schools with legacy grade names', () => {
  const existing = [{ name: '  nido (0-18m) ' }, { name: 'PRIMARY (3-6y)' }, { name: 'K' }]
  assert.deepEqual(g.missingStandardGrades(existing), [
    'Toddler (18m-3y)',
    'Lower Elementary (6-9y)',
    'Upper Elementary (9-12y)',
    'Adolescent (12-15y)',
  ])
  assert.deepEqual(g.missingStandardGrades(g.STANDARD_GRADES.map((name) => ({ name }))), [])
})

test('grades sort by their order, then by name', () => {
  const sorted = g.sortGrades([
    { sort_order: 2, name: 'B' },
    { sort_order: 1, name: 'Z' },
    { sort_order: 2, name: 'A' },
  ])
  assert.deepEqual(sorted.map((x) => x.name), ['Z', 'A', 'B'])
})

test('grade labels read as plain language', () => {
  assert.equal(g.formatGradeLabel('5th'), '5th grade')
  assert.equal(g.formatGradeLabel('5'), '5th grade')
  assert.equal(g.formatGradeLabel('2'), '2nd grade')
  assert.equal(g.formatGradeLabel('11'), '11th grade')
  assert.equal(g.formatGradeLabel('K'), 'Kindergarten')
  assert.equal(g.formatGradeLabel('Pre-K'), 'Pre-K')
  assert.equal(g.formatGradeLabel('Grade 3'), 'Grade 3')
  assert.equal(g.formatGradeLabel(null), '')
})
