import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const payroll = loadTypescript(file('src/lib/payroll.ts'))
const adp = loadTypescript(file('src/lib/adp/client.ts'))

test('pay period generator supports Weekly, Bi-Weekly, Semi-Monthly, and Monthly cycles', () => {
  const refDate = '2026-11-10' // Tuesday

  // 1. Weekly: Monday to Sunday (2026-11-09 to 2026-11-15)
  const weekly = payroll.generatePayPeriod('weekly', refDate)
  assert.equal(weekly.cycleType, 'weekly')
  assert.equal(weekly.startDate, '2026-11-09')
  assert.equal(weekly.endDate, '2026-11-15')
  assert.ok(weekly.label.includes('Weekly'))

  // 2. Bi-Weekly: 14-day cycle
  const biweekly = payroll.generatePayPeriod('biweekly', refDate)
  assert.equal(biweekly.cycleType, 'biweekly')
  assert.equal(biweekly.startDate, '2026-11-02')
  assert.equal(biweekly.endDate, '2026-11-15')

  // 3. Semi-Monthly: 1st to 15th
  const semi = payroll.generatePayPeriod('semimonthly', refDate)
  assert.equal(semi.cycleType, 'semimonthly')
  assert.equal(semi.startDate, '2026-11-01')
  assert.equal(semi.endDate, '2026-11-15')

  // 4. Monthly: 1st to end of month
  const monthly = payroll.generatePayPeriod('monthly', refDate)
  assert.equal(monthly.cycleType, 'monthly')
  assert.equal(monthly.startDate, '2026-11-01')
  assert.equal(monthly.endDate, '2026-11-30')

  // List recent pay periods
  const list = payroll.listPayPeriods('biweekly', 4, refDate)
  assert.equal(list.length, 4)
  assert.equal(list[0].startDate, biweekly.startDate)
})

test('earning code categorization categorizes REG, OVT, PREP, and MEET correctly', () => {
  const staff = [
    { id: 'guide-amina', name: 'Amina Rahman', role: 'Lead Guide' },
  ]

  const compensationProfiles = {
    'guide-amina': {
      staff_id: 'guide-amina',
      hourly_rate: 45,
      prep_rate: 40,
      meeting_rate: 35,
      adp_associate_oid: 'AOID-AMINA-001',
    },
  }

  // Sessions: 35 hours instructional teaching
  const sessions = [
    {
      id: 'sess-1',
      guide_ids: ['guide-amina'],
      starts_at: '2026-11-09T08:00:00Z',
      ends_at: '2026-11-09T15:00:00Z', // 7 hrs
      status: 'completed',
    },
    {
      id: 'sess-2',
      guide_ids: ['guide-amina'],
      starts_at: '2026-11-10T08:00:00Z',
      ends_at: '2026-11-10T15:00:00Z', // 7 hrs
      status: 'completed',
    },
    {
      id: 'sess-3',
      guide_ids: ['guide-amina'],
      starts_at: '2026-11-11T08:00:00Z',
      ends_at: '2026-11-11T15:00:00Z', // 7 hrs
      status: 'completed',
    },
    {
      id: 'sess-4',
      guide_ids: ['guide-amina'],
      starts_at: '2026-11-12T08:00:00Z',
      ends_at: '2026-11-12T15:00:00Z', // 7 hrs
      status: 'completed',
    },
    {
      id: 'sess-5',
      guide_ids: ['guide-amina'],
      starts_at: '2026-11-13T08:00:00Z',
      ends_at: '2026-11-13T15:00:00Z', // 7 hrs
      status: 'completed',
    },
  ]

  // Timeclock punch: prep hours
  const timeEntries = [
    {
      staff_member_id: 'guide-amina',
      clock_in_at: '2026-11-09T15:00:00Z',
      clock_out_at: '2026-11-09T18:00:00Z', // 3 hrs prep
      note: 'Lesson prep and curriculum materials',
    },
  ]

  // Manual entries: staff meeting
  const manualEntries = [
    {
      staffId: 'guide-amina',
      date: '2026-11-14',
      category: 'meeting',
      hours: 2,
      notes: 'Weekly staff meeting',
    },
  ]

  const items = payroll.aggregatePayrollItems({
    staff,
    compensationProfiles,
    sessions,
    timeEntries,
    manualEntries,
    startDate: '2026-11-09',
    endDate: '2026-11-15',
  })

  assert.equal(items.length, 1)
  const item = items[0]
  assert.equal(item.staff_id, 'guide-amina')
  assert.equal(item.regular_hours, 35) // REG: 35 hrs <= 40
  assert.equal(item.overtime_hours, 0) // OVT: 0
  assert.equal(item.prep_hours, 3) // PREP: 3 hrs
  assert.equal(item.meeting_hours, 2) // MEET: 2 hrs
  assert.equal(item.total_hours, 40)

  // Verify earnings breakdown
  assert.ok(item.earnings)
  const regEarning = item.earnings.find((e) => e.earning_code === 'REG')
  const prepEarning = item.earnings.find((e) => e.earning_code === 'PREP')
  const meetEarning = item.earnings.find((e) => e.earning_code === 'MEET')

  assert.ok(regEarning)
  assert.equal(regEarning.hours, 35)
  assert.equal(regEarning.rate, 45)
  assert.equal(regEarning.amount, 35 * 45) // 1575

  assert.ok(prepEarning)
  assert.equal(prepEarning.hours, 3)
  assert.equal(prepEarning.rate, 40)
  assert.equal(prepEarning.amount, 3 * 40) // 120

  assert.ok(meetEarning)
  assert.equal(meetEarning.hours, 2)
  assert.equal(meetEarning.rate, 35)
  assert.equal(meetEarning.amount, 2 * 35) // 70

  // Gross pay = 1575 + 120 + 70 = 1765
  assert.equal(item.gross_pay, 1765)
  assert.equal(item.status, 'ready')
})

