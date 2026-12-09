import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const v = loadTypescript(file('src/lib/timesheet-view.ts'))

test('formatPeriodLabel is compact within and across months', () => {
  assert.equal(v.formatPeriodLabel('2026-11-23', '2026-11-29'), 'Nov 23 – 29')
  assert.equal(v.formatPeriodLabel('2026-11-30', '2026-12-06'), 'Nov 30 – Dec 6')
  assert.equal(v.formatPeriodLabel('2026-12-28', '2027-01-03'), 'Dec 28, 2026 – Jan 3, 2027')
})

test('shiftReferenceDate moves by the period length', () => {
  const ref = new Date(2026, 10, 24)
  assert.equal(v.shiftReferenceDate('current_week', ref, -1).getDate(), 17)
  assert.equal(v.shiftReferenceDate('biweekly', ref, 1).getDate(), 8)
  const month = v.shiftReferenceDate('monthly', ref, 1)
  assert.equal(month.getMonth(), 11)
})

test('getStatusView maps statuses to plain labels', () => {
  assert.equal(v.getStatusView('draft').label, 'Review')
  assert.equal(v.getStatusView('approved').label, 'Approved')
  assert.equal(v.getStatusView('submitted').label, 'Submitted')
  assert.equal(v.getStatusView('exported').label, 'Exported')
})

test('deriveRowFlags stays silent when nothing needs attention', () => {
  assert.deepEqual(v.deriveRowFlags({ overtimeHours: 0 }), [])
  const flags = v.deriveRowFlags({ hasOpenShift: true, isStaleShift: true, hasEditedEntry: true, overtimeHours: 2 })
  assert.deepEqual(flags.map((f) => f.label), ['No clock-out', 'Edited', 'Overtime'])
  assert.deepEqual(v.deriveRowFlags({ hasOpenShift: true }).map((f) => f.label), ['Clocked in'])
})

test('sortFlaggedFirst puts flagged rows first and keeps order otherwise', () => {
  const rows = [{ n: 'a', f: 0 }, { n: 'b', f: 1 }, { n: 'c', f: 0 }, { n: 'd', f: 2 }]
  assert.deepEqual(v.sortFlaggedFirst(rows, (r) => r.f).map((r) => r.n), ['b', 'd', 'a', 'c'])
})

test('buildSummaryLine and countUnapproved', () => {
  const sheets = [
    { status: 'approved', grossPay: 160 },
    { status: 'draft', grossPay: 320 },
    { status: 'submitted', grossPay: 0 },
  ]
  assert.equal(v.buildSummaryLine(sheets), '1 of 3 approved · $480 est. payroll')
  assert.equal(v.countUnapproved(sheets), 2)
  assert.equal(v.formatMoney(28.5), '$28.50')
})

test('timesheets tab keeps its routing and uses the minimal layout', () => {
  const src = readFileSync(file('src/app/(dashboard)/staff/StaffTimesheetsClient.tsx'), 'utf8')
  assert.ok(!src.includes('Timesheets & Hours'))
  assert.ok(!src.includes('Audit Clear'))
  assert.ok(src.includes('Approve all ('))
  assert.ok(src.includes('+ Log hours'))
  const row = readFileSync(file('src/app/(dashboard)/staff/TimesheetRow.tsx'), 'utf8')
  assert.ok(row.includes('aria-expanded'))
})
