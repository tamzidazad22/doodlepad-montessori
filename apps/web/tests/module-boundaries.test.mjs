import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const { mapFiles, parseFile, resolveImport, isAllowed, findCycles, analyze, countViolations, sharedTables, loadRepo, withChange } =
  await import(new URL('../../../scripts/check-module-boundaries.mjs', import.meta.url).href)

const modules = {
  kernel: { layer: 'platform' },
  ui: { layer: 'platform' },
  files: { layer: 'platform' },
  staff: { layer: 'core' },
  classes: { layer: 'core' },
  billing: { layer: 'feature' },
  forms: { layer: 'feature' },
  homes: { layer: 'experience' },
  copilot: { layer: 'experience' },
}
const ownership = Object.fromEntries(Object.keys(modules).map((id) => [id, [`${id}/`]]))
const registry = {
  modules,
  tables: { invoices: { owner: 'billing' }, school_classes: { owner: 'classes' }, staff_members: { owner: 'staff' } },
  functions: { pay_invoice: { owner: 'billing' } },
}

/** Analyzes { path: text }, with every module owning the folder of its own name. */
function run(sources) {
  const files = Object.entries(sources).map(([path, text]) => ({ path, text }))
  return analyze({ ownership, registry, files })
}
const specifiers = (text) => parseFile({ path: 'a.tsx', text }).imports.map(({ specifier }) => specifier)
const embeds = (text) => parseFile({ path: 'a.ts', text }).embeds.map(({ name }) => name)

test('the real config has only known modules and no ties', () => {
  const { ownership, registry, files } = loadRepo(fileURLToPath(new URL('../../..', import.meta.url)))
  const { owners, problems } = mapFiles(ownership, registry.modules, files.map((file) => file.path))
  assert.deepEqual(problems, [])
  // Guards against a scan that silently finds nothing.
  assert.equal(owners.get('lib/billing.ts'), 'billing')
})

// --- File ownership ---

test('exact files, directories, * and literal brackets match; the longest pattern wins', () => {
  const { owners, unmapped, problems } = mapFiles(
    {
      classes: ['app/(dashboard)/classes/', 'lib/class*'],
      billing: ['app/(dashboard)/classes/[id]/fees/', 'lib/class-fees.ts'],
    },
    modules,
    [
      'app/(dashboard)/classes/page.tsx',
      'app/(dashboard)/classes/[id]/fees/page.tsx',
      'app/dashboard/classes/page.tsx',
      'lib/classes.ts',
      'lib/class-fees.ts',
      'lib/class/nested.ts',
      'lib/class-fees.tsx',
    ],
  )
  assert.deepEqual([...owners], [
    ['app/(dashboard)/classes/page.tsx', 'classes'],
    ['app/(dashboard)/classes/[id]/fees/page.tsx', 'billing'],
    ['lib/classes.ts', 'classes'],
    ['lib/class-fees.ts', 'billing'],
    ['lib/class-fees.tsx', 'classes'],
  ])
  assert.deepEqual(unmapped, ['app/dashboard/classes/page.tsx', 'lib/class/nested.ts'])
  assert.deepEqual(problems, [])
})

test('ties between modules and unknown modules are config errors', () => {
  const { problems } = mapFiles({ classes: ['lib/a*'], billing: ['lib/*b'], nobody: [] }, modules, ['lib/ab'])
  assert.equal(problems.length, 2)
  assert.match(problems[0], /Unknown module "nobody"/)
  assert.match(problems[1], /"lib\/ab" matches "lib\/a\*" \(classes\) and "lib\/\*b" \(billing\) equally/)

  const sameModule = mapFiles({ classes: ['lib/a*', 'lib/*b'] }, modules, ['lib/ab'])
  assert.deepEqual(sameModule.problems, [])
})

test('a pattern that matches no file is only a warning and the analysis continues', () => {
  const result = analyze({
    ownership: { billing: ['billing/', 'lib/gone.ts'], staff: ['staff/'] },
    registry,
    files: [
      { path: 'billing/a.ts', text: "import '@/staff/a'" },
      { path: 'staff/a.ts', text: '' },
    ],
  })
  assert.deepEqual(result.problems, [])
  assert.deepEqual(result.stale, [{ module: 'billing', pattern: 'lib/gone.ts' }])
  assert.equal(result.links.length, 1)
})

