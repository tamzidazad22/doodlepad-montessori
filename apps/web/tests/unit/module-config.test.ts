import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from '../helpers/load-typescript.mjs'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const c: any = loadTypescript(fileURLToPath(new URL('../../src/lib/module-config.ts', import.meta.url)))
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const m: any = loadTypescript(fileURLToPath(new URL('../../src/lib/modules.ts', import.meta.url)))

const empty = () => {
  const off: Record<string, boolean> = {}
  for (const s of m.SUBMODULE_DEFINITIONS) off[s.key] = false
  for (const k of m.ALL_MODULE_KEYS) off[k] = false
  return m.normalizeModuleVisibility({ ...m.ARCHETYPE_PRESETS.microschool, ...off })
}

test('enabling a submodule turns on prerequisites, parent module and legacy flag', () => {
  const { visibility, notes } = c.toggleSubmodule(empty(), 'billing.online_payments', true)
  assert.equal(visibility['billing.tuition_invoicing'], true)
  assert.equal(visibility.billing, true)
  assert.equal(c.isModuleOn(visibility, 'tuition_billing'), true)
  assert.match(notes.join(' '), /Tuition Invoicing/)
})

test('disabling a prerequisite turns off dependents and says so', () => {
  const on = c.toggleSubmodule(empty(), 'payroll.external_export', true).visibility
  assert.equal(on['staff.timeclock_timesheets'], true)
  const { visibility, notes } = c.toggleSubmodule(on, 'staff.timeclock_timesheets', false)
  assert.equal(visibility['payroll.wages_compensation'], false)
  assert.equal(visibility['payroll.external_export'], false)
  assert.match(notes.join(' '), /Also turned off/)
})

test('module master off disables every submodule; on enables them all', () => {
  const off = c.toggleModule(m.ARCHETYPE_PRESETS.microschool, 'tuition_billing', false).visibility
  for (const k of c.submodulesOfModule('tuition_billing')) assert.equal(off[k], false)
  assert.equal(off.billing, false)
  assert.equal(off['vouchers.childcare_subsidies'], false) // depended on invoicing
  const back = c.toggleModule(off, 'tuition_billing', true).visibility
  for (const k of c.submodulesOfModule('tuition_billing')) assert.equal(back[k], true)
})

test('sameCapabilities detects edits and preset round-trip', () => {
  const p = c.applyPreset('childcare').visibility
  assert.equal(c.sameCapabilities(p, m.ARCHETYPE_PRESETS.childcare), true)
  assert.equal(c.sameCapabilities(p, c.toggleSubmodule(p, 'attendance.kiosk_mode', false).visibility), false)
})
