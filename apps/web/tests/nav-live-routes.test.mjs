// Every link the app offers (sidebar for every role and school type, dashboard quick actions,
// telemetry cards, command palette) must open a page that exists. Removed pages are redirected by
// next.config.ts and must not shadow a live page.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const appDir = path.join(root, 'src', 'app')
const load = (rel) => loadTypescript(path.join(root, 'src', rel))

const nav = load('lib/navigation.ts')
const tax = load('lib/archetype-taxonomy.ts')
const ux = load('lib/ux-enhancements.ts')
const roles = load('lib/auth/roles.ts')
const { REMOVED_ROUTE_REDIRECTS } = load('lib/removed-routes.ts')

const ROLES = ['operator', 'super_admin', 'admin', 'teacher_guide', 'parent']
const ARCHETYPES = ['microschool', 'hybrid_microschool', 'childcare', 'elementary', 'custom', undefined]

/** URL patterns of every page.tsx, with route groups removed: `/parents/billing/receipt/[id]`. */
function pageRoutes() {
  const routes = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name === 'page.tsx' || entry.name === 'page.ts') {
        const rel = path.relative(appDir, dir).split(path.sep).filter((seg) => seg && !/^\(.*\)$/.test(seg))
        routes.push(`/${rel.join('/')}`)
      }
    }
  }
  walk(appDir)
  return routes
}

const ROUTES = pageRoutes()

function resolvesToPage(href) {
  const pathname = href.split(/[?#]/)[0] || '/'
  const parts = pathname.split('/').filter(Boolean)
  return ROUTES.some((route) => {
    const segs = route.split('/').filter(Boolean)
    if (segs.length !== parts.length) return false
    return segs.every((seg, i) => /^\[.+\]$/.test(seg) || seg === parts[i])
  })
}

test('the route scan finds the app pages', () => {
  for (const known of ['/dashboard', '/montessori', '/courses', '/parents/billing', '/teacher-home']) {
    assert.ok(ROUTES.includes(known), known)
  }
  assert.ok(!ROUTES.includes('/curriculum'), 'the /curriculum redirect page was replaced by a next.config redirect')
})

test('every navigation link for every role and school type opens an existing page', () => {
  for (const role of ROLES) {
    for (const archetype of ARCHETYPES) {
      for (const link of nav.primaryNavigation(role, archetype).flatMap((g) => g.links)) {
        assert.ok(resolvesToPage(link.href), `${role}/${archetype}: ${link.label} -> ${link.href}`)
      }
      for (const group of nav.primaryNavigation(role, archetype)) {
        assert.ok(group.links.length > 0, `${role}/${archetype}: empty group ${group.groupTitle}`)
      }
    }
  }
})

test('every navigation link is inside the role access list', () => {
  for (const role of ROLES) {
    for (const archetype of ARCHETYPES) {
      for (const link of nav.primaryNavigation(role, archetype).flatMap((g) => g.links)) {
        const pathname = link.href.split(/[?#]/)[0]
        assert.ok(roles.canAccessPath(role, pathname), `${role}/${archetype}: ${pathname}`)
      }
    }
  }
})

test('workspace tabs, quick actions, telemetry cards and the command palette open existing pages', () => {
  const hrefs = []
  for (const archetype of ARCHETYPES) {
    hrefs.push(...tax.getArchetypeQuickActions(archetype).map((a) => a.href))
    hrefs.push(...tax.getArchetypeTelemetryCards(archetype).map((c) => c.href))
    const t = tax.getArchetypeTaxonomy(archetype).telemetry
    hrefs.push(t.card1.actionHref, t.card2.actionHref, t.card3.actionHref, t.card4.actionHref)
  }
  const visibility = { scheduling: true, curriculum: true, attendance: true, communication: true, forms: true }
  for (const [role, paths] of [
    ['operator', ['/classes', '/montessori', '/families', '/attendance', '/parents', '/payroll']],
    ['teacher_guide', ['/teacher-home']],
  ]) {
    for (const p of paths) {
      const { links, secondary } = nav.workspaceNavigation(role, p, '', visibility)
      hrefs.push(...links.map((l) => l.href), ...secondary.map((l) => l.href))
    }
  }
  hrefs.push(...ux.STANDARD_COMMAND_ITEMS.filter((item) => item.href).map((item) => item.href))
  for (const href of hrefs) assert.ok(resolvesToPage(href), href)
})

test('removed pages redirect, and no redirect shadows a live page', () => {
  assert.ok(REMOVED_ROUTE_REDIRECTS.length > 0)
  for (const { source, destination } of REMOVED_ROUTE_REDIRECTS) {
    const base = source.replace(/\/:path\*$/, '')
    assert.ok(!ROUTES.some((route) => route === base || route.startsWith(`${base}/`)), `${source} would hide a live page`)
    assert.ok(resolvesToPage(destination), `${source} -> ${destination}`)
  }
  const sources = REMOVED_ROUTE_REDIRECTS.map((r) => r.source)
  assert.ok(sources.includes('/curriculum/:path*'))
  assert.equal(REMOVED_ROUTE_REDIRECTS.find((r) => r.source === '/curriculum/:path*').destination, '/montessori')
  const config = fs.readFileSync(path.join(root, 'next.config.ts'), 'utf8')
  assert.match(config, /REMOVED_ROUTE_REDIRECTS/)
})

test('teacher route access lists only live pages', () => {
  for (const removed of ['/assignments', '/whiteboard', '/gradebook', '/teacher-progress', '/sessions', '/curriculum', '/activities', '/weekly-theme', '/lesson-planning', '/programs', '/teaching', '/student-work']) {
    assert.equal(roles.canAccessPath('teacher_guide', removed), false, removed)
    assert.equal(roles.canAccessPath('parent', removed), false, removed)
  }
  for (const kept of ['/classes', '/teacher-home', '/teacher-classes', '/teacher-messages', '/teacher-learners/x', '/learners/x', '/teacher-account', '/courses', '/attendance', '/staff']) {
    assert.equal(roles.canAccessPath('teacher_guide', kept), true, kept)
  }
})
