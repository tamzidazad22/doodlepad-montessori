import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateEmergencyHeadcount,
  isStaleShift,
  buildBulkStudentCheckInMutation,
  suggestShiftEndTime,
} from '../src/lib/operator-actions.ts'

test('calculateEmergencyHeadcount computes students and staff currently on site', () => {
  const students = [
    {
      id: 'stu-1',
      first_name: 'Maya',
      last_name: 'Lin',
      grade_level: '2nd',
      className: 'Oak Room',
      primary_guardian_name: 'David Lin',
      primary_guardian_phone: '555-0101',
      secondary_guardian_name: 'Elena Lin',
      secondary_guardian_phone: '555-0102',
    },
    {
      id: 'stu-2',
      first_name: 'Samir',
      last_name: 'Patel',
      grade_level: '3rd',
      className: 'Pine Room',
      primary_guardian_name: 'Amina Patel',
      primary_guardian_phone: '555-0201',
      pickup_guardian: 'Grandma Patel',
    },
    {
      id: 'stu-3',
      first_name: 'Chloe',
      last_name: 'Kim',
      grade_level: '1st',
      className: 'Oak Room',
      parent_name: 'Jin Kim',
      parent_phone: '555-0301',
    },
  ]

  const attendance = [
    { student_id: 'stu-1', check_in_at: '2026-11-14T08:30:00.000Z', check_out_at: null },
    { student_id: 'stu-2', check_in_at: '2026-11-14T08:45:00.000Z', check_out_at: '2026-11-14T12:00:00.000Z' }, // checked out!
    { student_id: 'stu-3', check_in_at: '2026-11-14T09:00:00.000Z', check_out_at: null },
  ]

  const staffMembers = [
    { id: 'staff-1', name: 'Sarah Guide', email: 'sarah@school.org', role: 'teacher_guide' },
    { id: 'staff-2', name: 'Marcus Guide', email: 'marcus@school.org', role: 'teacher_guide' },
    { id: 'staff-3', name: 'Operator Bob', email: 'bob@school.org', role: 'operator' },
  ]

  const staffEntries = [
    { id: 'entry-1', staff_member_id: 'staff-1', clock_in_at: '2026-11-14T08:00:00.000Z', clock_out_at: null },
    { id: 'entry-2', staff_member_id: 'staff-2', clock_in_at: '2026-11-14T08:15:00.000Z', clock_out_at: '2026-11-14T11:30:00.000Z' }, // clocked out!
  ]

  const fixedNow = new Date('2026-11-14T13:00:00.000Z')
  const result = calculateEmergencyHeadcount(students, attendance, staffEntries, staffMembers, fixedNow)

  assert.equal(result.totalCount, 3, 'Expected 2 students + 1 staff on site')
  assert.equal(result.studentsOnSite.length, 2)
  assert.equal(result.staffOnSite.length, 1)
  assert.equal(result.timestamp, '2026-11-14T13:00:00.000Z')

  // Check student details
  const maya = result.studentsOnSite.find((s) => s.id === 'stu-1')
  assert.ok(maya)
  assert.equal(maya.name, 'Maya Lin')
  assert.equal(maya.className, 'Oak Room')
  assert.equal(maya.primaryGuardianPhone, '555-0101')
  assert.equal(maya.pickupGuardian, 'Elena Lin')

  const chloe = result.studentsOnSite.find((s) => s.id === 'stu-3')
  assert.ok(chloe)
  assert.equal(chloe.name, 'Chloe Kim')
  assert.equal(chloe.primaryGuardianPhone, '555-0301')

  // Verify checked out student is not in studentsOnSite
  assert.equal(result.studentsOnSite.some((s) => s.id === 'stu-2'), false)

  // Check staff details
  const sarah = result.staffOnSite[0]
  assert.equal(sarah.name, 'Sarah Guide')
  assert.equal(sarah.role, 'teacher_guide')
  assert.equal(sarah.clockInAt, '2026-11-14T08:00:00.000Z')
})

test('isStaleShift identifies shifts open >= thresholdHours (default 10)', () => {
  const clockIn = '2026-11-14T07:00:00.000Z'

  // 9 hours later -> not stale
  const nineHoursLater = new Date('2026-11-14T16:00:00.000Z')
  assert.equal(isStaleShift(clockIn, 10, nineHoursLater), false)

  // Exactly 10 hours later -> stale
  const tenHoursLater = new Date('2026-11-14T17:00:00.000Z')
  assert.equal(isStaleShift(clockIn, 10, tenHoursLater), true)

  // 12 hours later -> stale
  const twelveHoursLater = new Date('2026-11-14T19:00:00.000Z')
  assert.equal(isStaleShift(clockIn, 10, twelveHoursLater), true)

  // Custom threshold: 8 hours
  const eightAndHalfHoursLater = new Date('2026-11-14T15:30:00.000Z')
  assert.equal(isStaleShift(clockIn, 8, eightAndHalfHoursLater), true)
  assert.equal(isStaleShift(clockIn, 12, eightAndHalfHoursLater), false)

  // Invalid / missing input
  assert.equal(isStaleShift(null), false)
  assert.equal(isStaleShift(''), false)
  assert.equal(isStaleShift('invalid-date'), false)
})

test('buildBulkStudentCheckInMutation returns array of attendance mutation records', () => {
  const studentIds = ['s-1', 's-2', 's-3']
  const schoolId = 'school-abc'
  const actorId = 'operator-xyz'
  const nowIso = '2026-11-14T08:45:00.000Z'

  const mutations = buildBulkStudentCheckInMutation(studentIds, schoolId, actorId, nowIso)

  assert.equal(mutations.length, 3)
  for (let i = 0; i < mutations.length; i++) {
    const m = mutations[i]
    assert.equal(m.student_id, studentIds[i])
    assert.equal(m.school_id, schoolId)
    assert.equal(m.date, '2026-11-14')
    assert.equal(m.status, 'present')
    assert.equal(m.check_in_at, nowIso)
    assert.equal(m.check_in_by, actorId)
    assert.equal(m.check_out_at, null)
    assert.equal(m.check_out_by, null)
    assert.equal(m.notes, null)
  }
})

test('suggestShiftEndTime provides prefilled 5:00 PM or standard end time', () => {
  const morningClockIn = '2026-11-14T08:15:00.000Z'
  const suggested = suggestShiftEndTime(morningClockIn)
  const dateObj = new Date(suggested)

  assert.equal(dateObj.getFullYear(), 2026)
  assert.equal(dateObj.getMonth(), 10) // November = 10
  assert.equal(dateObj.getDate(), 14)
  assert.equal(dateObj.getHours(), 17) // 5:00 PM
})