test('overtime calculation applies 1.5x multiplier on hours exceeding 40 hrs/week', () => {
  const staff = [
    { id: 'guide-ed', name: 'Ed Stanford', role: 'Guide' },
  ]

  const compensationProfiles = {
    'guide-ed': {
      staff_id: 'guide-ed',
      hourly_rate: 40,
      prep_rate: 40,
      adp_associate_oid: 'AOID-ED-002',
    },
  }

  // 46 hours of instructional teaching in Week 1 (Monday to Friday: 9.2 hrs/day)
  const sessions = [
    {
      id: 'sess-w1-1',
      guide_ids: ['guide-ed'],
      starts_at: '2026-11-09T08:00:00Z',
      ends_at: '2026-11-09T18:00:00Z', // 10 hrs
      status: 'completed',
    },
    {
      id: 'sess-w1-2',
      guide_ids: ['guide-ed'],
      starts_at: '2026-11-10T08:00:00Z',
      ends_at: '2026-11-10T18:00:00Z', // 10 hrs
      status: 'completed',
    },
    {
      id: 'sess-w1-3',
      guide_ids: ['guide-ed'],
      starts_at: '2026-11-11T08:00:00Z',
      ends_at: '2026-11-11T18:00:00Z', // 10 hrs
      status: 'completed',
    },
    {
      id: 'sess-w1-4',
      guide_ids: ['guide-ed'],
      starts_at: '2026-11-12T08:00:00Z',
      ends_at: '2026-11-12T18:00:00Z', // 10 hrs
      status: 'completed',
    },
    {
      id: 'sess-w1-5',
      guide_ids: ['guide-ed'],
      starts_at: '2026-11-13T08:00:00Z',
      ends_at: '2026-11-13T14:00:00Z', // 6 hrs
      status: 'completed',
    },
  ]

  const items = payroll.aggregatePayrollItems({
    staff,
    compensationProfiles,
    sessions,
    startDate: '2026-11-09',
    endDate: '2026-11-15',
  })

  assert.equal(items.length, 1)
  const item = items[0]
  assert.equal(item.total_hours, 46)
  assert.equal(item.regular_hours, 40)
  assert.equal(item.overtime_hours, 6)

  // 1.5x multiplier check
  assert.equal(item.overtime_rate, 40 * 1.5) // 60
  assert.equal(item.regular_pay, 40 * 40) // 1600
  assert.equal(item.overtime_pay, 6 * 60) // 360
  assert.equal(item.gross_pay, 1600 + 360) // 1960

  const ovtEarning = item.earnings.find((e) => e.earning_code === 'OVT')
  assert.ok(ovtEarning)
  assert.equal(ovtEarning.hours, 6)
  assert.equal(ovtEarning.rate, 60)
  assert.equal(ovtEarning.amount, 360)
})

