import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getSchoolOperationalPhase,
  filterCommandPaletteItems,
  filterAttendanceRoster,
  STANDARD_COMMAND_ITEMS,
} from '../src/lib/ux-enhancements.ts'

test('getSchoolOperationalPhase correctly classifies time windows and boundaries', () => {
  // Morning Arrival: 6:00 - 8:59
  const p6 = getSchoolOperationalPhase(6.0)
  assert.equal(p6.phase, 'Morning Arrival')
  assert.equal(p6.color, 'emerald')
  assert.equal(p6.dotAnimate, true)
  assert.equal(p6.description, 'Student check-in & door supervision')

  const p859 = getSchoolOperationalPhase(8 + 59 / 60)
  assert.equal(p859.phase, 'Morning Arrival')
  assert.equal(p859.color, 'emerald')
  assert.equal(p859.dotAnimate, true)

  // Morning Learning Blocks: 9:00 - 11:59
  const p9 = getSchoolOperationalPhase(9.0)
  assert.equal(p9.phase, 'Morning Learning Blocks')
  assert.equal(p9.color, 'sky')
  assert.equal(p9.dotAnimate, false)
  assert.equal(p9.description, 'Core studio & small-group pods')

  const p1159 = getSchoolOperationalPhase(11 + 59 / 60)
  assert.equal(p1159.phase, 'Morning Learning Blocks')

  // Lunch & Outdoor Exploration: 12:00 - 13:29
  const p12 = getSchoolOperationalPhase(12.0)
  assert.equal(p12.phase, 'Lunch & Outdoor Exploration')
  assert.equal(p12.color, 'amber')
  assert.equal(p12.dotAnimate, false)
  assert.equal(p12.description, 'Recess & community meal')

  const p1329 = getSchoolOperationalPhase(13 + 29 / 60)
  assert.equal(p1329.phase, 'Lunch & Outdoor Exploration')

  // Afternoon Projects: 13:30 - 15:15
  const p1330 = getSchoolOperationalPhase(13.5)
  assert.equal(p1330.phase, 'Afternoon Projects')
  assert.equal(p1330.color, 'indigo')
  assert.equal(p1330.dotAnimate, false)
  assert.equal(p1330.description, 'Hands-on studios & project work')

  const p1515 = getSchoolOperationalPhase(15.25)
  assert.equal(p1515.phase, 'Afternoon Projects')

  // Dismissal & Family Pickup: 15:16 - 17:30
  const p1516 = getSchoolOperationalPhase(15 + 16 / 60)
  assert.equal(p1516.phase, 'Dismissal & Family Pickup')
  assert.equal(p1516.color, 'purple')
  assert.equal(p1516.dotAnimate, true)
  assert.equal(p1516.description, 'Authorized pickup & sign-out')

  const p1730 = getSchoolOperationalPhase(17.5)
  assert.equal(p1730.phase, 'Dismissal & Family Pickup')
  assert.equal(p1730.dotAnimate, true)

  // Extended Care & Facilities Close: 17:31+ and early morning
  const p1731 = getSchoolOperationalPhase(17 + 31 / 60)
  assert.equal(p1731.phase, 'Extended Care & Facilities Close')
  assert.equal(p1731.color, 'slate')
  assert.equal(p1731.dotAnimate, false)
  assert.equal(p1731.description, 'Late pickup & end-of-day audit')

  const p18 = getSchoolOperationalPhase(18.0)
  assert.equal(p18.phase, 'Extended Care & Facilities Close')

  const p5 = getSchoolOperationalPhase(5.0)
  assert.equal(p5.phase, 'Extended Care & Facilities Close')

  // Calling without arguments returns valid phase object
  const current = getSchoolOperationalPhase()
  assert.ok(current.phase)
  assert.ok(current.description)
  assert.ok(current.color)
})

test('filterCommandPaletteItems filters accurately across title, description, category, and keywords', () => {
  const items = STANDARD_COMMAND_ITEMS

  // Empty or whitespace query returns full list
  assert.equal(filterCommandPaletteItems('', items).length, items.length)
  assert.equal(filterCommandPaletteItems('   ', items).length, items.length)

  // Title match
  const doorMatches = filterCommandPaletteItems('door check-in', items)
  assert.ok(doorMatches.some((i) => i.id === 'door-check-in'))

  // Case insensitivity
  const upperMatches = filterCommandPaletteItems('DOOR CHECK-IN', items)
  assert.equal(upperMatches.length, doorMatches.length)

  // Keyword match
  const fireMatches = filterCommandPaletteItems('fire drill', items)
  assert.ok(fireMatches.some((i) => i.id === 'emergency-evacuation'))

  // Category match
  const emergencyMatches = filterCommandPaletteItems('Emergency', items)
  assert.ok(emergencyMatches.some((i) => i.id === 'emergency-evacuation'))

  // Description match
  const payrollMatches = filterCommandPaletteItems('overtime audit', items)
  assert.ok(payrollMatches.some((i) => i.id === 'pre-payroll-audit'))

  // No match returns empty array
  const noMatches = filterCommandPaletteItems('nonexistent-gibberish-xyz-123', items)
  assert.equal(noMatches.length, 0)
})

test('filterAttendanceRoster filters students by presence status', () => {
  const students = [
    { id: 's1', name: 'Alice' },
    { id: 's2', name: 'Bob' },
    { id: 's3', name: 'Charlie' },
    { id: 's4', name: 'Diana' },
  ]

  const attendanceMap = new Map([
    ['s1', { check_in_at: '2026-11-14T08:30:00Z', check_out_at: null }], // On site / present
    ['s2', { check_in_at: null, check_out_at: null }], // Absent / not checked in
    ['s3', { check_in_at: '2026-11-14T08:35:00Z', check_out_at: '2026-11-14T11:45:00Z' }], // Checked out
    // s4 is unrecorded -> absent
  ])

  // 'all'
  const all = filterAttendanceRoster(students, 'all', attendanceMap)
  assert.equal(all.length, 4)

  // 'present'
  const present = filterAttendanceRoster(students, 'present', attendanceMap)
  assert.deepEqual(present.map((s) => s.id), ['s1'])

  // 'absent'
  const absent = filterAttendanceRoster(students, 'absent', attendanceMap)
  assert.deepEqual(absent.map((s) => s.id), ['s2', 's4'])

  // 'checked_out'
  const checkedOut = filterAttendanceRoster(students, 'checked_out', attendanceMap)
  assert.deepEqual(checkedOut.map((s) => s.id), ['s3'])

  // Direct student.attendance object support
  const inlineStudents = [
    { id: 's1', attendance: { check_in_at: '2026-11-14T08:30:00Z', check_out_at: null } },
    { id: 's2', attendance: null },
    { id: 's3', attendance: { check_in_at: '2026-11-14T08:30:00Z', check_out_at: '2026-11-14T12:00:00Z' } },
  ]
  const inlinePresent = filterAttendanceRoster(inlineStudents, 'present')
  assert.deepEqual(inlinePresent.map((s) => s.id), ['s1'])
  const inlineAbsent = filterAttendanceRoster(inlineStudents, 'absent')
  assert.deepEqual(inlineAbsent.map((s) => s.id), ['s2'])
  const inlineCheckedOut = filterAttendanceRoster(inlineStudents, 'checked_out')
  assert.deepEqual(inlineCheckedOut.map((s) => s.id), ['s3'])
})
