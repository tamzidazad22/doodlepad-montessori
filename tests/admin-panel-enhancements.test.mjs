import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const ops = loadTypescript(file('src/lib/operations-command.ts'))

test('calculateAttendancePresenceStats calculates active presence, checked in now, checked out, and percentage', () => {
  const attendanceRows = [
    { student_id: 's1', status: 'present', check_in_at: '2026-11-14T08:15:00Z', check_out_at: null },
    { student_id: 's2', status: 'present', check_in_at: '2026-11-14T08:20:00Z', check_out_at: null },
    { student_id: 's3', status: 'present', check_in_at: '2026-11-14T08:25:00Z', check_out_at: null },
    { student_id: 's4', status: 'late', check_in_at: '2026-11-14T09:05:00Z', check_out_at: null },
    { student_id: 's5', status: 'present', check_in_at: '2026-11-14T08:10:00Z', check_out_at: '2026-11-14T11:30:00Z' },
    { student_id: 's6', status: 'present', check_in_at: '2026-11-14T08:12:00Z', check_out_at: '2026-11-14T11:45:00Z' },
    { student_id: 's7', status: 'present', check_in_at: null, check_out_at: null }, // legacy status check
    { student_id: 's8', status: 'absent', check_in_at: null, check_out_at: null },
  ]

  const stats = ops.calculateAttendancePresenceStats({
    totalActive: 10,
    attendanceRows,
  })

  assert.equal(stats.totalActive, 10)
  assert.equal(stats.presentCount, 7) // s1..s7
  assert.equal(stats.checkedInNow, 4) // s1..s4
  assert.equal(stats.checkedOut, 2) // s5, s6
  assert.equal(stats.presencePercentage, 70) // 7/10 = 70%
  assert.equal(stats.presenceLabel, '7 / 10 students present today')
})

test('calculateAttendancePresenceStats gracefully handles zero active students and empty attendance', () => {
  const stats = ops.calculateAttendancePresenceStats({
    totalActive: 0,
    attendanceRows: [],
  })

  assert.equal(stats.totalActive, 0)
  assert.equal(stats.presentCount, 0)
  assert.equal(stats.checkedInNow, 0)
  assert.equal(stats.checkedOut, 0)
  assert.equal(stats.presencePercentage, 0)
  assert.equal(stats.presenceLabel, '0 / 0 students present today')
})

test('calculateAttendancePresenceStats bounds percentage between 0 and 100', () => {
  const rows = [
    { student_id: 's1', status: 'present' },
    { student_id: 's2', status: 'present' },
    { student_id: 's3', status: 'present' },
  ]

  // If present students exceed active count due to mid-day enrollment changes
  const stats = ops.calculateAttendancePresenceStats({
    totalActive: 2,
    attendanceRows: rows,
  })

  assert.equal(stats.totalActive, 2)
  assert.equal(stats.presentCount, 3)
  assert.equal(stats.presencePercentage, 100)
})

test('calculateSafetyGuardianCompliance counts secondary guardians and emergency contacts', () => {
  const families = [
    { id: 'f1', name: 'Alvarez Family', secondary_parent_name: 'Mateo Alvarez' },
    { id: 'f2', name: 'Chen Family', secondary_guardian_name: 'Wei Chen' },
    { id: 'f3', name: 'Dubois Family', secondary_parent_name: '   ' }, // blank string counts as missing
    { id: 'f4', name: 'Evans Family', secondary_parent_name: null },
  ]

  const compliance = ops.calculateSafetyGuardianCompliance({
    families,
    studentsMissingEmergencyContactsCount: 2,
  })

  assert.equal(compliance.totalFamilies, 4)
  assert.equal(compliance.familiesWithSecondaryGuardian, 2)
  assert.equal(compliance.missingEmergencyContactsCount, 2)
  assert.equal(compliance.compliancePercentage, 50)
})

