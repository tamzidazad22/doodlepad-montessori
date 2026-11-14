import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const ts = loadTypescript(file('src/lib/timesheets.ts'))
const pe = loadTypescript(file('src/lib/payroll-export.ts'))

test('calculateSessionDurationHours computes decimal hours accurately from timestamps', () => {
  // 1.5 hours
  assert.equal(
    ts.calculateSessionDurationHours('2026-11-10T09:00:00Z', '2026-11-10T10:30:00Z'),
    1.5
  )

  // 3 hours
  assert.equal(
    ts.calculateSessionDurationHours('2026-11-10T13:00:00Z', '2026-11-10T16:00:00Z'),
    3.0
  )

  // 45 minutes = 0.75 hours
  assert.equal(
    ts.calculateSessionDurationHours('2026-11-10T10:00:00Z', '2026-11-10T10:45:00Z'),
    0.75
  )

  // Invalid or inverted dates return 0
  assert.equal(
    ts.calculateSessionDurationHours('2026-11-10T11:00:00Z', '2026-11-10T10:00:00Z'),
    0
  )
  assert.equal(ts.calculateSessionDurationHours('invalid-date', '2026-11-10T10:00:00Z'), 0)
  assert.equal(ts.calculateSessionDurationHours('2026-11-10T10:00:00Z', '2026-11-10T10:00:00Z'), 0)
})

test('calculateTeachingHoursFromSessions derives teaching time entries for assigned guide', () => {
  const sessions = [
    {
      id: 'sess-1',
      guide_ids: ['staff-raj', 'staff-ed'],
      starts_at: '2026-11-10T09:00:00Z',
      ends_at: '2026-11-10T12:00:00Z',
      activity_snapshot: { title: 'Montessori Primary Math Work cycle' },
      status: 'completed',
    },
    {
      id: 'sess-2',
      guide_ids: ['staff-ed'],
      starts_at: '2026-11-10T13:00:00Z',
      ends_at: '2026-11-10T15:30:00Z',
      activity_snapshot: { title: 'Practical Life Sensorial' },
      status: 'completed',
    },
    {
      id: 'sess-3',
      guide_ids: ['staff-raj'],
      starts_at: '2026-11-11T09:00:00Z',
      ends_at: '2026-11-11T11:00:00Z',
      activity_snapshot: { title: 'Cancelled Rain Day' },
      status: 'cancelled',
    },
  ]

  // For Raj: sess-1 (3.0 hrs), sess-3 skipped because cancelled
  const rajEntries = ts.calculateTeachingHoursFromSessions(sessions, 'staff-raj', {
    staffName: 'Raj Vekaria',
    hourlyRate: 40,
  })

  assert.equal(rajEntries.length, 1)
  assert.equal(rajEntries[0].staffId, 'staff-raj')
  assert.equal(rajEntries[0].staffName, 'Raj Vekaria')
  assert.equal(rajEntries[0].hours, 3.0)
  assert.equal(rajEntries[0].category, 'teaching')
  assert.equal(rajEntries[0].notes, 'Montessori Primary Math Work cycle')
  assert.equal(rajEntries[0].sessionId, 'sess-1')

  // For Ed: sess-1 (3.0 hrs) and sess-2 (2.5 hrs) = 2 entries
  const edEntries = ts.calculateTeachingHoursFromSessions(sessions, 'staff-ed', {
    staffName: 'Ed Stanford',
  })
  assert.equal(edEntries.length, 2)
  assert.equal(edEntries[0].hours, 3.0)
  assert.equal(edEntries[1].hours, 2.5)
})

test('aggregateTimesheet combines automated teaching hours with manual prep and meeting logs', () => {
  const entries = [
    {
      id: 'e-1',
      staffId: 'staff-raj',
      date: '2026-11-10',
      category: 'teaching',
      hours: 15,
      notes: 'Morning work cycles',
    },
    {
      id: 'e-2',
      staffId: 'staff-raj',
      date: '2026-11-11',
      category: 'prep',
      hours: 5,
      notes: 'Montessori material prep and observations',
    },
    {
      id: 'e-3',
      staffId: 'staff-raj',
      date: '2026-11-12',
      category: 'meeting',
      hours: 2.5,
      notes: 'Parent-guide alignment conference',
    },
    {
      id: 'e-4',
      staffId: 'staff-raj',
      date: '2026-11-13',
      category: 'field_trip',
      hours: 4,
      notes: 'Botanical garden botany study',
    },
  ]

  const timesheet = ts.aggregateTimesheet(entries, {
    staffId: 'staff-raj',
    staffName: 'Raj Vekaria',
    role: 'Lead Guide',
    payPeriodStart: '2026-11-09',
    payPeriodEnd: '2026-11-15',
    hourlyRate: 40,
  })

  assert.equal(timesheet.staffId, 'staff-raj')
  assert.equal(timesheet.staffName, 'Raj Vekaria')
  assert.equal(timesheet.teachingHours, 15)
  assert.equal(timesheet.prepHours, 5)
  assert.equal(timesheet.meetingHours, 2.5)
  assert.equal(timesheet.fieldTripHours, 4)
  assert.equal(timesheet.totalHours, 26.5)
  assert.equal(timesheet.regularHours, 26.5)
  assert.equal(timesheet.overtimeHours, 0)
  assert.equal(timesheet.grossPay, 26.5 * 40) // 1060.00
  assert.equal(timesheet.status, 'draft')
})

