import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const paystubs = loadTypescript(file('src/lib/paystubs.ts'))

test('calculateWithholdings computes standard statutory withholdings and net pay', () => {
  const grossPay = 2000.0

  const result = paystubs.calculateWithholdings(grossPay)

  // 1. Social Security: 6.2% of $2000 = $124.00
  const ss = result.deductions.find((d) => d.code === 'FICA_SS')
  assert.ok(ss, 'Social security deduction should exist')
  assert.equal(ss.rate, 0.062)
  assert.equal(ss.amount, 124.0)
  assert.ok(ss.description.includes('6.2%'))

  // 2. Medicare: 1.45% of $2000 = $29.00
  const med = result.deductions.find((d) => d.code === 'FICA_MED')
  assert.ok(med, 'Medicare deduction should exist')
  assert.equal(med.rate, 0.0145)
  assert.equal(med.amount, 29.0)
  assert.ok(med.description.includes('1.45%'))

  // 3. Federal Income Tax estimate: 10.0% of $2000 = $200.00
  const fed = result.deductions.find((d) => d.code === 'FED_TAX')
  assert.ok(fed, 'Federal income tax deduction should exist')
  assert.equal(fed.rate, 0.1)
  assert.equal(fed.amount, 200.0)

  // 4. State Income Tax estimate: 1.5% of $2000 = $30.00
  const state = result.deductions.find((d) => d.code === 'STATE_TAX')
  assert.ok(state, 'State income tax deduction should exist')
  assert.equal(state.rate, 0.015)
  assert.equal(state.amount, 30.0)

  // Total deductions: 124 + 29 + 200 + 30 = 383.00
  assert.equal(result.totalDeductions, 383.0)

  // Net pay: 2000 - 383 = 1617.00
  assert.equal(result.netPay, 1617.0)
})

test('calculateWithholdings handles penny rounding and custom tax rates', () => {
  const grossPay = 1845.75
  const result = paystubs.calculateWithholdings(grossPay, {
    federalTaxRate: 0.11, // 11%
    stateTaxRate: 0.0125, // 1.25%
  })

  // 6.2% of 1845.75 = 114.4365 -> 114.44
  const ss = result.deductions.find((d) => d.code === 'FICA_SS')
  assert.equal(ss.amount, 114.44)

  // 1.45% of 1845.75 = 26.763375 -> 26.76
  const med = result.deductions.find((d) => d.code === 'FICA_MED')
  assert.equal(med.amount, 26.76)

  // 11.0% of 1845.75 = 203.0325 -> 203.03
  const fed = result.deductions.find((d) => d.code === 'FED_TAX')
  assert.equal(fed.amount, 203.03)

  // 1.25% of 1845.75 = 23.071875 -> 23.07
  const state = result.deductions.find((d) => d.code === 'STATE_TAX')
  assert.equal(state.amount, 23.07)

  // Total: 114.44 + 26.76 + 203.03 + 23.07 = 367.30
  assert.equal(result.totalDeductions, 367.3)
  assert.equal(result.netPay, 1478.45)
})

test('calculateWithholdings handles zero or negative gross pay cleanly', () => {
  const zeroResult = paystubs.calculateWithholdings(0)
  assert.equal(zeroResult.totalDeductions, 0)
  assert.equal(zeroResult.netPay, 0)

  const negResult = paystubs.calculateWithholdings(-150)
  assert.equal(negResult.totalDeductions, 0)
  assert.equal(negResult.netPay, 0)
})