test('calculatePrePayrollAudit returns Audit Clear when all shifts are closed and overtime is zero', () => {
  const timesheets = [
    {
      staffId: 'staff-1',
      staffName: 'Guide Alice',
      totalHours: 35,
      overtimeHours: 0,
      grossPay: 1400,
    },
    {
      staffId: 'staff-2',
      staffName: 'Guide Bob',
      totalHours: 40,
      overtimeHours: 0,
      grossPay: 1600,
    },
  ]

  const audit = ops.calculatePrePayrollAudit({
    timesheets,
    openShifts: [],
  })

  assert.equal(audit.status, 'clear')
  assert.equal(audit.badgeLabel, 'Audit Clear')
  assert.equal(audit.badgeVariant, 'green')
  assert.equal(audit.hasOpenShifts, false)
  assert.equal(audit.openShiftsCount, 0)
  assert.equal(audit.overtimeStaffCount, 0)
  assert.equal(audit.warningMessage, null)
})

test('calculatePrePayrollAudit returns Review Required and warning banner when open shifts exist', () => {
  const timesheets = [
    {
      staffId: 'staff-1',
      staffName: 'Guide Alice',
      totalHours: 32,
      overtimeHours: 0,
      grossPay: 1280,
    },
  ]

  const openShifts = [
    { id: 'shift-1', staff_member_id: 'staff-1', clock_in_at: '2026-11-14T08:00:00Z', clock_out_at: null },
    { id: 'shift-2', staff_member_id: 'staff-2', clock_in_at: '2026-11-14T08:30:00Z', clock_out_at: null },
  ]

  const audit = ops.calculatePrePayrollAudit({
    timesheets,
    openShifts,
  })

  assert.equal(audit.status, 'review_required')
  assert.equal(audit.badgeLabel, 'Review Required')
  assert.equal(audit.badgeVariant, 'amber')
  assert.equal(audit.hasOpenShifts, true)
  assert.equal(audit.openShiftsCount, 2)
  assert.equal(
    audit.warningMessage,
    'Attention: Open shifts detected. Verify all staff have clocked out before finalizing payroll.'
  )
})

test('calculatePrePayrollAudit flags overtime staff members (>40 hrs)', () => {
  const timesheets = [
    {
      staffId: 'staff-1',
      staffName: 'Guide Alice',
      totalHours: 44.5,
      overtimeHours: 4.5,
      grossPay: 1870,
    },
    {
      staffId: 'staff-2',
      staffName: 'Guide Bob',
      totalHours: 38,
      overtimeHours: 0,
      grossPay: 1520,
    },
  ]

  const audit = ops.calculatePrePayrollAudit({
    timesheets,
    openShifts: 0,
  })

  assert.equal(audit.status, 'review_required')
  assert.equal(audit.badgeLabel, 'Review Required')
  assert.equal(audit.badgeVariant, 'amber')
  assert.equal(audit.hasOpenShifts, false)
  assert.equal(audit.overtimeStaffCount, 1)
  assert.equal(audit.warningMessage, null)
})

test('formatSecondaryGuardianPickup formats authorized secondary guardian with contact details and badge', () => {
  const profile = ops.formatSecondaryGuardianPickup({
    secondary_parent_name: 'Dr. Aris Thorne',
    secondary_parent_phone: '617-555-0144',
    secondary_parent_email: 'aris.thorne@example.org',
  })

  assert.equal(profile.hasSecondary, true)
  assert.equal(profile.isAuthorized, true)
  assert.equal(profile.name, 'Dr. Aris Thorne')
  assert.equal(profile.phone, '617-555-0144')
  assert.equal(profile.email, 'aris.thorne@example.org')
  assert.equal(profile.badgeLabel, 'Authorized for Pickup')
  assert.equal(profile.fallbackNote, null)
})

test('formatSecondaryGuardianPickup returns actionable fallback note when no secondary contact is on file', () => {
  const profile = ops.formatSecondaryGuardianPickup({
    secondary_parent_name: null,
    secondary_parent_phone: '',
    secondary_parent_email: undefined,
  })

  assert.equal(profile.hasSecondary, false)
  assert.equal(profile.isAuthorized, false)
  assert.equal(profile.name, null)
  assert.equal(profile.badgeLabel, null)
  assert.equal(profile.fallbackNote, 'No secondary pickup guardian on file. Add secondary contact.')
})