test('weekly overtime is evaluated independently across bi-weekly payroll periods', () => {
  // Week 1: 44 hours -> 40 REG, 4 OVT
  // Week 2: 32 hours -> 32 REG, 0 OVT
  // Total: 72 REG, 4 OVT
  const entries = [
    { date: '2026-11-02', hours: 22 },
    { date: '2026-11-04', hours: 22 },
    { date: '2026-11-09', hours: 16 },
    { date: '2026-11-11', hours: 16 },
  ]

  const result = payroll.calculateWeeklyOvertime(entries, 40)
  assert.equal(result.regularHours, 72)
  assert.equal(result.overtimeHours, 4)
})

test('pre-flight anomaly audit flags missing AOID, unclosed shifts, negative hours, and overtime', () => {
  const items = [
    {
      staff_id: 'staff-1',
      staff_name: 'Staff Without AOID',
      adp_associate_oid: '', // Missing AOID
      regular_hours: 20,
      overtime_hours: 0,
      prep_hours: 5,
      meeting_hours: 0,
      total_hours: 25,
      hourly_rate: 40,
      prep_rate: 40,
      meeting_rate: 40,
      overtime_rate: 60,
      regular_pay: 800,
      overtime_pay: 0,
      prep_pay: 200,
      meeting_pay: 0,
      stipend_pay: 0,
      gross_pay: 1000,
      status: 'missing_adp_id',
      audit_flags: ['MISSING_ADP_OID'],
    },
    {
      staff_id: 'staff-2',
      staff_name: 'Staff With Overtime',
      adp_associate_oid: 'AOID-002',
      regular_hours: 40,
      overtime_hours: 5,
      prep_hours: 0,
      meeting_hours: 0,
      total_hours: 45,
      hourly_rate: 40,
      prep_rate: 40,
      meeting_rate: 40,
      overtime_rate: 60,
      regular_pay: 1600,
      overtime_pay: 300,
      prep_pay: 0,
      meeting_pay: 0,
      stipend_pay: 0,
      gross_pay: 1900,
      status: 'ready',
      audit_flags: ['OVERTIME_DETECTED'],
    },
  ]

  // With 1 open shift
  const auditResult = payroll.auditPayrollItems(items, 1)

  assert.equal(auditResult.missingAoidCount, 1)
  assert.equal(auditResult.openShiftsCount, 1)
  assert.equal(auditResult.overtimeCount, 1)
  assert.equal(auditResult.negativeHoursCount, 0)
  assert.equal(auditResult.status, 'blocked') // blocked because of open shift

  const shiftAlert = auditResult.alerts.find((a) => a.code === 'UNCLOSED_SHIFT')
  assert.ok(shiftAlert)
  assert.equal(shiftAlert.severity, 'error')

  const aoidAlert = auditResult.alerts.find((a) => a.code === 'MISSING_ADP_OID')
  assert.ok(aoidAlert)
  assert.equal(aoidAlert.severity, 'warning')

  const otAlert = auditResult.alerts.find((a) => a.code === 'UNAUTHORIZED_OVERTIME')
  assert.ok(otAlert)

  // Clear shifts: status should be has_warnings (missing AOID and overtime)
  const clearShiftsAudit = payroll.auditPayrollItems(items, 0)
  assert.equal(clearShiftsAudit.status, 'has_warnings')
})