test('computeEarningBreakdown categorizes REG, OVT, PREP, MEET, and STIPEND', () => {
  const breakdown = paystubs.computeEarningBreakdown({
    regularHours: 40,
    overtimeHours: 6.5,
    prepHours: 8,
    meetingHours: 2.5,
    hourlyRate: 45,
    prepRate: 40,
    meetingRate: 35,
    overtimeRate: 67.5,
    stipendPay: 150,
  })

  assert.equal(breakdown.totalHours, 57.0) // 40 + 6.5 + 8 + 2.5

  // REG: 40 hrs @ $45 = $1800
  const reg = breakdown.earnings.find((e) => e.code === 'REG')
  assert.ok(reg)
  assert.equal(reg.hours, 40)
  assert.equal(reg.rate, 45)
  assert.equal(reg.amount, 1800.0)

  // OVT: 6.5 hrs @ $67.50 = $438.75
  const ovt = breakdown.earnings.find((e) => e.code === 'OVT')
  assert.ok(ovt)
  assert.equal(ovt.hours, 6.5)
  assert.equal(ovt.rate, 67.5)
  assert.equal(ovt.amount, 438.75)

  // PREP: 8 hrs @ $40 = $320
  const prep = breakdown.earnings.find((e) => e.code === 'PREP')
  assert.ok(prep)
  assert.equal(prep.hours, 8)
  assert.equal(prep.rate, 40)
  assert.equal(prep.amount, 320.0)

  // MEET: 2.5 hrs @ $35 = $87.50
  const meet = breakdown.earnings.find((e) => e.code === 'MEET')
  assert.ok(meet)
  assert.equal(meet.hours, 2.5)
  assert.equal(meet.rate, 35)
  assert.equal(meet.amount, 87.5)

  // STIPEND: $150
  const stipend = breakdown.earnings.find((e) => e.code === 'STIPEND')
  assert.ok(stipend)
  assert.equal(stipend.amount, 150.0)

  // Gross pay: 1800 + 438.75 + 320 + 87.50 + 150 = 2796.25
  assert.equal(breakdown.grossPay, 2796.25)
})

test('computeEarningBreakdown defaults overtime to 1.5x regular rate and prep/meet to regular rate', () => {
  const breakdown = paystubs.computeEarningBreakdown({
    regularHours: 30,
    overtimeHours: 4,
    prepHours: 5,
    meetingHours: 2,
    hourlyRate: 40,
  })

  const ovt = breakdown.earnings.find((e) => e.code === 'OVT')
  assert.equal(ovt.rate, 60.0) // 1.5 * 40
  assert.equal(ovt.amount, 240.0)

  const prep = breakdown.earnings.find((e) => e.code === 'PREP')
  assert.equal(prep.rate, 40.0)
  assert.equal(prep.amount, 200.0)

  const meet = breakdown.earnings.find((e) => e.code === 'MEET')
  assert.equal(meet.rate, 40.0)
  assert.equal(meet.amount, 80.0)

  assert.equal(breakdown.grossPay, 1200 + 240 + 200 + 80) // 1720.00
})

test('generatePayStub produces complete itemized pay stub with verification statement', () => {
  const stub = paystubs.generatePayStub({
    employee: {
      id: 'guide-amina',
      employeeId: 'EMP-101',
      name: 'Amina Rahman',
      role: 'Lead Guide & Curriculum Coordinator',
      email: 'amina@doodlepad.school',
      adpAssociateOid: 'AOID-AMINA-001',
    },
    period: {
      startDate: '2026-11-01',
      endDate: '2026-11-14',
      paymentDate: '2026-11-19',
      cycleType: 'biweekly',
    },
    hours: {
      regularHours: 40,
      overtimeHours: 5,
      prepHours: 6,
      meetingHours: 2,
    },
    rates: {
      hourlyRate: 50,
      prepRate: 45,
      meetingRate: 40,
      overtimeRate: 75,
    },
    school: {
      name: 'Doodlepad Microschool - South Campus',
      address: '2500 Learning Way, Austin, TX 78704',
      verificationLine: 'Authorized by Microschool Operations Lead. Remitted via Direct Deposit.',
    },
  })

  // Basic info
  assert.equal(stub.schoolName, 'Doodlepad Microschool - South Campus')
  assert.equal(stub.schoolAddress, '2500 Learning Way, Austin, TX 78704')
  assert.equal(stub.employeeName, 'Amina Rahman')
  assert.equal(stub.employeeId, 'EMP-101')
  assert.equal(stub.adpAssociateOid, 'AOID-AMINA-001')
  assert.equal(stub.employeeRole, 'Lead Guide & Curriculum Coordinator')
  assert.equal(stub.payPeriodStart, '2026-11-01')
  assert.equal(stub.payPeriodEnd, '2026-11-14')
  assert.equal(stub.paymentDate, '2026-11-19')
  assert.equal(stub.payFrequency, 'Biweekly')

  // Verification statement
  assert.ok(stub.verificationStatement.includes('Authorized by Microschool Operations Lead'))

  // Gross Pay: 40*50 (2000) + 5*75 (375) + 6*45 (270) + 2*40 (80) = 2725.00
  assert.equal(stub.grossPay, 2725.0)
  assert.equal(stub.totalHours, 53.0)

  // Deductions: 2725 * (0.062 + 0.0145 + 0.10 + 0.015) = 2725 * 0.1915 = 521.8375 -> 168.95 + 39.51 + 272.50 + 40.88 = 521.84
  assert.equal(stub.totalDeductions, 521.84)
  assert.equal(stub.netPay, 2203.16)
  assert.equal(stub.grossPay - stub.totalDeductions, stub.netPay)
})

