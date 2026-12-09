import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

test('calculateGrossPay handles salary type: returns flat salary as grossPay', async () => {
  const { calculateGrossPay } = await import('../src/lib/payroll.ts')
  const result = calculateGrossPay({ compensationType: 'salary', salaryAmount: 4000 })
  assert.equal(result.grossPay, 4000)
  assert.equal(result.regularPay, 4000)
  assert.equal(result.overtimePay, 0)
  assert.equal(result.prepPay, 0)
})

test('calculateGrossPay handles salary_overtime: base + overtime hours', async () => {
  const { calculateGrossPay } = await import('../src/lib/payroll.ts')
  const result = calculateGrossPay({
    compensationType: 'salary_overtime',
    salaryAmount: 3000,
    overtimeHours: 5,
    overtimeRate: 30,
  })
  assert.equal(result.grossPay, 3150)
  assert.equal(result.regularPay, 3000)
  assert.equal(result.overtimePay, 150)
})

test('calculateGrossPay handles hourly type: standard FLSA', async () => {
  const { calculateGrossPay } = await import('../src/lib/payroll.ts')
  const result = calculateGrossPay({
    compensationType: 'hourly',
    regularHours: 40,
    overtimeHours: 2,
    prepHours: 3,
    hourlyRate: 35,
    prepRate: 25,
    overtimeRate: 52.5,
  })
  assert.equal(result.regularPay, 1400)
  assert.equal(result.overtimePay, 105)
  assert.equal(result.prepPay, 75)
  assert.equal(result.grossPay, 1580)
})

test('calculateGrossPay handles project type: fixed fee', async () => {
  const { calculateGrossPay } = await import('../src/lib/payroll.ts')
  const result = calculateGrossPay({ compensationType: 'project', projectFee: 1200 })
  assert.equal(result.grossPay, 1200)
  assert.equal(result.regularPay, 1200)
})

test('calculateGrossPay handles per_session type: rate × count', async () => {
  const { calculateGrossPay } = await import('../src/lib/payroll.ts')
  const result = calculateGrossPay({ compensationType: 'per_session', perSessionRate: 175, sessionsCount: 4 })
  assert.equal(result.grossPay, 700)
  assert.equal(result.regularPay, 700)
})

test('calculateGrossPay backward compat: no compensationType defaults to hourly', async () => {
  const { calculateGrossPay } = await import('../src/lib/payroll.ts')
  const result = calculateGrossPay({
    regularHours: 10,
    hourlyRate: 40,
    overtimeHours: 0,
    prepHours: 0,
  })
  assert.equal(result.grossPay, 400)
  assert.equal(result.regularPay, 400)
})

test('getCompensationTypeLabel returns correct human labels', async () => {
  const { getCompensationTypeLabel } = await import('../src/lib/payroll.ts')
  assert.equal(getCompensationTypeLabel('salary'), 'Flat Salary')
  assert.equal(getCompensationTypeLabel('salary_overtime'), 'Flat Salary + Overtime')
  assert.equal(getCompensationTypeLabel('hourly'), 'Hourly')
  assert.equal(getCompensationTypeLabel('project'), 'Project / Studio')
  assert.equal(getCompensationTypeLabel('per_session'), 'Per Session / Daily')
  assert.equal(getCompensationTypeLabel(undefined), 'Hourly')
})

test('getEffectiveCompensationType derives from compensation_type or legacy pay_type', async () => {
  const { getEffectiveCompensationType } = await import('../src/lib/payroll.ts')
  assert.equal(getEffectiveCompensationType({ compensation_type: 'project' }), 'project')
  assert.equal(getEffectiveCompensationType({ pay_type: 'salary' }), 'salary')
  assert.equal(getEffectiveCompensationType({ pay_type: 'stipend' }), 'salary')
  assert.equal(getEffectiveCompensationType({}), 'hourly')
})

test('PayrollClient redesign: has compensation structure column, not rigid REG/OVT/PREP columns', () => {
  const clientPath = path.resolve('src/app/(dashboard)/payroll/PayrollClient.tsx')
  const content = fs.readFileSync(clientPath, 'utf8')

  assert.ok(content.includes('Compensation Structure'), 'Should have Compensation Structure column')
  assert.ok(content.includes('Hours / Activity'), 'Should have Hours / Activity column')
  assert.ok(!content.includes('Regular (REG)'), 'Should NOT have rigid Regular (REG) column header')
  assert.ok(!content.includes('Overtime (OVT)'), 'Should NOT have rigid Overtime (OVT) column header')
  assert.ok(!content.includes('Prep (PREP)'), 'Should NOT have rigid Prep (PREP) column header')
  // ADP OID should NOT be a table column header (th) — it may appear in modal labels
  const thLines = content.split('\n').filter(l => l.includes('<th ') || l.includes('<th>'))
  assert.ok(!thLines.some(l => l.includes('ADP Associate OID')), 'Should NOT have ADP Associate OID as a table column header')
  assert.ok(content.includes('Needs Setup'), 'Should show Needs Setup status')
  assert.ok(content.includes('Staff Compensation Plans'), 'Should have Staff Compensation Plans action')
})

test('PayrollClient: 4 large metric cards are removed (slim strip replaces them)', () => {
  const clientPath = path.resolve('src/app/(dashboard)/payroll/PayrollClient.tsx')
  const content = fs.readFileSync(clientPath, 'utf8')

  assert.ok(!content.includes('Active Pay Period'), 'Should NOT have Active Pay Period card title')
  assert.ok(!content.includes('Total Gross Payroll'), 'Should NOT have Total Gross Payroll card title')
  assert.ok(!content.includes('Total Staff Hours'), 'Should NOT have Total Staff Hours card title')
})