test('ADP Pay Data Input client constructs valid REST specification payload', () => {
  const cycle = {
    id: 'cycle-1',
    school_id: 'school-1',
    cycle_type: 'biweekly',
    start_date: '2026-11-01',
    end_date: '2026-11-14',
    status: 'draft',
    total_gross_pay: 3860,
    total_hours: 91,
    total_regular_hours: 80,
    total_overtime_hours: 6,
    total_prep_hours: 5,
    total_meeting_hours: 0,
    total_staff_count: 2,
    items: [
      {
        staff_id: 'st-1',
        staff_name: 'Lead Guide 1',
        adp_associate_oid: 'G3XYZ001',
        regular_hours: 40,
        overtime_hours: 6,
        prep_hours: 5,
        meeting_hours: 0,
        total_hours: 51,
        hourly_rate: 40,
        prep_rate: 35,
        meeting_rate: 35,
        overtime_rate: 60,
        regular_pay: 1600,
        overtime_pay: 360,
        prep_pay: 175,
        meeting_pay: 0,
        stipend_pay: 0,
        gross_pay: 2135,
        status: 'ready',
        audit_flags: [],
        earnings: [
          { earning_code: 'REG', hours: 40, rate: 40, amount: 1600 },
          { earning_code: 'OVT', hours: 6, rate: 60, amount: 360 },
          { earning_code: 'PREP', hours: 5, rate: 35, amount: 175 },
        ],
      },
    ],
    audit_alerts: [],
  }

  const payload = adp.buildAdpPayDataPayload(cycle, { payGroupCode: 'TEST_MICROSOUND' })

  // Verify structure
  assert.ok(payload.payDataInput)
  assert.equal(payload.payDataInput.payGroupCode, 'TEST_MICROSOUND')
  assert.equal(payload.payDataInput.payrollScheduleReference.startDate, '2026-11-01')
  assert.equal(payload.payDataInput.payrollScheduleReference.endDate, '2026-11-14')

  const payInputs = payload.payDataInput.payInputs
  assert.equal(payInputs.length, 1)
  assert.equal(payInputs[0].associateOID, 'G3XYZ001')
  assert.equal(payInputs[0].earnings.length, 3)

  assert.deepEqual(
    payInputs[0].earnings.map((e) => e.earningCode),
    ['REG', 'OVT', 'PREP']
  )

  // Validate payload passes pre-flight validator
  const validation = adp.validateAdpPayDataPayload(payload)
  assert.equal(validation.valid, true)
  assert.equal(validation.errors.length, 0)
  assert.equal(validation.summary.workerCount, 1)
  assert.equal(validation.summary.totalHours, 51)
})

test('ADP pre-flight validator rejects missing Associate OID and invalid earning codes', () => {
  // Case A: Missing Associate OID
  const invalidAoidPayload = {
    payDataInput: {
      payGroupCode: 'DOODLEPAD',
      payrollScheduleReference: { startDate: '2026-11-01', endDate: '2026-11-14' },
      payInputs: [
        {
          associateOID: '', // Missing
          earnings: [{ earningCode: 'REG', rate: 40, numberOfHours: 20 }],
        },
      ],
    },
  }

  const aoidValidation = adp.validateAdpPayDataPayload(invalidAoidPayload)
  assert.equal(aoidValidation.valid, false)
  assert.ok(aoidValidation.errors.some((e) => e.toLowerCase().includes('missing adp associate oid')))

  // Case B: Invalid earning code
  const invalidCodePayload = {
    payDataInput: {
      payGroupCode: 'DOODLEPAD',
      payrollScheduleReference: { startDate: '2026-11-01', endDate: '2026-11-14' },
      payInputs: [
        {
          associateOID: 'G3XYZ001',
          earnings: [{ earningCode: 'BONUS_UNSUPPORTED', rate: 100, numberOfHours: 5 }],
        },
      ],
    },
  }

  const codeValidation = adp.validateAdpPayDataPayload(invalidCodePayload)
  assert.equal(codeValidation.valid, false)
  assert.ok(codeValidation.errors.some((e) => e.toLowerCase().includes('invalid earning code')))

  // Case C: Negative hours
  const negativeHoursPayload = {
    payDataInput: {
      payGroupCode: 'DOODLEPAD',
      payrollScheduleReference: { startDate: '2026-11-01', endDate: '2026-11-14' },
      payInputs: [
        {
          associateOID: 'G3XYZ001',
          earnings: [{ earningCode: 'REG', rate: 40, numberOfHours: -10 }],
        },
      ],
    },
  }

  const negValidation = adp.validateAdpPayDataPayload(negativeHoursPayload)
  assert.equal(negValidation.valid, false)
  assert.ok(negValidation.errors.some((e) => e.toLowerCase().includes('negative hours')))
})