// --- Parsing ---

test('every import form is found, comments and strings are not', () => {
  assert.deepEqual(
    specifiers(`
      import a from './a'
      import type { B } from './b'
      import './c'
      export * from './d'
      export type { E } from './e'
      type F = import('./f').F
      const g = await import('./g')
      const h = dynamic(() => import("./h"))
      // import x from './no'
      /* import x from './no' */
      const text = "import x from './no'"
      export const own = 1
    `),
    ['./a', './b', './c', './d', './e', './f', './g', './h'],
  )
})

test('imports resolve by alias, relative path, extension and index file', () => {
  const paths = new Set(['lib/a.ts', 'lib/b.tsx', 'lib/c/index.ts', 'lib/c/d.ts'])
  const exists = (file) => file === 'app/site.css' || file === 'lib'
  const resolve = (specifier) => resolveImport('lib/c/d.ts', specifier, paths, exists)
  assert.equal(resolve('@/lib/a'), 'lib/a.ts')
  assert.equal(resolve('../b'), 'lib/b.tsx')
  assert.equal(resolve('.'), 'lib/c/index.ts')
  assert.equal(resolve('@/lib/c'), 'lib/c/index.ts')
  assert.equal(resolve('../a.ts'), 'lib/a.ts')
  // Packages and other existing files are not links; anything else is reported.
  assert.equal(resolve('react'), undefined)
  assert.equal(resolve('@supabase/supabase-js'), undefined)
  assert.equal(resolve('@/app/site.css'), undefined)
  assert.equal(resolve('@/lib/missing'), null)
  assert.equal(resolve('@/lib'), null)
})

test('embeds are read from literal select strings, including nested ones', () => {
  assert.deepEqual(embeds("db.from('x').select('id, one(id, two(name)), alias:three(id), four!inner(id), five!x!left (id)')"), [
    'one', 'two', 'three', 'four', 'five',
  ])
  assert.deepEqual(embeds("db.select(full ? 'one(id)' : 'id, ' + 'two(id)')"), ['one', 'two'])
  assert.deepEqual(embeds("db.select(COLUMNS); db.select(); other('one(id)') // .select('two(id)')"), [])
  assert.deepEqual(parseFile({ path: 'a.ts', text: 'db\r\n  .select(`id,\r\n    one(id)`)' }).embeds, [{ name: 'one', line: 3 }])
})

// --- Metrics ---

test('layering rules', () => {
  const allowed = [
    ['files', 'kernel'], ['billing', 'files'], ['homes', 'files'],
    ['staff', 'classes'], ['billing', 'staff'], ['homes', 'staff'], ['homes', 'billing'],
  ]
  const wrong = [
    ['files', 'staff'], ['files', 'billing'], ['files', 'homes'], ['staff', 'billing'],
    ['billing', 'forms'], ['billing', 'homes'], ['homes', 'copilot'],
  ]
  for (const [from, to] of allowed) assert.equal(isAllowed(from, to, modules), true, `${from} -> ${to}`)
  for (const [from, to] of wrong) assert.equal(isAllowed(from, to, modules), false, `${from} -> ${to}`)
})

test('import links are counted once per file pair; ui, kernel, contracts and own files are exempt', () => {
  const result = run({
    'billing/a.ts': `
      import { x } from '@/staff/a'
      import type { X } from '../staff/a'
      import '@/forms/a'
      import '@/forms/contract/api'
      import '@/ui/a'
      import '@/kernel/a'
      import './b'
      import './missing'`,
    'billing/b.ts': '',
    'staff/a.ts': '',
    'forms/a.ts': '',
    'forms/contract/api.ts': '',
    'ui/a.ts': '',
    'kernel/a.ts': '',
  })
  assert.deepEqual(result.links.filter((link) => link.crossModule).map((link) => link.to), ['staff/a.ts', 'forms/a.ts'])
  // Layering still applies to contracts.
  assert.deepEqual(result.links.filter((link) => link.wrongDirection).map((link) => link.to), ['forms/a.ts', 'forms/contract/api.ts'])
  assert.deepEqual(result.unresolved, [{ file: 'billing/a.ts', line: 9, specifier: './missing' }])
})

