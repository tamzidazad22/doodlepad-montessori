import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

const nav = loadTypescript(fileURLToPath(new URL('../src/lib/navigation.ts', import.meta.url)))
const badgesLib = loadTypescript(fileURLToPath(new URL('../src/lib/badges.ts', import.meta.url)))

test('Sidebar source implements collapsible accordion headers and full accessibility', () => {
  const source = readSource('src/components/layout/Sidebar.tsx')

  // Button header accessibility
  assert.ok(source.includes('type="button"'), 'Section header must be type="button"')
  assert.ok(source.includes('aria-expanded={isOpen}'), 'Section header must provide aria-expanded')
  assert.ok(source.includes('aria-controls={contentId}'), 'Section header must provide aria-controls matching region id')

  // Region container accessibility
  assert.ok(source.includes('role="region"'), 'Collapsible content container must have role="region"')
  assert.ok(source.includes('aria-labelledby'), 'Collapsible content container must have aria-labelledby')
  assert.ok(
    source.includes('aria-hidden={!showGroupLinks}'),
    'Collapsible content container must stay exposed in the desktop icon rail and hidden in a closed mobile accordion',
  )

  // Keyboard navigation protection when collapsed
  assert.ok(source.includes('tabIndex={isInteractive ? 0 : -1}') || source.includes('tabIndex={isOpen ? 0 : -1}'), 'Links inside section must not receive keyboard tab focus when collapsed')

  // Rotating Chevron icon
  assert.ok(source.includes('ChevronDown'), 'Must import and use ChevronDown')
  assert.ok(source.includes('rotate-0') && source.includes('-rotate-90'), 'Chevron must rotate between expanded and collapsed state')

  // Smooth transition classes
  assert.ok(source.includes('grid-rows-[1fr]'), 'Must support CSS grid transition 1fr')
  assert.ok(source.includes('grid-rows-[0fr]'), 'Must support CSS grid transition 0fr')
  assert.ok(source.includes('transition-[grid-template-rows,opacity]'), 'Must transition grid-template-rows and opacity smoothly')

  // Collapsed badge rollup indicator
  assert.ok(source.includes('!isOpen && groupBadgeCount > 0'), 'Must show unread badge rollup when section is collapsed')
})

test('Collapsible navigation initializes with only active section expanded by default', () => {
  const groups = nav.primaryNavigation('operator', 'microschool')

  // Simulated active section: /dashboard -> section 'home'
  const currentSection = 'home'
  const currentPath = '/dashboard'

  const isGroupActive = (g) =>
    g.links.some((l) => currentSection === l.section || currentPath === l.href || nav.matchesPath(currentPath, l.href))

  const initial = {}
  groups.forEach((g, idx) => {
    const key = g.groupTitle || `group-${idx}`
    initial[key] = isGroupActive(g)
  })

  // Top group contains Dashboard (/dashboard)
  assert.equal(initial['Overview'], true, 'Overview group must be active')
  assert.equal(initial['Communication'], false, 'Communication must be collapsed by default')
  assert.equal(initial['Students & Admissions'], false, 'Students & Admissions must be collapsed by default')
  assert.equal(initial['Learning & Studios'], false, 'Learning & Studios must be collapsed by default')
  assert.equal(initial['Finance'], false, 'Finance must be collapsed by default')
  assert.equal(initial['Administration'], false, 'Administration must be collapsed by default')
})

test('Collapsible navigation expands active section when on deeper pages', () => {
  const groups = nav.primaryNavigation('operator', 'microschool')

  // Deeper page: /curriculum -> section 'curriculum'
  const currentSection = nav.navigationSection('operator', '/curriculum')
  const currentPath = '/curriculum'

  const isGroupActive = (g) =>
    g.links.some((l) => currentSection === l.section || currentPath === l.href || nav.matchesPath(currentPath, l.href))

  const state = {}
  groups.forEach((g, idx) => {
    const key = g.groupTitle || `group-${idx}`
    state[key] = isGroupActive(g)
  })

  assert.equal(state['Overview'], false, 'Overview group must be inactive')
  assert.equal(state['Communication'], false, 'Communication group must be inactive')
  assert.equal(state['Students & Admissions'], false, 'Students & Admissions must be collapsed')
  assert.equal(state['Learning & Studios'], true, 'Learning & Studios must be expanded because /curriculum is active')
  assert.equal(state['Finance'], false, 'Finance must be collapsed')
  assert.equal(state['Administration'], false, 'Administration must be collapsed')
})