test('transmitAdpPayDataInput returns deterministic batch ID and completed ingestion status', async () => {
  const validPayload = {
    payDataInput: {
      payGroupCode: 'DOODLEPAD',
      payrollScheduleReference: { startDate: '2026-11-01', endDate: '2026-11-14' },
      payInputs: [
        {
          associateOID: 'G3XYZ001',
          earnings: [
            { earningCode: 'REG', rate: 40, numberOfHours: 40 },
            { earningCode: 'OVT', rate: 60, numberOfHours: 5 },
          ],
        },
      ],
    },
  }

  const syncResult = await adp.transmitAdpPayDataInput(validPayload, { mock: true })
  assert.equal(syncResult.success, true)
  assert.ok(syncResult.batch_id.startsWith('ADP-BCH-'))
  assert.equal(syncResult.adp_status, 'COMPLETED')
  assert.equal(syncResult.worker_count, 1)
  assert.equal(syncResult.total_hours, 45)
  assert.equal(syncResult.total_gross_pay, 40 * 40 + 5 * 60) // 1900
})

test('payroll auth guard isOperatorRole accepts operator, admin, and super_admin but rejects other roles', () => {
  const roles = loadTypescript(file('src/lib/auth/roles.ts'))

  assert.equal(roles.isOperatorRole('operator'), true, 'operator must be allowed')
  assert.equal(roles.isOperatorRole('admin'), true, 'admin must be allowed')
  assert.equal(roles.isOperatorRole('super_admin'), true, 'super_admin must be allowed')
  assert.equal(roles.isOperatorRole('teacher_guide'), false, 'teacher_guide must be rejected')
  assert.equal(roles.isOperatorRole('parent'), false, 'parent must be rejected')
  assert.equal(roles.isOperatorRole('student'), false, 'student must be rejected')
})

test('payroll surfaces use isOperatorRole guard and getPrimarySchoolContextForUser for multi-operator school resolution', () => {
  const surfaces = [
    'src/app/api/payroll/route.ts',
    'src/app/api/payroll/compensation/route.ts',
    'src/app/api/payroll/sync-adp/route.ts',
    'src/app/(dashboard)/payroll/page.tsx',
  ]

  for (const rel of surfaces) {
    const content = fs.readFileSync(file(rel), 'utf8')

    assert.ok(
      content.includes('isOperatorRole'),
      `${rel} must use isOperatorRole (not strict role === 'operator')`
    )
    assert.ok(
      !content.includes("role !== 'operator'"),
      `${rel} must not use strict role !== 'operator' guard`
    )
    assert.ok(
      content.includes("from '@/lib/school-context'"),
      `${rel} must import from @/lib/school-context for co-operator and admin school resolution`
    )
    assert.ok(
      content.includes('getPrimarySchoolContextForUser'),
      `${rel} must call getPrimarySchoolContextForUser for school lookup`
    )
  }
})

test('API routes for payroll exist and export expected HTTP methods', () => {
  const payrollRoute = fs.readFileSync(file('src/app/api/payroll/route.ts'), 'utf8')
  assert.ok(payrollRoute.includes('export async function GET'), 'payroll route must export GET')
  assert.ok(payrollRoute.includes('export async function POST'), 'payroll route must export POST')

  const compRoute = fs.readFileSync(file('src/app/api/payroll/compensation/route.ts'), 'utf8')
  assert.ok(compRoute.includes('export async function POST'), 'compensation route must export POST')
  assert.ok(compRoute.includes('export async function PATCH'), 'compensation route must export PATCH')

  const syncRoute = fs.readFileSync(file('src/app/api/payroll/sync-adp/route.ts'), 'utf8')
  assert.ok(syncRoute.includes('export async function POST'), 'sync-adp route must export POST')

  // Check no sparkles in any of the payroll code
  const codebases = [
    'src/lib/payroll.ts',
    'src/lib/adp/client.ts',
    'src/app/api/payroll/route.ts',
    'src/app/api/payroll/compensation/route.ts',
    'src/app/api/payroll/sync-adp/route.ts',
    'src/app/(dashboard)/payroll/page.tsx',
    'src/app/(dashboard)/payroll/PayrollClient.tsx',
  ]

  for (const rel of codebases) {
    const content = fs.readFileSync(file(rel), 'utf8')
    assert.equal(
      /sparkle|wand|✨/i.test(content),
      false,
      `File ${rel} must not contain sparkles or wand icons`
    )
  }
})
