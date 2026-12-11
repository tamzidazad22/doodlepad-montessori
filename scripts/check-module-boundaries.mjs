#!/usr/bin/env node
/**
 * Reports how far apps/web/src is from the target module boundaries. Report-only: violations
 * never fail it, only a broken config does. Reads files only; never contacts a database.
 * Usage: node scripts/check-module-boundaries.mjs [--module <id>] [--update-baseline]
 *
 * architecture/code-ownership.json maps files to modules, table-ownership.json maps tables to
 * modules and modules to layers, boundary-baseline.json holds the counts to compare against.
 *
 * Not seen, so real numbers are slightly higher:
 * - dynamic table names (.from(table)); check-table-ownership.mjs lists them
 * - .select(COLUMNS) and templates with ${}: embeds in there are not read
 * - embeds that name a foreign key column instead of a table (family:family_id(...))
 * - service role clients received as a parameter or from a wrapper function
 * - tables that SQL functions, triggers and policies touch inside the database
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { readFiles, scanCode } from './check-table-ownership.mjs'

const ts = createRequire(new URL('../apps/web/package.json', import.meta.url))('typescript')

const CODE = 'apps/web/src'
const TABLES = 'architecture/table-ownership.json'
const FILES = 'architecture/code-ownership.json'
const BASELINE = 'architecture/boundary-baseline.json'

const SHARED_MODULES = ['ui', 'kernel']

// ---------------------------------------------------------------------------
// File ownership
// ---------------------------------------------------------------------------
/** `*` matches anything except "/". A trailing "/" makes the pattern a directory prefix. */
function patternToRegExp(pattern) {
  const source = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '[^/]*')
  return new RegExp(`^${source}${pattern.endsWith('/') ? '' : '$'}`)
}

/**
 * Gives each path the module of its longest matching pattern. `problems` are config errors;
 * `stale` lists patterns that match no file, which is only a warning.
 */
export function mapFiles(ownership, modules, paths) {
  const problems = []
  const patterns = Object.entries(ownership).flatMap(([module, list]) => {
    if (!Object.hasOwn(modules, module)) {
      problems.push(`Unknown module "${module}" in ${FILES}. Use a module id listed in ${TABLES}.`)
    }
    return list.map((pattern) => ({ module, pattern, regExp: patternToRegExp(pattern), used: false }))
  })

  const owners = new Map()
  const unmapped = []
  for (const file of paths) {
    const matches = patterns.filter(({ regExp }) => regExp.test(file))
    for (const match of matches) match.used = true
    const longest = Math.max(...matches.map(({ pattern }) => pattern.length))
    const best = matches.filter(({ pattern }) => pattern.length === longest)
    const tied = best.find(({ module }) => module !== best[0].module)
    if (tied) {
      problems.push(
        `"${file}" matches "${best[0].pattern}" (${best[0].module}) and "${tied.pattern}" (${tied.module}) equally. Make one pattern longer.`,
      )
    }
    if (best.length) owners.set(file, best[0].module)
    else unmapped.push(file)
  }

  const stale = patterns.filter(({ used }) => !used).map(({ module, pattern }) => ({ module, pattern }))
  return { owners, unmapped, stale, problems }
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------
// table(...), alias:table(...) and table!hint(...), at any nesting depth
const EMBED = /(\w+)(?:!\w+)*\s*\(/g
const SERVICE_KEY = ['createAdminClient', 'SUPABASE_SERVICE_ROLE_KEY']

/** Reads imports, names embedded in literal .select() strings, and service key references. */
export function parseFile({ path: file, text }) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false)
  const lineAt = (position) => source.getLineAndCharacterOfPosition(position).line + 1
  const imports = []
  const embeds = []
  let serviceKeyLine = null

  const addImport = (node) => {
    if (node && ts.isStringLiteralLike(node)) {
      imports.push({ specifier: node.text, line: lineAt(node.getStart(source)) })
    }
  }
  const addEmbeds = (node) => {
    if (!ts.isStringLiteralLike(node)) return ts.forEachChild(node, addEmbeds)
    const start = node.getStart(source)
    for (const match of node.getText(source).matchAll(EMBED)) {
      embeds.push({ name: match[1], line: lineAt(start + match.index) })
    }
  }

  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      addImport(node.moduleSpecifier)
    } else if (ts.isImportTypeNode(node)) {
      addImport(node.argument.literal)
    } else if (ts.isCallExpression(node) && node.arguments.length) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        addImport(node.arguments[0])
      } else if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'select') {
        addEmbeds(node.arguments[0])
      }
    } else if ((ts.isIdentifier(node) || ts.isStringLiteralLike(node)) && SERVICE_KEY.includes(node.text)) {
      serviceKeyLine ??= lineAt(node.getStart(source))
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return { imports, embeds, serviceKeyLine }
}

