import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from '../helpers/load-typescript.mjs'

const load = (p: string) => loadTypescript(fileURLToPath(new URL(p, import.meta.url)))
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const c: any = load('../../src/lib/module-config.ts')
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const m: any = load('../../src/lib/modules.ts')
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const nav: any = load('../../src/lib/navigation.ts')
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sc: any = load('../../src/lib/screen-capabilities.ts')

const hrefs = (groups: Array<{ links: Array<{ href: string }> }>) => groups.flatMap((g) => g.links.map((l) => l.href))
const navFor = (vis: unknown) => hrefs(nav.filterNavigationByModules(nav.primaryNavigation('operator', 'microschool'), vis, 'microschool'))

test('Disable All on a domain turns off every module and submodule in it, and nothing in other domains', () => {
  const before = m.ARCHETYPE_PRESETS.microschool
  const { visibility } = c.toggleDomain(before, 'finance', false)
  for (const k of c.submodulesOfDomain('finance')) assert.equal(visibility[k], false)
  for (const mod of m.MODULE_DEFINITIONS.filter((d: { domain: string }) => d.domain === 'finance')) {
    assert.equal(c.isModuleOn(visibility, mod.key), false)
  }
  assert.deepEqual(c.domainCounts(visibility, 'finance').on, 0)
  for (const k of c.submodulesOfDomain('academics')) assert.equal(visibility[k], before[k])
})

test('Enable All on a domain turns everything on again', () => {
  const off = c.toggleDomain(m.ARCHETYPE_PRESETS.microschool, 'finance', false).visibility
  const { visibility } = c.toggleDomain(off, 'finance', true)
  const counts = c.domainCounts(visibility, 'finance')
  assert.equal(counts.on, counts.total)
  assert.ok(counts.total > 0)
})

test('save payload has schoolId, trimmed name, philosophy and module_visibility', () => {
  const vis = m.ARCHETYPE_PRESETS.microschool
  const payload = c.buildSchoolConfigPayload({ schoolId: 's1', name: '  Oak  ', philosophy: ' Classical ', visibility: vis })
  assert.deepEqual(Object.keys(payload).sort(), ['module_visibility', 'multi_program', 'name', 'philosophy', 'schoolId'])
  assert.equal(payload.multi_program, false)
  assert.equal(payload.schoolId, 's1')
  assert.equal(payload.name, 'Oak')
  assert.equal(payload.philosophy, 'Classical')
  assert.equal(payload.module_visibility, vis)
})

test('disabling a domain hides its links in navigation; re-enabling restores them', () => {
  const full = navFor(m.ARCHETYPE_PRESETS.microschool)
  assert.ok(full.includes('/billing') && full.includes('/payroll'))
  const off = c.toggleDomain(m.ARCHETYPE_PRESETS.microschool, 'finance', false).visibility
  const hidden = navFor(off)
  assert.ok(!hidden.includes('/billing'))
  assert.ok(!hidden.includes('/payroll'))
  const back = navFor(c.toggleDomain(off, 'finance', true).visibility)
  assert.ok(back.includes('/billing') && back.includes('/payroll'))
})

test('disabling a single submodule hides its screen capability; persisted JSON round-trips through normalize', () => {
  const { visibility } = c.toggleSubmodule(m.ARCHETYPE_PRESETS.microschool, 'billing.online_payments', false)
  const stored = JSON.parse(JSON.stringify(visibility))
  assert.equal(sc.resolveBillingScreenCapabilities(stored).onlinePayments, false)
  assert.equal(sc.resolveBillingScreenCapabilities(m.ARCHETYPE_PRESETS.microschool).onlinePayments, true)
  const exportOff = c.toggleSubmodule(m.ARCHETYPE_PRESETS.microschool, 'payroll.external_export', false).visibility
  assert.equal(sc.resolvePayrollScreenCapabilities(exportOff).externalExport, false)
})
