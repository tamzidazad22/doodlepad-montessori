import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from '../helpers/load-typescript.mjs'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const modules: any = loadTypescript(fileURLToPath(new URL('../../src/lib/modules.ts', import.meta.url)))
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const c: any = loadTypescript(fileURLToPath(new URL('../../src/lib/screen-capabilities.ts', import.meta.url)))
const { resolveBillingScreenCapabilities, resolveBillingTab, resolvePayrollScreenCapabilities } = c
const { ALL_MODULE_KEYS, ARCHETYPE_PRESETS, DEFAULT_MODULE_VISIBILITY, normalizeModuleVisibility, SUBMODULE_DEFINITIONS } = modules

const ALL_TABS = ['invoices', 'receipts', 'tuition_plans']
const LEGACY = {
  portfolios: true, curriculum: true, gradebook: true, daily_care: false, health_safety: true,
  attendance: true, scheduling: true, billing: true, vouchers_esa: true, feed: true,
  communication: true, forms: true,
}
// Submodule-only record (as a new writer would store): legacy booleans are derived, never contradicting.
const withSub = (overrides: Record<string, boolean>) => {
  const base = { ...DEFAULT_MODULE_VISIBILITY, ...overrides }
  for (const key of ALL_MODULE_KEYS) delete base[key]
  return normalizeModuleVisibility(base)
}

test('gated submodule keys exist in the taxonomy', () => {
  const keys = SUBMODULE_DEFINITIONS.map((s: { key: string }) => s.key)
  for (const key of ['billing.online_payments', 'billing.tuition_plans', 'vouchers.childcare_subsidies', 'payroll.external_export']) {
    assert.ok(keys.includes(key), key)
  }
})

test('legacy and missing configs keep everything visible', () => {
  for (const input of [LEGACY, undefined, null, {}, 'bad', []]) {
    const caps = resolveBillingScreenCapabilities(input)
    assert.deepEqual(caps, { onlinePayments: true, tuitionPlans: true, vouchers: true, tabs: ALL_TABS })
    assert.deepEqual(resolvePayrollScreenCapabilities(input), { externalExport: true })
  }
})

test('default presets keep billing and payroll capabilities on', () => {
  for (const preset of Object.values(ARCHETYPE_PRESETS)) {
    assert.deepEqual(resolveBillingScreenCapabilities(preset).tabs, ALL_TABS)
    assert.equal(resolveBillingScreenCapabilities(preset).onlinePayments, true)
    assert.equal(resolvePayrollScreenCapabilities(preset).externalExport, true)
  }
})

test('online payments off removes only the online-payment capability', () => {
  const caps = resolveBillingScreenCapabilities(withSub({ 'billing.online_payments': false }))
  assert.equal(caps.onlinePayments, false)
  assert.equal(caps.tuitionPlans, true)
  assert.deepEqual(caps.tabs, ALL_TABS)
})

test('plans and vouchers off hide the plans tab only when both are off', () => {
  const noPlans = resolveBillingScreenCapabilities(withSub({ 'billing.tuition_plans': false }))
  assert.equal(noPlans.tuitionPlans, false)
  assert.deepEqual(noPlans.tabs, ALL_TABS) // vouchers still on
  const noVouchers = resolveBillingScreenCapabilities(withSub({ 'vouchers.childcare_subsidies': false, 'vouchers.split_payments': false }))
  assert.equal(noVouchers.vouchers, false)
  assert.deepEqual(noVouchers.tabs, ALL_TABS) // plans still on
  const neither = resolveBillingScreenCapabilities(withSub({ 'billing.tuition_plans': false, 'vouchers.childcare_subsidies': false, 'vouchers.split_payments': false }))
  assert.deepEqual(neither.tabs, ['invoices', 'receipts'])
})

test('legacy billing/vouchers toggles off also gate the capabilities', () => {
  const caps = resolveBillingScreenCapabilities({ ...LEGACY, vouchers_esa: false })
  assert.equal(caps.vouchers, false)
  assert.equal(caps.tuitionPlans, true)
})

test('childcare subsidies keep the gate a school stored under the old ESA tracking key', () => {
  assert.equal(resolveBillingScreenCapabilities({ ...LEGACY, vouchers_esa: undefined, 'vouchers.esa_tracking': false, 'vouchers.split_payments': false }).vouchers, false)
  assert.equal(resolveBillingScreenCapabilities({ ...LEGACY, 'vouchers.esa_tracking': true }).vouchers, true)
})

test('active tab falls back to a visible one', () => {
  assert.equal(resolveBillingTab('tuition_plans', ALL_TABS), 'tuition_plans')
  assert.equal(resolveBillingTab('tuition_plans', ['invoices', 'receipts']), 'invoices')
  assert.equal(resolveBillingTab('nonsense', ALL_TABS), 'invoices')
  assert.equal(resolveBillingTab(undefined, ALL_TABS), 'invoices')
  assert.equal(resolveBillingTab('receipts', ['invoices', 'receipts']), 'receipts')
})

test('payroll external export off hides export', () => {
  assert.equal(resolvePayrollScreenCapabilities(withSub({ 'payroll.external_export': false })).externalExport, false)
})
