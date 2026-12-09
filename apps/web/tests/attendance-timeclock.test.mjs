import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const at = loadTypescript(file('src/lib/attendance-timeclock.ts'))

test('validateCheckDirection allows in and out, rejects other inputs', () => {
  assert.equal(at.validateCheckDirection('in'), 'in')
  assert.equal(at.validateCheckDirection('out'), 'out')
  assert.throws(() => at.validateCheckDirection('away'), /Invalid check direction/)
  assert.throws(() => at.validateCheckDirection(null), /Invalid check direction/)
  assert.throws(() => at.validateCheckDirection(''), /Invalid check direction/)
})

test('schoolToday reads calendar date in specified school timezone', () => {
  // 2026-11-15T02:00:00Z is 2026-11-14 21:00 in America/New_York (EST)
  const lateUtc = new Date('2026-11-15T02:00:00Z')
  assert.equal(at.schoolToday('America/New_York', lateUtc), '2026-11-14')
  assert.equal(at.schoolToday('UTC', lateUtc), '2026-11-15')
})

test('formatTimeInSchoolZone formats local arrival and departure times', () => {
  const iso = '2026-11-14T13:30:00Z' // 8:30 AM EST
  const formattedNy = at.formatTimeInSchoolZone(iso, 'America/New_York')
  assert.match(formattedNy, /8:30\s*AM/)

  assert.equal(at.formatTimeInSchoolZone(null, 'America/New_York'), '')
  assert.equal(at.formatTimeInSchoolZone(undefined, 'America/New_York'), '')
  assert.equal(at.formatTimeInSchoolZone('not-a-date', 'America/New_York'), '')
})

test('buildStudentCheckMutation stamps check_in_at and promotes absent to present', () => {
  const mutation = at.buildStudentCheckMutation({
    existingRow: { status: 'absent', notes: 'Was feeling unwell' },
    direction: 'in',
    nowIso: '2026-11-14T13:15:00Z',
    actorId: 'usr-guide-1',
    schoolId: 'sch-1',
    studentId: 'stu-1',
    date: '2026-11-14',
  })

  assert.equal(mutation.student_id, 'stu-1')
  assert.equal(mutation.school_id, 'sch-1')
  assert.equal(mutation.date, '2026-11-14')
  assert.equal(mutation.status, 'present')
  assert.equal(mutation.check_in_at, '2026-11-14T13:15:00Z')
  assert.equal(mutation.check_in_by, 'usr-guide-1')
  assert.equal(mutation.notes, 'Was feeling unwell')
})

test('buildStudentCheckMutation preserves late or excused status on check-in', () => {
  const mutationLate = at.buildStudentCheckMutation({
    existingRow: { status: 'late' },
    direction: 'in',
    nowIso: '2026-11-14T14:15:00Z',
    actorId: 'usr-guide-1',
    schoolId: 'sch-1',
    studentId: 'stu-1',
    date: '2026-11-14',
  })
  assert.equal(mutationLate.status, 'late')

  const mutationExcused = at.buildStudentCheckMutation({
    existingRow: { status: 'excused' },
    direction: 'in',
    nowIso: '2026-11-14T14:15:00Z',
    actorId: 'usr-guide-1',
    schoolId: 'sch-1',
    studentId: 'stu-1',
    date: '2026-11-14',
  })
  assert.equal(mutationExcused.status, 'excused')
})

test('buildStudentCheckMutation stamps check_out_at and actor on check-out', () => {
  const mutation = at.buildStudentCheckMutation({
    existingRow: {
      status: 'present',
      check_in_at: '2026-11-14T13:00:00Z',
      check_in_by: 'usr-guide-1',
    },
    direction: 'out',
    nowIso: '2026-11-14T19:30:00Z',
    actorId: 'usr-guide-2',
    schoolId: 'sch-1',
    studentId: 'stu-1',
    date: '2026-11-14',
  })

  assert.equal(mutation.check_in_at, '2026-11-14T13:00:00Z')
  assert.equal(mutation.check_in_by, 'usr-guide-1')
  assert.equal(mutation.check_out_at, '2026-11-14T19:30:00Z')
  assert.equal(mutation.check_out_by, 'usr-guide-2')
  assert.equal(mutation.status, 'present')
})

test('buildStudentCheckMutation rejects check_out earlier than check_in', () => {
  assert.throws(
    () =>
      at.buildStudentCheckMutation({
        existingRow: {
          status: 'present',
          check_in_at: '2026-11-14T15:00:00Z',
        },
        direction: 'out',
        nowIso: '2026-11-14T13:00:00Z',
        actorId: 'usr-guide-1',
        schoolId: 'sch-1',
        studentId: 'stu-1',
        date: '2026-11-14',
      }),
    /Check-out time cannot be earlier than check-in time/,
  )
})

