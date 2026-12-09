import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const fci = loadTypescript(file('src/lib/fast-check-in.ts'))

// Sample test students
const studentMaya = {
  id: 'stu-1',
  first_name: 'Maya',
  last_name: 'Lin',
  grade_level: '2',
  primary_guardian_name: 'Elena Lin',
  primary_guardian_phone: '555-0101',
  pickup_people: [
    { name: 'Grandma Lin', relationship: 'grandparent' },
    { name: 'Uncle Arthur', relationship: 'aunt_uncle' },
  ],
}

const studentLeo = {
  id: 'stu-2',
  first_name: 'Leo',
  last_name: 'Vance',
  grade_level: 'K',
  primary_guardian_name: 'Marcus Vance',
  primary_guardian_phone: '555-0202',
  pickup_guardian: 'Aunt Clara',
  allergies: 'Peanuts',
  carries_epipen: true,
}

const studentSam = {
  id: 'stu-3',
  first_name: 'Samantha',
  last_name: 'Miller',
  grade_level: '1',
  secondary_guardian_name: 'David Miller',
}

const studentNoGuardians = {
  id: 'stu-4',
  first_name: 'Noah',
  last_name: 'Davis',
  grade_level: '3',
}

const allSampleStudents = [studentMaya, studentLeo, studentSam, studentNoGuardians]

// ---------------------------------------------------------------------------
// 1. Pending Students & Checked-In State Detection
// ---------------------------------------------------------------------------

test('isStudentCheckedIn correctly identifies arrival state from attendance map', () => {
  const attendanceMap = new Map([
    ['stu-1', { check_in_at: '2026-11-14T08:05:00Z', check_out_at: null }],
    ['stu-2', { check_in_at: null, check_out_at: null }],
  ])

  assert.equal(fci.isStudentCheckedIn('stu-1', attendanceMap), true)
  assert.equal(fci.isStudentCheckedIn('stu-2', attendanceMap), false)
  assert.equal(fci.isStudentCheckedIn('stu-3', attendanceMap), false)
  assert.equal(fci.isStudentCheckedIn('stu-missing', attendanceMap), false)
  assert.equal(fci.isStudentCheckedIn('stu-1', null), false)
})

test('filterPendingStudents isolates learners who have not yet checked in', () => {
  const attendanceMap = new Map([
    ['stu-1', { check_in_at: '2026-11-14T08:05:00Z' }],
  ])

  const pending = fci.filterPendingStudents(allSampleStudents, attendanceMap)
  assert.equal(pending.length, 3)
  assert.deepEqual(pending.map((s) => s.id), ['stu-2', 'stu-3', 'stu-4'])
})

test('filterPendingStudents handles empty list or null attendance map safely', () => {
  assert.deepEqual(fci.filterPendingStudents([], new Map()), [])
  assert.deepEqual(fci.filterPendingStudents(null, new Map()), [])
  assert.equal(fci.filterPendingStudents(allSampleStudents, null).length, 4)
})

// ---------------------------------------------------------------------------
// 2. Search & Filter Toggles in Fast Check-In
// ---------------------------------------------------------------------------

test('filterFastCheckInStudents defaults to pending filter', () => {
  const attendanceMap = new Map([
    ['stu-1', { check_in_at: '2026-11-14T08:00:00Z' }],
  ])

  const result = fci.filterFastCheckInStudents(allSampleStudents, {
    attendanceMap,
    filter: 'pending',
  })

  assert.equal(result.length, 3)
  assert.equal(result.some((s) => s.id === 'stu-1'), false)
})

test('filterFastCheckInStudents shows all learners when filter is "all"', () => {
  const attendanceMap = new Map([
    ['stu-1', { check_in_at: '2026-11-14T08:00:00Z' }],
  ])

  const result = fci.filterFastCheckInStudents(allSampleStudents, {
    attendanceMap,
    filter: 'all',
  })

  assert.equal(result.length, 4)
  assert.ok(result.some((s) => s.id === 'stu-1'))
})

test('filterFastCheckInStudents searches by first name, last name, and full name', () => {
  const attendanceMap = new Map()

  const byFirst = fci.filterFastCheckInStudents(allSampleStudents, {
    query: 'maya',
    attendanceMap,
    filter: 'all',
  })
  assert.equal(byFirst.length, 1)
  assert.equal(byFirst[0].id, 'stu-1')

  const byLast = fci.filterFastCheckInStudents(allSampleStudents, {
    query: 'vance',
    attendanceMap,
    filter: 'all',
  })
  assert.equal(byLast.length, 1)
  assert.equal(byLast[0].id, 'stu-2')

  const byFull = fci.filterFastCheckInStudents(allSampleStudents, {
    query: 'Samantha Miller',
    attendanceMap,
    filter: 'all',
  })
  assert.equal(byFull.length, 1)
  assert.equal(byFull[0].id, 'stu-3')
})

test('filterFastCheckInStudents searches by grade level ("Grade 2", "2", "k")', () => {
  const attendanceMap = new Map()

  const grade2 = fci.filterFastCheckInStudents(allSampleStudents, {
    query: '2',
    attendanceMap,
    filter: 'all',
  })
  assert.equal(grade2.length, 1)
  assert.equal(grade2[0].first_name, 'Maya')

  const gradeK = fci.filterFastCheckInStudents(allSampleStudents, {
    query: 'k',
    attendanceMap,
    filter: 'all',
  })
  assert.equal(gradeK.length, 1)
  assert.equal(gradeK[0].first_name, 'Leo')

  const gradeWord = fci.filterFastCheckInStudents(allSampleStudents, {
    query: 'Grade 1',
    attendanceMap,
    filter: 'all',
  })
  assert.equal(gradeWord.length, 1)
  assert.equal(gradeWord[0].first_name, 'Samantha')
})

