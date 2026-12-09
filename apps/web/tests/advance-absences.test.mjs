import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const aa = loadTypescript(fileURLToPath(new URL('../src/lib/advance-absences.ts', import.meta.url)))

const makeAbsence = (overrides = {}) => ({
  id: overrides.id || 'abs_1',
  school_id: overrides.school_id || 'school_1',
  student_id: overrides.student_id || 'child_maya',
  start_date: overrides.start_date || '2026-11-20',
  end_date: overrides.end_date || overrides.start_date || '2026-11-20',
  type: overrides.type || 'absence',
  reason: overrides.reason || 'illness',
  note: overrides.note || '',
  status: overrides.status || 'acknowledged',
  submitted_by_parent_name: overrides.submitted_by_parent_name || 'Jordan Rivera',
  ...overrides,
})

test('isDateCoveredByAbsence covers a single-day notice only on that day', () => {
  const absence = makeAbsence({ start_date: '2026-11-20', end_date: '2026-11-20' })
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-20'), true)
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-19'), false)
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-21'), false)
})

test('isDateCoveredByAbsence covers every day inside a multi-day range (inclusive)', () => {
  const absence = makeAbsence({ start_date: '2026-11-23', end_date: '2026-11-27' })
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-23'), true)
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-25'), true)
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-27'), true)
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-22'), false)
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-28'), false)
})

test('isDateCoveredByAbsence accepts ISO date-times and ignores the clock portion', () => {
  const absence = makeAbsence({ start_date: '2026-11-20', end_date: '2026-11-20' })
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-20T15:30:00Z'), true)
})

test('isDateCoveredByAbsence never covers a cancelled notice', () => {
  const absence = makeAbsence({ status: 'cancelled' })
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-20'), false)
})

test('isDateCoveredByAbsence treats a missing end_date as a single-day notice', () => {
  const absence = makeAbsence({ start_date: '2026-11-20', end_date: '' })
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-20'), true)
  assert.equal(aa.isDateCoveredByAbsence(absence, '2026-11-21'), false)
})

test('getStudentAdvanceNoticeForDate returns the matching notice for the child', () => {
  const notices = [
    makeAbsence({ id: 'a', student_id: 'child_maya', start_date: '2026-11-20', end_date: '2026-11-20' }),
    makeAbsence({ id: 'b', student_id: 'child_leo', start_date: '2026-11-20', end_date: '2026-11-20' }),
  ]
  const found = aa.getStudentAdvanceNoticeForDate(notices, 'child_leo', '2026-11-20')
  assert.ok(found)
  assert.equal(found.id, 'b')
})

test('getStudentAdvanceNoticeForDate returns undefined when nothing matches', () => {
  const notices = [makeAbsence({ student_id: 'child_maya', start_date: '2026-11-20' })]
  assert.equal(aa.getStudentAdvanceNoticeForDate(notices, 'child_maya', '2026-12-01'), undefined)
  assert.equal(aa.getStudentAdvanceNoticeForDate(notices, 'child_other', '2026-11-20'), undefined)
})

test('getStudentAdvanceNoticeForDate prefers a full-day absence over a late arrival', () => {
  const notices = [
    makeAbsence({ id: 'late', type: 'late_arrival', reason: 'other', student_id: 'child_maya' }),
    makeAbsence({ id: 'full', type: 'absence', reason: 'illness', student_id: 'child_maya' }),
  ]
  const found = aa.getStudentAdvanceNoticeForDate(notices, 'child_maya', '2026-11-20')
  assert.equal(found.id, 'full')
})

test('formatAbsenceNoticeBadge: illness is amber', () => {
  const badge = aa.formatAbsenceNoticeBadge(makeAbsence({ type: 'absence', reason: 'illness' }))
  assert.equal(badge.label, 'Out Sick')
  assert.equal(badge.tone, 'amber')
})

test('formatAbsenceNoticeBadge: medical appointment is blue', () => {
  const badge = aa.formatAbsenceNoticeBadge(
    makeAbsence({ type: 'absence', reason: 'medical_appointment' }),
  )
  assert.equal(badge.label, 'Doctor Appt')
  assert.equal(badge.tone, 'blue')
})

