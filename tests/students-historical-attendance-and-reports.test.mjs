import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

test('StudentsClient: contains historical attendance controls and database & reports tab', () => {
  const filePath = path.resolve('src/app/(dashboard)/students/StudentsClient.tsx')
  const content = fs.readFileSync(filePath, 'utf8')

  // 1. Historical attendance controls
  assert.ok(content.includes('< Prev Day'), 'Includes "< Prev Day" button')
  assert.ok(content.includes('Next Day >'), 'Includes "Next Day >" button')
  assert.ok(content.includes('Today'), 'Includes "Today" button')
  assert.ok(
    content.includes('type="date"') && content.includes('value={attendanceDate}'),
    'Includes date input picker with value={attendanceDate}',
  )
  assert.ok(
    content.includes('Attendance for') && content.includes('formattedAttendanceDate'),
    'Includes "Attendance for {formattedDate}" label',
  )
  assert.ok(
    content.includes('/api/attendance?date='),
    'Fetches /api/attendance?date= when date changes',
  )
  assert.ok(
    content.includes('resJson.attendance.forEach'),
    'Populates attendance map from response attendance records',
  )
  assert.ok(
    content.includes('date: attendanceDate'),
    'Submits attendanceDate when saving attendance',
  )

  // Attendance summary
  assert.ok(content.includes('Marked'), 'Summary displays Marked count')
  assert.ok(content.includes('Present'), 'Summary displays Present count')
  assert.ok(content.includes('Absent'), 'Summary displays Absent count')
  assert.ok(content.includes('Late'), 'Summary displays Late count')
  assert.ok(content.includes('Excused'), 'Summary displays Excused count')

  // 2. Database & Reports tab
  assert.ok(
    content.includes("'reports'"),
    'activeTab extends to include "reports"',
  )
  assert.ok(
    content.includes('Database & Reports'),
    'Tab list contains "Database & Reports"',
  )

  // Quick Presets
  assert.ok(content.includes('All Data Points'), 'Includes "All Data Points" preset')
  assert.ok(content.includes('Essentials'), 'Includes "Essentials" preset')
  assert.ok(content.includes('Medical & Allergies'), 'Includes "Medical & Allergies" preset')
  assert.ok(content.includes('Emergency & Contacts'), 'Includes "Emergency & Contacts" preset')
  assert.ok(content.includes('Demographics & Enrollment'), 'Includes "Demographics & Enrollment" preset')

  // Column Categories
  assert.ok(content.includes("'Demographics'"), 'Includes Demographics category')
  assert.ok(content.includes("'Family & Contacts'"), 'Includes Family & Contacts category')
  assert.ok(content.includes("'Medical & Health'"), 'Includes Medical & Health category')
  assert.ok(content.includes("'Emergency & Consent'"), 'Includes Emergency & Consent category')
  assert.ok(content.includes("'Administrative'"), 'Includes Administrative category')

  // Core Columns
  assert.ok(content.includes("'fullName'"), 'Includes fullName column')
  assert.ok(content.includes("'gradeLevel'"), 'Includes gradeLevel column')
  assert.ok(content.includes("'classes'"), 'Includes classes column')
  assert.ok(content.includes("'status'"), 'Includes status column')
  assert.ok(content.includes("'primaryGuardianName'"), 'Includes primaryGuardianName column')
  assert.ok(content.includes("'primaryGuardianPhone'"), 'Includes primaryGuardianPhone column')
  assert.ok(content.includes("'allergies'"), 'Includes allergies column')
  assert.ok(content.includes("'carriesEpipen'"), 'Includes carriesEpipen column')
  assert.ok(content.includes("'emergencyContacts'"), 'Includes emergencyContacts column')

  // Export actions
  assert.ok(content.includes('Download CSV'), 'Includes "Download CSV" action')
  assert.ok(content.includes('Print / Export Report'), 'Includes "Print / Export Report" action')
  assert.ok(
    content.includes('students_database_report_'),
    'Uses students_database_report_ filename convention for CSV download',
  )
  assert.ok(
    content.includes('window.print()'),
    'Print action triggers window.print()',
  )

  // Row count summary
  assert.ok(
    content.includes('students displayed') && content.includes('columns selected'),
    'Displays row count and selected column count',
  )
})

test('Date navigation logic with addDays', async () => {
  const { addDays } = await import('../src/lib/week-calendar.ts')
  assert.equal(addDays('2026-11-20', -1), '2026-11-19')
  assert.equal(addDays('2026-11-20', 1), '2026-11-21')
  assert.equal(addDays('2026-03-01', -1), '2026-02-28')
})
