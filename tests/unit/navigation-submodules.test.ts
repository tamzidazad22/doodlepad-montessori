import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from '../helpers/load-typescript.mjs'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const nav: any = loadTypescript(fileURLToPath(new URL('../../src/lib/navigation.ts', import.meta.url)))
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mods: any = loadTypescript(fileURLToPath(new URL('../../src/lib/modules.ts', import.meta.url)))
const { primaryNavigation, filterNavigationByModules } = nav
const { ARCHETYPE_PRESETS, normalizeModuleVisibility, DEFAULT_MODULE_VISIBILITY } = mods

const ARCHETYPES = ['microschool', 'hybrid_microschool', 'childcare', 'elementary'] as const
type Link = { href: string; label: string }
type Group = { groupTitle?: string; links: Link[] }

const hrefs = (groups: Group[]) => groups.flatMap((g) => g.links.map((l) => l.href))
const finance = (groups: Group[]) => groups.find((g) => g.groupTitle === 'Finance & Staff')
const visible = (arch: string, vis: unknown): Group[] =>
  filterNavigationByModules(primaryNavigation('operator', arch), vis, arch)

const FINANCE = {
  '/billing': ['billing.tuition_invoicing'],
  '/staff': ['staff.directory_roles', 'staff.timeclock_timesheets'],
  '/payroll': ['payroll.wages_compensation'],
} as const

const CURRICULUM = {
  '/curriculum': 'curriculum.activity_library',
  '/weekly-theme': 'curriculum.weekly_themes',
} as const

test('curriculum links are bound to their specific submodules', () => {
  for (const arch of ARCHETYPES) {
    const links = primaryNavigation('operator', arch).flatMap((g: Group) => g.links) as Array<Link & { submodule?: string }>
    for (const [href, key] of Object.entries(CURRICULUM)) {
      const link = links.find((l) => l.href === href)
      if (link) assert.equal(link.submodule, key, `${arch} ${href}`)
    }
  }

  const teacherLink = primaryNavigation('teacher_guide', 'microschool')
    .flatMap((g: Group) => g.links)
    .find((l: Link) => l.href === '/weekly-theme') as Link & { submodule?: string }
  assert.equal(teacherLink.submodule, 'curriculum.weekly_themes')
})

test('curriculum submodule toggles hide only their matching links', () => {
  const base = { ...ARCHETYPE_PRESETS.microschool }
  const weeklyOff = hrefs(visible('microschool', { ...base, 'curriculum.weekly_themes': false }))
  assert.ok(weeklyOff.includes('/curriculum'))
  assert.ok(!weeklyOff.includes('/weekly-theme'))

  const libraryOff = hrefs(visible('microschool', { ...base, 'curriculum.activity_library': false }))
  assert.ok(!libraryOff.includes('/curriculum'))
  assert.ok(libraryOff.includes('/weekly-theme'))
})

test('finance links are bound to real submodule keys in every archetype', () => {
  for (const arch of ARCHETYPES) {
    const links = primaryNavigation('operator', arch).flatMap((g: Group) => g.links) as Array<Link & { submodule?: string; alternateSubmodule?: string }>
    for (const [href, keys] of Object.entries(FINANCE)) {
      const link = links.find((l) => l.href === href)!
      assert.deepEqual([link.submodule, link.alternateSubmodule].filter(Boolean), keys, `${arch} ${href}`)
    }
  }
})

for (const arch of ARCHETYPES) {
  test(`${arch}: each finance link shown/hidden by its submodule`, () => {
    const base = { ...ARCHETYPE_PRESETS[arch] }
    for (const [href, keys] of Object.entries(FINANCE)) {
      assert.ok(hrefs(visible(arch, base)).includes(href), `${href} shown by default`)
      const off = { ...base }
      for (const k of keys) off[k] = false
      const out = hrefs(visible(arch, off))
      assert.ok(!out.includes(href), `${href} hidden`)
      for (const other of Object.keys(FINANCE).filter((h) => h !== href)) assert.ok(out.includes(other), `${other} unaffected`)
    }
  })

  test(`${arch}: group omitted when no finance submodule is active`, () => {
    const off = { ...ARCHETYPE_PRESETS[arch] }
    for (const k of Object.values(FINANCE).flat()) off[k] = false
    off.billing = false
    const groups = visible(arch, off)
    assert.equal(finance(groups), undefined)
    assert.ok(groups.every((g) => g.links.length > 0))
    assert.ok(groups.some((g) => g.groupTitle === 'Administration'))
  })

  test(`${arch}: default preset and legacy record keep every previously shown link`, () => {
    const all = hrefs(primaryNavigation('operator', arch))
    assert.deepEqual(hrefs(visible(arch, ARCHETYPE_PRESETS[arch])), all.filter((h) => hrefs(visible(arch, ARCHETYPE_PRESETS[arch])).includes(h)))
    for (const h of ['/billing', '/staff', '/payroll']) assert.ok(hrefs(visible(arch, ARCHETYPE_PRESETS[arch])).includes(h), h)
    // Legacy-only DB record (no submodule keys), raw and normalized.
    const legacy = { portfolios: true, curriculum: true, gradebook: true, daily_care: true, health_safety: true, attendance: true, scheduling: true, billing: true, vouchers_esa: true, feed: true, communication: true, forms: true }
    const rawOut = hrefs(visible(arch, legacy))
    assert.deepEqual(rawOut, all)
    assert.deepEqual(hrefs(visible(arch, normalizeModuleVisibility(legacy))), all)
  })
}

test('legacy billing=false still hides billing; staff and payroll stay visible', () => {
  const legacy = { ...DEFAULT_MODULE_VISIBILITY }
  for (const k of Object.keys(legacy).filter((k) => k.startsWith('billing.'))) delete legacy[k]
  legacy.billing = false
  const raw = hrefs(visible('microschool', legacy))
  assert.ok(!raw.includes('/billing'))
  assert.ok(raw.includes('/staff') && raw.includes('/payroll'))
  const normalized = hrefs(visible('microschool', normalizeModuleVisibility(legacy)))
  assert.ok(!normalized.includes('/billing'))
  assert.ok(normalized.includes('/staff') && normalized.includes('/payroll'))
})

test('staff link stays visible if either staff submodule is on', () => {
  const v = { ...ARCHETYPE_PRESETS.microschool, 'staff.directory_roles': false, 'staff.timeclock_timesheets': true }
  assert.ok(hrefs(visible('microschool', v)).includes('/staff'))
})

test('submodule beats module when both are on a link; unknown keys fall back to module', () => {
  const groups = [{ links: [{ href: '/x', label: 'X', section: 'x', module: 'billing', submodule: 'billing.tuition_invoicing' }] }]
  assert.equal(filterNavigationByModules(groups, { billing: true, 'billing.tuition_invoicing': false }).length, 0)
  assert.equal(filterNavigationByModules(groups, { billing: true }).length, 1)
  assert.equal(filterNavigationByModules(groups, { billing: false }).length, 0)
})

test('links with neither module nor submodule always show', () => {
  const g = visible('microschool', { ...ARCHETYPE_PRESETS.microschool, billing: false })
  assert.ok(hrefs(g).includes('/dashboard') && hrefs(g).includes('/settings'))
})