test('formatAbsenceNoticeBadge: late arrival is blue regardless of reason', () => {
  const badge = aa.formatAbsenceNoticeBadge(
    makeAbsence({ type: 'late_arrival', reason: 'illness' }),
  )
  assert.equal(badge.label, 'Late Arrival')
  assert.equal(badge.tone, 'blue')
})

test('formatAbsenceNoticeBadge: early pickup is blue', () => {
  const badge = aa.formatAbsenceNoticeBadge(makeAbsence({ type: 'early_pickup', reason: 'other' }))
  assert.equal(badge.label, 'Early Pickup')
  assert.equal(badge.tone, 'blue')
})

test('formatAbsenceNoticeBadge: a non-medical absence reason is gray', () => {
  const badge = aa.formatAbsenceNoticeBadge(
    makeAbsence({ type: 'absence', reason: 'family_travel' }),
  )
  assert.equal(badge.label, 'Travel')
  assert.equal(badge.tone, 'gray')
})

test('ABSENCE_REASONS marks illness and medical as excused by default', () => {
  assert.equal(aa.ABSENCE_REASONS.illness.excused, true)
  assert.equal(aa.ABSENCE_REASONS.medical_appointment.excused, true)
  assert.equal(aa.ABSENCE_REASONS.family_travel.excused, false)
})

test('validateAbsencePayload accepts a valid single-day absence', () => {
  const result = aa.validateAbsencePayload({
    student_id: 'child_maya',
    start_date: '2026-11-20',
    type: 'absence',
    reason: 'illness',
    note: 'Fever',
    submitted_by_parent_name: 'Jordan Rivera',
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.student_id, 'child_maya')
  assert.equal(result.value.end_date, '2026-11-20', 'defaults end_date to start_date')
  assert.equal(result.value.status, 'acknowledged')
})

test('validateAbsencePayload rejects a missing student_id', () => {
  const result = aa.validateAbsencePayload({ start_date: '2026-11-20', reason: 'illness' })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('student_id')))
})

test('validateAbsencePayload rejects an end_date before start_date', () => {
  const result = aa.validateAbsencePayload({
    student_id: 'child_maya',
    start_date: '2026-11-25',
    end_date: '2026-11-20',
    reason: 'illness',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('end_date')))
})

test('validateAbsencePayload rejects an unknown reason and type', () => {
  const badReason = aa.validateAbsencePayload({
    student_id: 'child_maya',
    start_date: '2026-11-20',
    reason: 'vacation',
  })
  assert.equal(badReason.valid, false)
  const badType = aa.validateAbsencePayload({
    student_id: 'child_maya',
    start_date: '2026-11-20',
    reason: 'illness',
    type: 'holiday',
  })
  assert.equal(badType.valid, false)
})

test('in-memory absence store saves, filters by date, and deletes', () => {
  aa.__clearInMemoryAbsences()
  const saved = aa.saveInMemoryAbsence(
    makeAbsence({ id: 'm1', student_id: 'child_maya', start_date: '2026-11-20', end_date: '2026-11-22' }),
  )
  assert.equal(saved.id, 'm1')

  const onDay = aa.getInMemoryAbsences({ date: '2026-11-21' })
  assert.equal(onDay.length, 1)
  const offDay = aa.getInMemoryAbsences({ date: '2026-11-25' })
  assert.equal(offDay.length, 0)

  const byStudent = aa.getInMemoryAbsences({ studentId: 'child_leo' })
  assert.equal(byStudent.length, 0)

  assert.equal(aa.deleteInMemoryAbsence('m1'), true)
  assert.equal(aa.getInMemoryAbsences().length, 0)
  assert.equal(aa.deleteInMemoryAbsence('missing'), false)
})

test('in-memory absence store hides cancelled notices unless requested', () => {
  aa.__clearInMemoryAbsences()
  aa.saveInMemoryAbsence(makeAbsence({ id: 'c1', status: 'cancelled' }))
  assert.equal(aa.getInMemoryAbsences().length, 0)
  assert.equal(aa.getInMemoryAbsences({ includeCancelled: true }).length, 1)
  aa.__clearInMemoryAbsences()
})