test('aggregateTimesheet applies overtime threshold (>40 hrs/week) with 1.5x overtime multiplier', () => {
  const entries = [
    {
      id: 'ot-1',
      staffId: 'staff-ed',
      date: '2026-11-09',
      category: 'teaching',
      hours: 30,
    },
    {
      id: 'ot-2',
      staffId: 'staff-ed',
      date: '2026-11-10',
      category: 'prep',
      hours: 15,
    },
  ]

  // Total 45 hours in 1 week: 40 regular, 5 overtime
  const timesheet = ts.aggregateTimesheet(entries, {
    staffId: 'staff-ed',
    staffName: 'Ed Stanford',
    role: 'Lead Guide',
    payPeriodStart: '2026-11-09',
    payPeriodEnd: '2026-11-15',
    hourlyRate: 50,
  })

  assert.equal(timesheet.totalHours, 45)
  assert.equal(timesheet.regularHours, 40)
  assert.equal(timesheet.overtimeHours, 5)

  // Regular: 40 * 50 = 2000; Overtime: 5 * (50 * 1.5) = 375 => Total: 2375
  assert.equal(timesheet.grossPay, 2375)
})

test('aggregateTimesheet handles proration factor for partial pay periods', () => {
  const entries = [
    {
      id: 'pr-1',
      staffId: 'staff-assistant',
      date: '2026-11-10',
      category: 'teaching',
      hours: 20,
    },
  ]

  // Proration factor 0.5 (e.g. guide started mid-pay period)
  const timesheet = ts.aggregateTimesheet(entries, {
    staffId: 'staff-assistant',
    staffName: 'Assistant Guide',
    payPeriodStart: '2026-11-09',
    payPeriodEnd: '2026-11-15',
    hourlyRate: 30,
    prorationFactor: 0.5,
  })

  assert.equal(timesheet.totalHours, 20)
  // Full earnings: 20 * 30 = 600. Prorated by 0.5 = 300.
  assert.equal(timesheet.grossPay, 300)
})

test('exportGustoPayrollCsv generates valid Gusto RFC-4180 CSV with correct headers and names', () => {
  const timesheets = [
    {
      staffId: 'emp-001',
      staffName: 'Raj Vekaria',
      role: 'Lead Guide',
      payPeriodStart: '2026-11-01',
      payPeriodEnd: '2026-11-14',
      regularHours: 40,
      prepHours: 10,
      totalHours: 45,
      overtimeHours: 5,
      grossPay: 2000,
      status: 'approved',
    },
    {
      staffId: 'emp-002',
      staffName: 'Ed Stanford',
      role: 'Primary Guide',
      payPeriodStart: '2026-11-01',
      payPeriodEnd: '2026-11-14',
      regularHours: 35,
      prepHours: 5,
      totalHours: 35,
      overtimeHours: 0,
      grossPay: 1400,
      status: 'submitted',
    },
  ]

  const csv = pe.exportGustoPayrollCsv(timesheets)

  // Verify headers
  assert.match(
    csv,
    /"Employee ID","First Name","Last Name","Regular Hours","Overtime Hours","Additional Earnings","Memo"/
  )

  // Verify Raj's row
  assert.match(
    csv,
    /"emp-001","Raj","Vekaria","40\.00","5\.00","0\.00","Pay Period 2026-11-01 - 2026-11-14"/
  )

  // Verify Ed's row
  assert.match(
    csv,
    /"emp-002","Ed","Stanford","35\.00","0\.00","0\.00","Pay Period 2026-11-01 - 2026-11-14"/
  )
})

test('exportAdpPayrollCsv generates valid ADP Run CSV with REG and OVT earnings codes', () => {
  const timesheets = [
    {
      staffId: 'F101',
      staffName: 'Raj Vekaria',
      role: 'Lead Guide',
      payPeriodStart: '2026-11-01',
      payPeriodEnd: '2026-11-07',
      regularHours: 40,
      prepHours: 8,
      totalHours: 46,
      overtimeHours: 6,
      hourlyRate: 45,
      overtimeRate: 67.5,
      grossPay: 2205,
      status: 'approved',
    },
  ]

  const csv = pe.exportAdpPayrollCsv(timesheets, {
    companyCode: 'ABCMONT',
    batchId: 'B-NOV-W1',
  })

  // Headers
  assert.match(
    csv,
    /"Company Code","Batch ID","File #","Employee Name","Earnings Code","Hours","Rate"/
  )

  // Regular line
  assert.match(
    csv,
    /"ABCMONT","B-NOV-W1","F101","Raj Vekaria","REG","40\.00","45\.00"/
  )

  // Overtime line
  assert.match(
    csv,
    /"ABCMONT","B-NOV-W1","F101","Raj Vekaria","OVT","6\.00","67\.50"/
  )
})