/**
 * Resolves "@/x" and relative specifiers to a path in `paths`. Returns undefined for packages and
 * for other existing files (CSS, JSON), and null when nothing is found.
 */
export function resolveImport(from, specifier, paths, exists = () => false) {
  if (!/^(?:@|\.\.?)(?:\/|$)/.test(specifier)) return undefined
  const base = specifier.startsWith('@')
    ? path.posix.normalize(specifier.slice(2))
    : path.posix.join(path.posix.dirname(from), specifier)
  for (const suffix of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
    if (paths.has(base + suffix)) return base + suffix
  }
  return path.posix.extname(base) && exists(base) ? undefined : null
}

// ---------------------------------------------------------------------------
// Analysis
// ---------------------------------------------------------------------------
/** Layering rule: platform <- core <- feature <- experience; only core modules may use a sibling. */
export function isAllowed(from, to, modules) {
  const [fromLayer, toLayer] = [modules[from].layer, modules[to].layer]
  if (from === to || toLayer === 'platform') return true
  if (toLayer === 'core') return fromLayer !== 'platform'
  return toLayer === 'feature' && fromLayer === 'experience'
}

/** Module pairs that import each other, and the largest group where each module reaches all others. */
export function findCycles(links) {
  const targets = new Map()
  for (const { module, target } of links) {
    targets.set(module, (targets.get(module) ?? new Set()).add(target))
  }
  const ids = [...targets.keys()].sort()
  const mutualPairs = ids.flatMap((a) =>
    ids.filter((b) => a < b && targets.get(a).has(b) && targets.get(b).has(a)).map((b) => [a, b]),
  )

  const reachable = new Map(
    ids.map((id) => {
      const seen = new Set()
      const queue = [id]
      while (queue.length) {
        for (const next of targets.get(queue.pop()) ?? []) {
          if (!seen.has(next)) {
            seen.add(next)
            queue.push(next)
          }
        }
      }
      return [id, seen]
    }),
  )
  const groups = ids.map((a) => ids.filter((b) => reachable.get(a).has(b) && reachable.get(b).has(a)))
  const largestGroup = groups.reduce((best, group) => (group.length > best.length ? group : best), [])
  return { mutualPairs, largestGroup }
}

/** `files` is [{ path, text }] with paths relative to apps/web/src. */
export function analyze({ ownership, registry, files, exists }) {
  const { modules } = registry
  const paths = new Set(files.map((file) => file.path))
  const { owners, unmapped, stale, problems } = mapFiles(ownership, modules, paths)
  const result = {
    owners,
    unmapped,
    stale,
    problems,
    links: [],
    tables: [],
    functions: [],
    embeds: [],
    serviceKey: [],
    unresolved: [],
  }
  if (problems.length) return result

  const addForeign = (kind, section, { name, file, line }) => {
    const module = owners.get(file)
    const owner = Object.hasOwn(registry[section], name) ? registry[section][name].owner : undefined
    if (module && owner && module !== owner) result[kind].push({ module, file, line, name, owner })
  }

  for (const file of files) {
    const module = owners.get(file.path)
    const { imports, embeds, serviceKeyLine } = parseFile(file)

    const linked = new Set()
    for (const { specifier, line } of imports) {
      const to = resolveImport(file.path, specifier, paths, exists)
      if (to === null) result.unresolved.push({ file: file.path, line, specifier })
      const target = owners.get(to)
      if (!module || !target || module === target || linked.has(to)) continue
      linked.add(to)
      result.links.push({
        module,
        target,
        file: file.path,
        line,
        to,
        crossModule: !SHARED_MODULES.includes(target) && !to.includes('/contract/'),
        wrongDirection: !isAllowed(module, target, modules),
      })
    }

    for (const { name, line } of embeds) addForeign('embeds', 'tables', { name, file: file.path, line })
    if (serviceKeyLine && module && modules[module].layer !== 'platform') {
      result.serviceKey.push({ module, file: file.path, line: serviceKeyLine })
    }
  }
  for (const call of scanCode(files).calls) {
    if (call.kind !== 'buckets') addForeign(call.kind, call.kind, call)
  }
  return { ...result, ...findCycles(result.links) }
}