test('computeShiftDurationMinutes accurately calculates elapsed minutes', () => {
  const clockIn = '2026-11-14T13:00:00Z'
  const clockOut = '2026-11-14T17:45:00Z' // 4 hours 45 mins = 285 mins
  assert.equal(at.computeShiftDurationMinutes(clockIn, clockOut), 285)
  assert.equal(at.formatShiftDuration(285), '4h 45m')

  // Open shift
  assert.equal(at.computeShiftDurationMinutes(clockIn, null), null)
  assert.equal(at.formatShiftDuration(null), 'Active')

  // Zero duration
  assert.equal(at.computeShiftDurationMinutes(clockIn, clockIn), 0)
  assert.equal(at.formatShiftDuration(0), '0m')
})

test('validateTimeEntryCorrection validates timestamps and notes', () => {
  const valid = at.validateTimeEntryCorrection({
    clockInAt: '2026-11-14T13:00:00Z',
    clockOutAt: '2026-11-14T17:30:00Z',
    note: '  Manual correction for forgotten clock-out  ',
  })

  assert.equal(valid.clock_in_at, '2026-11-14T13:00:00.000Z')
  assert.equal(valid.clock_out_at, '2026-11-14T17:30:00.000Z')
  assert.equal(valid.note, 'Manual correction for forgotten clock-out')

  // Allows open shift (null clockOutAt)
  const openShift = at.validateTimeEntryCorrection({
    clockInAt: '2026-11-14T13:00:00Z',
    clockOutAt: null,
  })
  assert.equal(openShift.clock_out_at, null)

  // Rejects clockOut earlier than clockIn
  assert.throws(
    () =>
      at.validateTimeEntryCorrection({
        clockInAt: '2026-11-14T17:00:00Z',
        clockOutAt: '2026-11-14T13:00:00Z',
      }),
    /Clock-out time cannot be earlier than clock-in time/,
  )

  // Rejects invalid strings
  assert.throws(
    () => at.validateTimeEntryCorrection({ clockInAt: 'invalid-date' }),
    /Invalid clock-in timestamp/,
  )
})

test('exportStudentAttendanceCsv exports well-formed RFC-4180 CSV with escaped values', () => {
  const csv = at.exportStudentAttendanceCsv(
    [
      {
        date: '2026-11-14',
        student_name: 'Alexander, Rachel "Rae"',
        grade_level: 'Kindergarten',
        status: 'present',
        check_in_at: '2026-11-14T13:30:00Z',
        check_out_at: '2026-11-14T20:15:00Z',
        notes: 'Arrived with parent,\nsigned in at door',
      },
    ],
    'America/New_York',
  )

  assert.match(csv, /Date,Student Name,(?:Grade Level|Grade\/Class),Status,Check In,Check Out,Notes/)
  assert.match(csv, /"Alexander, Rachel ""Rae"""/)
  assert.match(csv, /8:30\s*AM/)
  assert.match(csv, /3:15\s*PM/)
  assert.match(csv, /"Arrived with parent,\r?\nsigned in at door"/)
})

test('exportStaffTimeEntriesCsv exports staff shifts with formatted hours and edit flag', () => {
  const csv = at.exportStaffTimeEntriesCsv(
    [
      {
        date: '2026-11-14',
        staff_name: 'Raj Vekaria',
        role: 'teacher_guide',
        clock_in_at: '2026-11-14T13:00:00Z',
        clock_out_at: '2026-11-14T21:00:00Z',
        note: 'Full day shift',
        edited: true,
      },
      {
        date: '2026-11-14',
        staff_name: 'Elena Rostova',
        role: 'teacher_guide',
        clock_in_at: '2026-11-14T14:00:00Z',
        clock_out_at: null,
        note: null,
        edited: false,
      },
    ],
    'America/New_York',
  )

  assert.match(csv, /Date,Staff Name,Role,Clock In,Clock Out,Duration \(Hours\),Note,Edited/)
  assert.match(csv, /Raj Vekaria,teacher_guide,8:00\s*AM,4:00\s*PM,8.00,Full day shift,Yes/)
  assert.match(csv, /Elena Rostova,teacher_guide,9:00\s*AM,,Active,,No/)
})

test('formatTimeZoneLabel never exposes a raw IANA id', () => {
  const winter = new Date('2026-01-15T12:00:00Z')
  const summer = new Date('2026-07-15T12:00:00Z')
  assert.equal(at.formatTimeZoneLabel('America/Toronto', winter), 'Eastern Time')
  assert.equal(at.formatTimeZoneLabel('America/New_York', summer), 'Eastern Time')
  assert.equal(at.formatTimeZoneLabel('America/Los_Angeles', summer), 'Pacific Time')
  assert.equal(at.formatTimeZoneLabel('Not/AZone'), 'school time')
  assert.equal(at.formatTimeZoneLabel(null), 'school time')
  assert.ok(!at.formatTimeZoneLabel('Europe/London', winter).includes('/'))
})
