import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'
import { fakeDatabase, loadTypescript } from './helpers/load-typescript.mjs'

const require = createRequire(import.meta.url)
const sourceFile = (path) => fileURLToPath(new URL(`../src/${path}`, import.meta.url))
const { ARCHETYPE_PRESETS } = loadTypescript(sourceFile('lib/modules.ts'))
const { filterNavigationByModules, primaryNavigation } = loadTypescript(sourceFile('lib/navigation.ts'))

function loadComponent(path, imports = {}) {
  const { outputText } = ts.transpileModule(readFileSync(sourceFile(path), 'utf8'), {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  })
  const compiled = { exports: {} }
  const requireDependency = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name]
    if (name === 'next/navigation') {
      return {
        usePathname: () => '/enrolment',
        useSearchParams: () => new URLSearchParams(),
        useRouter: () => ({}),
      }
    }
    if (name === '@/lib/supabase/client') {
      return {
        createClient() {
          throw new Error('Sidebar should render without a Supabase client')
        },
      }
    }
    if (name.startsWith('@/components/')) return loadComponent(`${name.slice(2)}.tsx`, imports)
    if (name.startsWith('@/lib/')) {
      return loadTypescript(sourceFile(`${name.slice(2)}.ts`), { react: require('react') })
    }
    return require(name)
  }
  new Function('module', 'exports', 'require', outputText)(compiled, compiled.exports, requireDependency)
  return compiled.exports
}

const { Sidebar } = loadComponent('components/layout/Sidebar.tsx', {
  // The collapse state lives in a provider that the dashboard layout mounts.
  '@/components/layout/SidebarContext': { useSidebar: () => ({ isCollapsed: false, toggleSidebar() {} }) },
})
const schoolLogoUrl = 'https://school.example/sage-logo.png'

function renderSidebar(logoUrl) {
  const html = renderToStaticMarkup(createElement(Sidebar, {
    role: 'operator',
    schoolName: 'Sage Montessori',
    schoolLogoUrl: logoUrl,
    moduleVisibility: ARCHETYPE_PRESETS.microschool,
  }))
  const [, header, footer] = html.match(/<aside\b[^>]*>.*?<header\b[^>]*>(.*?)<\/header>.*?<\/nav>.*?<footer\b[^>]*>(.*?)<\/footer>.*?<\/aside>/s) ?? []
  assert.ok(header && footer, 'Sidebar has branding regions above and below navigation')
  return { header, footer }
}

test('sidebar header uses the school name and custom logo', () => {
  const { header } = renderSidebar(schoolLogoUrl)
  assert.match(header, /<img\b[^>]*src="https:\/\/school\.example\/sage-logo\.png"/)
  assert.match(header, /Sage Montessori/)
  assert.doesNotMatch(header, /🎒|Microschool/)
  assert.doesNotMatch(header, /Doodlepad/)
})

test('sidebar without a logo keeps the school name and credits Doodlepad below navigation', () => {
  const { header, footer } = renderSidebar(null)
  assert.match(header, /Sage Montessori/)
  assert.doesNotMatch(header, /🎒|Microschool/)
  assert.doesNotMatch(header, /<img\b|Doodlepad/)
  assert.match(footer, /Powered by Doodlepad/)
})

test('operators have admissions and forms in their admissions group in every school model', () => {
  for (const archetype of ['microschool', 'childcare', 'elementary', 'custom']) {
    const groups = primaryNavigation('operator', archetype)
    const admissionsGroup = groups.find((group) => group.groupTitle && group.groupTitle.includes('Admissions'))
    assert.ok(admissionsGroup, archetype)
    const hrefs = admissionsGroup.links.map((link) => link.href)
    assert.ok(hrefs.includes('/enrolment') && hrefs.includes('/forms'), archetype)
    const otherRoutes = groups.filter((group) => group !== admissionsGroup)
      .flatMap((group) => group.links.map((link) => link.href))
    assert.ok(!otherRoutes.includes('/enrolment') && !otherRoutes.includes('/forms'), archetype)

    const visibleGroups = filterNavigationByModules(
      groups,
      { ...ARCHETYPE_PRESETS.microschool, forms: false },
      archetype,
    )
    const visibleAdmissionsGroup = visibleGroups.find((group) => group.groupTitle && group.groupTitle.includes('Admissions'))
    const visibleHrefs = visibleAdmissionsGroup?.links.map((link) => link.href) ?? []
    assert.ok(visibleHrefs.includes('/enrolment'), `${archetype} with Forms hidden retains enrolment`)
    assert.ok(!visibleHrefs.includes('/forms'), `${archetype} with Forms hidden hides forms`)
  }
})

const school = { id: 'sage-school', name: 'Sage Montessori', logoUrl: schoolLogoUrl }

function assertSchoolBrand(html) {
  const [, header, footer] = html.match(/<header\b[^>]*>(.*?)<\/header>.*?<footer\b[^>]*>(.*?)<\/footer>/s) ?? []
  assert.ok(header && footer, 'School branding wraps the page content')
  assert.match(header, /Sage Montessori/)
  assert.match(header, /<img\b[^>]*src="https:\/\/school\.example\/sage-logo\.png"/)
  assert.match(footer.replace(/<[^>]+>/g, ''), /Powered by Doodlepad/)
}