/** The counts stored in the baseline: totals, and the same metrics per module. */
export function countViolations(result, modules) {
  const count = (list, test) => list.filter(test).length
  const metrics = (inModule) => ({
    wrongDirectionImports: count(result.links, (link) => link.wrongDirection && inModule(link)),
    foreignTables: count(result.tables, inModule),
    foreignFunctions: count(result.functions, inModule),
    foreignEmbeds: count(result.embeds, inModule),
    serviceKeyFiles: count(result.serviceKey, inModule),
  })
  return {
    totals: {
      crossModuleImports: count(result.links, (link) => link.crossModule),
      ...metrics(() => true),
      mutualPairs: result.mutualPairs.length,
      largestCycleSize: result.largestGroup.length,
      unmappedFiles: result.unmapped.length,
      unresolvedImports: result.unresolved.length,
    },
    modules: Object.fromEntries(
      Object.keys(modules).map((id) => [
        id,
        {
          importsOut: count(result.links, (link) => link.crossModule && link.module === id),
          importsIn: count(result.links, (link) => link.crossModule && link.target === id),
          ...metrics(({ module }) => module === id),
        },
      ]),
    ),
  }
}

/** Tables by number of other modules that query or embed them, then by call sites. */
export function sharedTables({ tables, embeds }) {
  const shared = new Map()
  for (const { name, owner, module } of [...tables, ...embeds]) {
    const entry = shared.get(name) ?? { name, owner, modules: new Set(), calls: 0 }
    entry.modules.add(module)
    entry.calls += 1
    shared.set(name, entry)
  }
  return [...shared.values()].sort(
    (a, b) => b.modules.size - a.modules.size || b.calls - a.calls || (a.name < b.name ? -1 : 1),
  )
}