// ---------------------------------------------------------------------------
// 3. Batch Check-In Count Calculation
// ---------------------------------------------------------------------------

test('calculateBatchCheckInCount accurately counts pending eligible students', () => {
  const attendanceMap = new Map([
    ['stu-1', { check_in_at: '2026-11-14T07:45:00Z' }],
    ['stu-3', { check_in_at: '2026-11-14T07:50:00Z' }],
  ])

  const count = fci.calculateBatchCheckInCount(allSampleStudents, attendanceMap)
  assert.equal(count, 2) // stu-2 and stu-4 are pending
})

test('calculateBatchCheckInCount returns 0 when all students in cohort are checked in', () => {
  const attendanceMap = new Map([
    ['stu-1', { check_in_at: '2026-11-14T07:45:00Z' }],
    ['stu-2', { check_in_at: '2026-11-14T07:46:00Z' }],
    ['stu-3', { check_in_at: '2026-11-14T07:47:00Z' }],
    ['stu-4', { check_in_at: '2026-11-14T07:48:00Z' }],
  ])

  const count = fci.calculateBatchCheckInCount(allSampleStudents, attendanceMap)
  assert.equal(count, 0)
})

// ---------------------------------------------------------------------------
// 4. Guardian & Authorized Pickup Formatting
// ---------------------------------------------------------------------------

test('formatGuardianAndPickupInfo formats primary guardian and pickup persons', () => {
  const info = fci.formatGuardianAndPickupInfo(studentMaya)
  assert.equal(info.primaryGuardian, 'Elena Lin')
  assert.equal(info.primaryGuardianPhone, '555-0101')
  assert.deepEqual(info.authorizedPickupNames, ['Grandma Lin', 'Uncle Arthur'])
  assert.equal(
    info.displaySummary,
    'Guardian: Elena Lin • Pickup: Grandma Lin, Uncle Arthur',
  )
  assert.equal(info.hasAuthorizedAdults, true)
})

test('formatGuardianAndPickupInfo formats pickup guardian when different from primary', () => {
  const info = fci.formatGuardianAndPickupInfo(studentLeo)
  assert.equal(info.primaryGuardian, 'Marcus Vance')
  assert.deepEqual(info.authorizedPickupNames, ['Aunt Clara'])
  assert.equal(info.displaySummary, 'Guardian: Marcus Vance • Pickup: Aunt Clara')
})

test('formatGuardianAndPickupInfo handles student with secondary guardian but no primary', () => {
  const info = fci.formatGuardianAndPickupInfo(studentSam)
  assert.equal(info.primaryGuardian, null)
  assert.deepEqual(info.authorizedPickupNames, ['David Miller'])
  assert.equal(info.displaySummary, 'Pickup: David Miller')
  assert.equal(info.hasAuthorizedAdults, true)
})

test('formatGuardianAndPickupInfo de-duplicates pickup name if identical to primary guardian', () => {
  const student = {
    first_name: 'Lucas',
    last_name: 'Brown',
    primary_guardian_name: 'Sarah Brown',
    pickup_guardian: 'Sarah Brown',
    pickup_people: [{ name: 'sarah brown' }, { name: 'Uncle Tom' }],
  }

  const info = fci.formatGuardianAndPickupInfo(student)
  assert.equal(info.primaryGuardian, 'Sarah Brown')
  assert.deepEqual(info.authorizedPickupNames, ['Uncle Tom'])
  assert.equal(info.displaySummary, 'Guardian: Sarah Brown • Pickup: Uncle Tom')
})

test('formatGuardianAndPickupInfo handles missing or empty records safely', () => {
  const info = fci.formatGuardianAndPickupInfo(studentNoGuardians)
  assert.equal(info.primaryGuardian, null)
  assert.deepEqual(info.authorizedPickupNames, [])
  assert.equal(info.displaySummary, 'No guardian or pickup on file')
  assert.equal(info.hasAuthorizedAdults, false)

  const nullInfo = fci.formatGuardianAndPickupInfo(null)
  assert.equal(nullInfo.displaySummary, 'No guardian or pickup on file')
  assert.equal(nullInfo.hasAuthorizedAdults, false)
})

// ---------------------------------------------------------------------------
// 5. Live Counter and Header Statistics
// ---------------------------------------------------------------------------

test('getFastCheckInStats formats live counter string "N of Total students checked in today"', () => {
  const stats = fci.getFastCheckInStats(28, 14)
  assert.equal(stats.checkedIn, 14)
  assert.equal(stats.total, 28)
  assert.equal(stats.pending, 14)
  assert.equal(stats.counterText, '14 of 28 students checked in today')

  const full = fci.getFastCheckInStats(30, 30)
  assert.equal(full.counterText, '30 of 30 students checked in today')

  const empty = fci.getFastCheckInStats(0, 0)
  assert.equal(empty.counterText, '0 of 0 students checked in today')
})

// ---------------------------------------------------------------------------
// 6. Learner Initials Helper
// ---------------------------------------------------------------------------

test('getStudentInitials generates two-letter capitalized initials', () => {
  assert.equal(fci.getStudentInitials('Maya', 'Lin'), 'ML')
  assert.equal(fci.getStudentInitials('leo', 'vance'), 'LV')
  assert.equal(fci.getStudentInitials('Sam', null), 'S')
  assert.equal(fci.getStudentInitials(null, null), '?')
})