test('a public enrollment form uses the school associated with its token', async () => {
  const admin = {}
  const { default: EnrolPage } = loadComponent('app/enrol/[token]/page.tsx', {
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    '@/lib/enrolment': { formContent: () => ({}) },
    '@/lib/enrolment-server': {
      async findFormByToken(client, token) {
        assert.equal(client, admin)
        assert.equal(token, 'sage-application-token')
        return { school_id: school.id, is_open: true }
      },
    },
    '@/lib/school-profile': {
      async getSchoolProfile(client, schoolId) {
        assert.equal(client, admin)
        assert.equal(schoolId, school.id)
        return school
      },
    },
    '@/lib/enrolment-settings-server': { getSchoolEnrolmentSettings: async () => ({ custom_questions: [] }) },
    './EnrolmentForm': { EnrolmentForm: () => createElement('form') },
    './EoiForm': { EoiForm: () => createElement('form') },
  })

  const page = await EnrolPage({
    params: Promise.resolve({ token: 'sage-application-token' }),
    searchParams: Promise.resolve({}),
  })
  const html = renderToStaticMarkup(page)
  assertSchoolBrand(html)
  assert.match(html, /<form>/)
})

function receiptPage({ user }) {
  const billingPath = 'app/(dashboard)/parents/billing'
  const paid = {
    id: 'own-paid', school_id: school.id, status: 'paid', parent_email: 'Sage_Parent@example.com',
    title: 'November tuition', amount: 500, currency: 'USD', paid_at: '2026-11-03T15:00:00Z',
  }
  const schools = [{ id: school.id, module_visibility: { billing: true } }]
  const database = fakeDatabase({
    invoices: [
      paid,
      { ...paid, id: 'own-unpaid', status: 'sent', paid_at: null },
      { ...paid, id: 'own-draft', status: 'draft', paid_at: null },
      { ...paid, id: 'own-void', status: 'void', paid_at: null },
      { ...paid, id: 'other-parent', parent_email: 'sagexparent@example.com' },
    ],
    invoice_offline_payments: [],
    schools,
  })
  const admin = {
    from(table) {
      const query = database.from(table)
      return Object.assign(query, { overrideTypes: () => query })
    },
  }
  const notFound = new Error('Receipt not found')
  let schoolLookups = 0
  // The real getUserRole from '@/lib/auth/roles' runs, so role resolution follows app_metadata.
  const { default: ParentReceiptPage } = loadComponent(`${billingPath}/receipt/[id]/page.tsx`, {
    'next/navigation': {
      notFound: () => { throw notFound },
      redirect: (path) => { throw new Error(`Redirect to ${path}`) },
    },
    'next/link': { default: ({ href, children }) => createElement('a', { href }, children) },
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) },
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    '@/lib/school-context': { getSchoolIdsForUser: async () => [] },
    '@/lib/school-profile': {
      async getSchoolProfile(client, schoolId) {
        assert.equal(client, admin)
        assert.equal(schoolId, school.id)
        schoolLookups++
        return school
      },
    },
    '../../ReceiptSummary': loadComponent(`${billingPath}/ReceiptSummary.tsx`),
    './PrintReceiptButton': { PrintReceiptButton: () => null },
  })
  const openReceipt = (id) => ParentReceiptPage({ params: Promise.resolve({ id }) })
  return { openReceipt, notFound, lookups: () => schoolLookups, paid, schools }
}

const parentUser = { id: 'parent-1', email: 'sage_parent@example.com', email_confirmed_at: '2026-01-01', app_metadata: { role: 'parent' } }

test('printable receipts show the invoicing school to the parent of a paid invoice, and never another parent', async () => {
  const { openReceipt, notFound, lookups, paid } = receiptPage({ user: parentUser })
  const html = renderToStaticMarkup(await openReceipt(paid.id))
  assert.match(html, /Sage Montessori/)
  assert.match(html, /<img\b[^>]*src="https:\/\/school\.example\/sage-logo\.png"/)
  assert.match(html, /November tuition/)
  assert.match(html, /\$500\.00/)
  assert.match(html, /href="\/parents\/billing"/)
  await assert.rejects(openReceipt('other-parent'), (error) => error === notFound)
  await assert.rejects(openReceipt('missing'), (error) => error === notFound)
  assert.equal(lookups(), 1)
})

// Regression: an unpaid invoice once rendered as a "Payment receipt" with its full amount under
// "Amount Paid". Only a paid invoice is a receipt; anything else is indistinguishable from a missing one.
test('printable receipts are only issued for paid invoices', async () => {
  const { openReceipt, notFound, lookups } = receiptPage({ user: parentUser })
  for (const id of ['own-unpaid', 'own-draft', 'own-void']) {
    await assert.rejects(openReceipt(id), (error) => error === notFound, `${id} must not render as a payment receipt`)
  }
  assert.equal(lookups(), 0)
})

test('printable receipts are denied to an unconfirmed parent email', async () => {
  // An unconfirmed address proves nothing about who owns it.
  const { openReceipt, notFound, lookups, paid } = receiptPage({ user: { ...parentUser, email_confirmed_at: null } })
  await assert.rejects(openReceipt(paid.id), (error) => error === notFound)
  assert.equal(lookups(), 0)
})

test('printable receipts follow the invoicing school billing module', async () => {
  const { openReceipt, notFound, lookups, paid, schools } = receiptPage({ user: parentUser })
  schools[0].module_visibility = { billing: false }
  await assert.rejects(openReceipt(paid.id), (error) => error === notFound)
  assert.equal(lookups(), 0)
})