// ---------------------------------------------------------------------------
// Repo loading and output
// ---------------------------------------------------------------------------
const readJson = (root, file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'))

export function loadRepo(root) {
  return {
    registry: readJson(root, TABLES),
    ownership: readJson(root, FILES),
    files: readFiles(root, CODE, /\.tsx?$/).map(({ path: file, text }) => ({
      path: file.slice(CODE.length + 1),
      text,
    })),
    exists: (file) => existsSync(path.join(root, CODE, file)),
  }
}

/** "312", "312 (+4)" or "312 (-4)" */
export function withChange(value, previous = value) {
  const change = value - previous
  return change ? `${value} (${change > 0 ? '+' : ''}${change})` : `${value}`
}

const foreignAccess = (counts) =>
  counts && counts.foreignTables + counts.foreignFunctions + counts.foreignEmbeds

function printReport(result, counts, baseline) {
  const { totals } = counts
  const old = baseline?.totals
  const line = (label, value, previous) => console.log(`${label.padEnd(40)}${withChange(value, previous)}`)

  console.log(baseline ? 'Module boundaries, change versus baseline in brackets' : 'Module boundaries, no baseline yet')
  line('A. Cross-module imports', totals.crossModuleImports, old?.crossModuleImports)
  line('B. Wrong-direction imports', totals.wrongDirectionImports, old?.wrongDirectionImports)
  line('C. Module pairs importing each other', totals.mutualPairs, old?.mutualPairs)
  line('   Modules in the largest cycle', totals.largestCycleSize, old?.largestCycleSize)
  line('D. Foreign table access', foreignAccess(totals), foreignAccess(old))
  line("   .from('table')", totals.foreignTables, old?.foreignTables)
  line("   .rpc('function')", totals.foreignFunctions, old?.foreignFunctions)
  line("   embeds in .select('...')", totals.foreignEmbeds, old?.foreignEmbeds)
  line('E. Service key files outside platform', totals.serviceKeyFiles, old?.serviceKeyFiles)

  const row = (id, cells) => console.log(`${id.padEnd(15)}${cells.map((cell) => `${cell}`.padStart(11)).join('')}`)
  const fileCounts = new Map()
  for (const id of result.owners.values()) fileCounts.set(id, (fileCounts.get(id) ?? 0) + 1)
  console.log()
  row('Module', ['files', 'A out', 'A in', 'B', 'D', 'E'])
  for (const [id, now] of Object.entries(counts.modules)) {
    if (!fileCounts.has(id)) continue
    const before = baseline?.modules[id]
    row(id, [
      fileCounts.get(id),
      withChange(now.importsOut, before?.importsOut),
      withChange(now.importsIn, before?.importsIn),
      withChange(now.wrongDirectionImports, before?.wrongDirectionImports),
      withChange(foreignAccess(now), foreignAccess(before)),
      withChange(now.serviceKeyFiles, before?.serviceKeyFiles),
    ])
  }

  console.log('\nMost shared tables (.from and embeds outside the owning module):')
  for (const { name, owner, modules, calls } of sharedTables(result).slice(0, 10)) {
    console.log(`  ${`${name} (${owner})`.padEnd(40)}${modules.size} modules, ${calls} call sites`)
  }

  console.log(`\nModule pairs importing each other (${result.mutualPairs.length}):`)
  for (const [a, b] of result.mutualPairs) console.log(`  ${a} <-> ${b}`)
  console.log(`\nLargest cycle (${result.largestGroup.length}): ${result.largestGroup.join(', ') || 'none'}`)

  console.log(`\nUnresolved imports: ${withChange(totals.unresolvedImports, old?.unresolvedImports)}`)
  for (const { file, line, specifier } of result.unresolved) console.log(`  ${CODE}/${file}:${line} ${specifier}`)
  console.log(`\nUnmapped files: ${withChange(totals.unmappedFiles, old?.unmappedFiles)}`)
  for (const file of result.unmapped) console.log(`  ${CODE}/${file}`)
  if (result.unmapped.length) console.log(`  Add them to a module in ${FILES}.`)
  console.log(`\nPatterns matching no file: ${result.stale.length}`)
  for (const { module, pattern } of result.stale) console.log(`  ${pattern} (${module})`)
  if (result.stale.length) console.log(`  Update or remove them in ${FILES}.`)
}

function printModule(result, id) {
  const print = (title, list, describe) => {
    const own = list.filter(({ module }) => module === id)
    console.log(`\n${title} (${own.length})`)
    for (const item of own) console.log(`  ${CODE}/${item.file}:${item.line}${describe(item)}`)
  }
  const describeLink = ({ target, to }) => ` -> ${target}: ${to}`
  const describeAccess = ({ name, owner }) => ` ${name} (${owner})`

  console.log(`Violations in module "${id}"`)
  print('A. Cross-module imports', result.links.filter((link) => link.crossModule), describeLink)
  print('B. Wrong-direction imports', result.links.filter((link) => link.wrongDirection), describeLink)
  print("D. Foreign .from('table')", result.tables, describeAccess)
  print("D. Foreign .rpc('function')", result.functions, describeAccess)
  print("D. Foreign embeds in .select('...')", result.embeds, describeAccess)
  print('E. Service key', result.serviceKey, () => '')
}

function main() {
  const { values: options } = parseArgs({
    options: { module: { type: 'string' }, 'update-baseline': { type: 'boolean' } },
  })
  const root = fileURLToPath(new URL('..', import.meta.url))
  const repo = loadRepo(root)
  const { modules } = repo.registry
  const result = analyze(repo)
  if (options.module !== undefined && !Object.hasOwn(modules, options.module)) {
    result.problems.push(`Unknown module "${options.module}". Use a module id listed in ${TABLES}.`)
  }
  if (result.problems.length) {
    for (const problem of result.problems) console.error(`CONFIG ERROR: ${problem}`)
    process.exitCode = 1
    return
  }

  const counts = countViolations(result, modules)
  if (options.module !== undefined) printModule(result, options.module)
  else printReport(result, counts, existsSync(path.join(root, BASELINE)) ? readJson(root, BASELINE) : null)

  if (options['update-baseline']) {
    writeFileSync(path.join(root, BASELINE), `${JSON.stringify(counts, null, 2)}\n`)
    console.log(`\nBaseline written to ${BASELINE}.`)
  }
}

// Only runs when invoked directly (not when imported by tests)
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