test('cycles list mutual pairs and the largest strongly connected group', () => {
  const links = (...pairs) => pairs.map(([module, target]) => ({ module, target }))
  assert.deepEqual(findCycles(links(['a', 'b'], ['b', 'c'], ['c', 'a'], ['c', 'd'], ['d', 'e'], ['e', 'd'])), {
    mutualPairs: [['d', 'e']],
    largestGroup: ['a', 'b', 'c'],
  })
  assert.deepEqual(findCycles(links(['a', 'b'])), { mutualPairs: [], largestGroup: [] })
})

test('foreign tables, functions and embeds are counted per call site', () => {
  const result = run({
    'billing/a.ts': `
      db.from('invoices').select('*, staff_members(name), unknown(id), invoices(id)')
      db.from('staff_members'); db.from('staff_members')
      db.storage.from('staff_members')
      db.from('not_registered')
      db.rpc('pay_invoice')`,
    'homes/a.ts': "db.rpc('pay_invoice'); db.from('staff_members'); db.from('invoices')",
    'other/a.ts': "db.from('invoices')",
  })
  assert.deepEqual(
    result.tables.map(({ module, line, name }) => `${module}:${line} ${name}`),
    ['billing:3 staff_members', 'billing:3 staff_members', 'homes:1 staff_members', 'homes:1 invoices'],
  )
  assert.deepEqual(result.functions, [{ module: 'homes', file: 'homes/a.ts', line: 1, name: 'pay_invoice', owner: 'billing' }])
  assert.deepEqual(result.embeds.map(({ line, name }) => `${line} ${name}`), ['2 staff_members'])
  assert.deepEqual(result.unmapped, ['other/a.ts'])
  assert.deepEqual(
    sharedTables(result).map(({ name, modules, calls }) => [name, modules.size, calls]),
    [['staff_members', 2, 4], ['invoices', 1, 1]],
  )
})

test('service key files are counted outside the platform layer only', () => {
  const result = run({
    'kernel/a.ts': 'export function createAdminClient() { return process.env.SUPABASE_SERVICE_ROLE_KEY }',
    'staff/a.ts': "import { createAdminClient } from '@/kernel/a'\ncreateAdminClient()",
    'billing/a.ts': "\nconst key = process.env['SUPABASE_SERVICE_ROLE_KEY']",
    'forms/a.ts': '// createAdminClient()',
  })
  assert.deepEqual(result.serviceKey, [
    { module: 'staff', file: 'staff/a.ts', line: 1 },
    { module: 'billing', file: 'billing/a.ts', line: 2 },
  ])
})

test('counts give totals and the same metrics per module', () => {
  const { totals, modules: perModule } = countViolations(
    run({ 'billing/a.ts': "import '@/forms/a'\ndb.from('staff_members')", 'forms/a.ts': "import '@/billing/a'" }),
    modules,
  )
  assert.deepEqual(totals, {
    crossModuleImports: 2,
    wrongDirectionImports: 2,
    foreignTables: 1,
    foreignFunctions: 0,
    foreignEmbeds: 0,
    serviceKeyFiles: 0,
    mutualPairs: 1,
    largestCycleSize: 2,
    unmappedFiles: 0,
    unresolvedImports: 0,
  })
  assert.deepEqual(perModule.billing, {
    importsOut: 1,
    importsIn: 1,
    wrongDirectionImports: 1,
    foreignTables: 1,
    foreignFunctions: 0,
    foreignEmbeds: 0,
    serviceKeyFiles: 0,
  })
})

test('change versus baseline is shown only when there is one', () => {
  assert.equal(withChange(312, 308), '312 (+4)')
  assert.equal(withChange(312, 316), '312 (-4)')
  assert.equal(withChange(312, 312), '312')
  assert.equal(withChange(312, undefined), '312')
})