test('generatePayStubFromPayrollItem maps PayrollItem attributes seamlessly', () => {
  const item = {
    staff_id: 'guide-marcus',
    employee_id: 'EMP-102',
    staff_name: 'Marcus Vance',
    role: 'STEM Guide',
    email: 'marcus@doodlepad.school',
    adp_associate_oid: 'G3XYZ999',
    regular_hours: 38,
    overtime_hours: 0,
    prep_hours: 4,
    meeting_hours: 1.5,
    total_hours: 43.5,
    hourly_rate: 42,
    prep_rate: 42,
    meeting_rate: 35,
    overtime_rate: 63,
    regular_pay: 1596,
    overtime_pay: 0,
    prep_pay: 168,
    meeting_pay: 52.5,
    stipend_pay: 0,
    gross_pay: 1816.5,
    status: 'approved',
    audit_flags: [],
  }

  const stub = paystubs.generatePayStubFromPayrollItem(item, {
    payPeriodStart: '2026-11-09',
    payPeriodEnd: '2026-11-15',
    cycleType: 'weekly',
  })

  assert.equal(stub.employeeName, 'Marcus Vance')
  assert.equal(stub.employeeId, 'EMP-102')
  assert.equal(stub.adpAssociateOid, 'G3XYZ999')
  assert.equal(stub.totalHours, 43.5)
  assert.equal(stub.grossPay, 1816.5)

  // Verify earnings
  assert.equal(stub.earnings.length, 3) // REG, PREP, MEET (no OVT, no stipend)
  assert.equal(stub.deductions.length, 4) // SS, Med, Fed, State
  assert.ok(stub.netPay > 0 && stub.netPay < stub.grossPay)
})

test('formatCurrency and formatHours produce clean formatted strings', () => {
  assert.equal(paystubs.formatCurrency(1234.5), '$1,234.50')
  assert.equal(paystubs.formatCurrency(0), '$0.00')
  assert.equal(paystubs.formatCurrency(45), '$45.00')

  assert.equal(paystubs.formatHours(40), '40.0 hrs')
  assert.equal(paystubs.formatHours(37.5), '37.5 hrs')
  assert.equal(paystubs.formatHours(0), '0.0 hrs')
})

test('PayStubModal component and PayrollClient integration exist with required specs', () => {
  // 1. PayStubModal component exists
  const modalPath = file('src/components/payroll/PayStubModal.tsx')
  assert.ok(fs.existsSync(modalPath), 'PayStubModal.tsx must exist')
  const modalContent = fs.readFileSync(modalPath, 'utf8')

  // Check required spec sections in modal:
  assert.ok(modalContent.includes('Earnings Statement / Pay Stub'), 'Must have earnings statement header')
  assert.ok(modalContent.includes('window.print()'), 'Must have print trigger')
  assert.ok(modalContent.includes('@media print'), 'Must include print media stylesheet')
  assert.ok(modalContent.includes('Earnings Breakdown'), 'Must display earnings table')
  assert.ok(modalContent.includes('Statutory Withholdings & Deductions'), 'Must display deductions table')
  assert.ok(modalContent.includes('Net Pay Distribution'), 'Must display prominent Net Pay summary')
  assert.ok(modalContent.includes('verificationStatement'), 'Must display employer verification line')

  // Check zero sparkles/wands
  assert.ok(!/Sparkles|Sparkle|Wand2|Wand|✨/.test(modalContent), 'PayStubModal must have zero sparkles or wands')

  // 2. PayrollClient integration
  const clientPath = file('src/app/(dashboard)/payroll/PayrollClient.tsx')
  const clientContent = fs.readFileSync(clientPath, 'utf8')

  assert.ok(clientContent.includes('PayStubModal'), 'PayrollClient must import PayStubModal')
  assert.ok(clientContent.includes('generatePayStubFromPayrollItem'), 'PayrollClient must use pay stub generator')
  assert.ok(clientContent.includes('Pay Stub'), 'PayrollClient must have Pay Stub button in staff table')
  assert.ok(clientContent.includes('FileText'), 'PayrollClient must use FileText icon for pay stub')
})