test('Badge rollup sums unread counts across collapsed group links', () => {
  const groups = nav.primaryNavigation('operator', 'microschool')
  const studentsAdmissionsGroup = groups.find((g) => g.groupTitle === 'Students & Admissions')
  assert.ok(studentsAdmissionsGroup, 'Students & Admissions group must exist')

  const sampleBadges = {
    forms: 4,
    enrolment: 2,
  }

  const getGroupBadgeCount = (group) => {
    const seenSections = new Set()
    let count = 0
    for (const l of group.links) {
      if (!seenSections.has(l.section)) {
        seenSections.add(l.section)
        count += sampleBadges[l.section] ?? 0
      }
    }
    return count
  }

  assert.equal(getGroupBadgeCount(studentsAdmissionsGroup), 6, 'Total badges in collapsed group must be 6')
  assert.equal(badgesLib.badgeText(getGroupBadgeCount(studentsAdmissionsGroup)), '6')
})

test('Powered by Doodlepad footer uses text-[10px] micro-typography', () => {
  const source = readSource('src/components/layout/Sidebar.tsx')
  assert.match(
    source,
    /className=\{`px-4 pt-2 text-\[10px\] text-slate-400/,
    'Sidebar footer must use text-[10px] for smaller subtle brand attribution',
  )
})

test('Sidebar source implements isLinkActive and guards root prefix matching', () => {
  const source = readSource('src/components/layout/Sidebar.tsx')

  assert.ok(source.includes('const isLinkActive ='), 'Must define isLinkActive helper')
  assert.ok(
    source.includes("l.href === '/parents' || l.href === '/dashboard'"),
    'Must prevent generic root paths (/parents, /dashboard) from prefix-matching subroutes in other groups',
  )
})

test('Sidebar route changes expand the active group and can only clear a module selection', () => {
  const source = readSource('src/components/layout/Sidebar.tsx')
  const routeUpdate = source.split('if (expandedForLocation !== navigationLocation) {')[1]
    ?.split('const handleSelectModule')[0]

  assert.ok(routeUpdate)
  assert.deepEqual(Array.from(routeUpdate.matchAll(/setSelectedModule\(([^)]+)\)/g), (match) => match[1]), ["'all'"])
  assert.match(routeUpdate, /\[activeTitledGroup\]: true/)
})

test('Sidebar keeps every eligible group on Programs routes and expands Campus Management', () => {
  const require = createRequire(import.meta.url)
  const sourceFile = (relPath) => fileURLToPath(new URL(`../src/${relPath}`, import.meta.url))
  const { ARCHETYPE_PRESETS } = loadTypescript(sourceFile('lib/modules.ts'))
  const react = { react: require('react'), 'react/jsx-runtime': require('react/jsx-runtime') }
  const sidebarContext = loadTypescript(sourceFile('components/layout/SidebarContext.tsx'), react)
  let currentPath = '/programs'
  const { Sidebar } = loadTypescript(sourceFile('components/layout/Sidebar.tsx'), {
    ...react,
    '@/components/layout/SidebarContext': sidebarContext,
    'next/image': require('next/image'),
    'next/link': require('next/link'),
    'lucide-react': require('lucide-react'),
    'next/navigation': {
      usePathname: () => currentPath,
      useSearchParams: () => new URLSearchParams(),
      useRouter: () => ({}),
    },
  })

  for (const [archetype, preset] of Object.entries(ARCHETYPE_PRESETS)) {
    const moduleVisibility = {
      ...preset,
      'multi_program.programs_catalog': true,
      'multi_program.program_applications': true,
      'multi_program.camp_deposits': true,
    }
    const groupCount = nav.filterNavigationByModules(nav.primaryNavigation('operator', archetype), moduleVisibility)
      .filter((group) => group.groupTitle).length

    for (currentPath of ['/programs', '/programs/applications', '/programs/dropin', '/programs/finance', '/programs/broadcast']) {
      const html = renderToStaticMarkup(createElement(sidebarContext.SidebarProvider, null,
        createElement(Sidebar, { role: 'operator', moduleVisibility }),
      ))
      const headings = new Map(Array.from(
        html.matchAll(/<button[^>]* id="nav-header-([^"]+)"[^>]* aria-expanded="(true|false)"/g),
        ([, name, expanded]) => [name, expanded],
      ))
      const location = `${archetype} at ${currentPath}`

      assert.equal(headings.size, groupCount, location)
      assert.equal(headings.get('campus-management'), 'true', location)
      assert.equal(headings.get('overview'), 'false', location)
      assert.match(html, />All Modules</, location)
    }
  }
})

test('Active module and group resolution for parent and operator roles', () => {
  const resolveActiveGroup = (role, path, tab = '') => {
    const section = nav.navigationSection(role, path, tab)
    const groups = nav.primaryNavigation(role, 'microschool')
    const titledGroups = groups.filter((g) => Boolean(g.groupTitle))

    const isLinkActive = (l) => {
      if (path === '/staff' && section === 'timesheets' && l.section === 'staff') return false
      if (section && l.section && section === l.section) return true
      if (path === l.href) return true
      // Do not let generic root paths ('/parents', '/dashboard') prefix-match subroutes in other groups
      if (l.href === '/parents' || l.href === '/dashboard') return false
      return nav.matchesPath(path, l.href)
    }

    const isGroupActive = (group) => group.links.some(isLinkActive)
    const activeGroup = titledGroups.find((g) => isGroupActive(g))?.groupTitle
    const allActive = titledGroups.filter((g) => isGroupActive(g)).map((g) => g.groupTitle)

    return { activeGroup, allActive, isGroupActive, titledGroups }
  }

  // Parent Portal routes
  const parentCases = [
    { path: '/parents', expected: 'My Child' },
    { path: '/parents/feed', expected: 'My Child' },
    { path: '/parents/schedule', expected: 'My Child' },
    { path: '/parents/family', expected: 'Family & School', forbidden: 'My Child' },
    { path: '/parents/messages', expected: 'Family & School', forbidden: 'My Child' },
    { path: '/parents/billing', expected: 'Family & School', forbidden: 'My Child' },
    { path: '/parents/education', expected: 'Family & School', forbidden: 'My Child' },
    { path: '/forms', expected: 'Family & School', forbidden: 'My Child' },
  ]

  for (const { path: routePath, expected, forbidden } of parentCases) {
    const { activeGroup, allActive } = resolveActiveGroup('parent', routePath)
    assert.equal(
      activeGroup,
      expected,
      `For parent on ${routePath}, active group must be "${expected}", got "${activeGroup}"`,
    )
    if (forbidden) {
      assert.ok(
        !allActive.includes(forbidden),
        `For parent on ${routePath}, "${forbidden}" must NOT be active, but was included in: ${allActive.join(', ')}`,
      )
    }
  }

  // Operator routes
  const operatorCases = [
    { path: '/dashboard', expected: 'Overview' },
    { path: '/parents', expected: 'Communication', forbidden: 'Overview' },
    { path: '/students', expected: 'Students & Admissions' },
  ]

  for (const { path: routePath, expected, forbidden } of operatorCases) {
    const { activeGroup, allActive } = resolveActiveGroup('operator', routePath)
    assert.equal(
      activeGroup,
      expected,
      `For operator on ${routePath}, active group must be "${expected}", got "${activeGroup}"`,
    )
    if (forbidden) {
      assert.ok(
        !allActive.includes(forbidden),
        `For operator on ${routePath}, "${forbidden}" must NOT be active, but was included in: ${allActive.join(', ')}`,
      )
    }
  }
})