test('exportWavePayrollCsv exports line-item detail and escapes special characters properly', () => {
  const timesheets = [
    {
      staffId: 'staff-pat',
      staffName: 'Pat O"Connor',
      role: 'Toddler Guide',
      payPeriodStart: '2026-11-01',
      payPeriodEnd: '2026-11-07',
      regularHours: 20,
      prepHours: 5,
      totalHours: 25,
      grossPay: 875,
      status: 'approved',
      hourlyRate: 35,
      entries: [
        {
          id: 'ent-1',
          staffId: 'staff-pat',
          staffName: 'Pat O"Connor',
          date: '2026-11-02',
          category: 'teaching',
          hours: 4.5,
          hourlyRate: 35,
          notes: 'Sensorial cylinder blocks, pink tower',
        },
      ],
    },
  ]

  const csv = pe.exportWavePayrollCsv(timesheets)

  // Headers
  assert.match(csv, /"Date","Staff Name","Category","Hours","Total Pay","Notes"/)

  // Verify escaping of quotes: O"Connor -> O""Connor
  assert.match(csv, /"2026-11-02","Pat O""Connor","Teaching Session","4\.50","157\.50","Sensorial cylinder blocks, pink tower"/)
})

test('aggregateTimesheet calculates weekly overtime independently across bi-weekly periods', () => {
  // Week 1 (Mon Nov 09 - Sun Nov 15): 44 hours (4 hours OT)
  // Week 2 (Mon Nov 16 - Sun Nov 22): 30 hours (0 hours OT)
  // Total: 74 hours, 4 hours OT, 70 regular hours
  const entries = [
    {
      id: 'bw-1',
      staffId: 'staff-guide',
      date: '2026-11-09',
      category: 'teaching',
      hours: 44,
    },
    {
      id: 'bw-2',
      staffId: 'staff-guide',
      date: '2026-11-16',
      category: 'teaching',
      hours: 30,
    },
  ]

  const timesheet = ts.aggregateTimesheet(entries, {
    staffId: 'staff-guide',
    staffName: 'Guide One',
    payPeriodStart: '2026-11-09',
    payPeriodEnd: '2026-11-22',
    hourlyRate: 40,
  })

  assert.equal(timesheet.totalHours, 74)
  assert.equal(timesheet.overtimeHours, 4)
  assert.equal(timesheet.regularHours, 70)
  // Regular: 70 * 40 = 2800; Overtime: 4 * (40 * 1.5) = 240 => 3040
  assert.equal(timesheet.grossPay, 3040)
})

test('aggregateTimesheet supports salaryBase with overtime', () => {
  const entries = [
    {
      id: 'sal-1',
      staffId: 'staff-lead',
      date: '2026-11-10',
      category: 'teaching',
      hours: 46,
    },
  ]

  // Monthly salaried guide: base $4000, 6 hours OT @ $60/hr ($360)
  const timesheet = ts.aggregateTimesheet(entries, {
    staffId: 'staff-lead',
    staffName: 'Lead Guide',
    payPeriodStart: '2026-11-01',
    payPeriodEnd: '2026-11-30',
    salaryBase: 4000,
    hourlyRate: 40,
  })

  assert.equal(timesheet.overtimeHours, 6)
  // 4000 + (6 * 60) = 4360
  assert.equal(timesheet.grossPay, 4360)
})

test('exportWavePayrollCsv falls back cleanly to summary row when no entries are passed', () => {
  const timesheets = [
    {
      staffId: 'st-1',
      staffName: 'Maria Montessori',
      role: 'Lead Guide',
      payPeriodStart: '2026-11-01',
      payPeriodEnd: '2026-11-15',
      regularHours: 80,
      prepHours: 10,
      totalHours: 80,
      grossPay: 3200,
      status: 'approved',
    },
  ]

  const csv = pe.exportWavePayrollCsv(timesheets)
  assert.match(csv, /"2026-11-15","Maria Montessori","Staff Regular & Prep","80\.00","3200\.00","Pay Period 2026-11-01 - 2026-11-15"/)
})

test('payroll exports handle empty inputs gracefully', () => {
  assert.equal(pe.exportGustoPayrollCsv([]).split('\r\n').length, 1)
  assert.equal(pe.exportAdpPayrollCsv([]).split('\r\n').length, 1)
  assert.equal(pe.exportWavePayrollCsv([]).split('\r\n').length, 1)
})

