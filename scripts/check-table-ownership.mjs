#!/usr/bin/env node
/**
 * Checks that every table, SQL function and storage bucket has an owning module in
 * architecture/table-ownership.json. Reads files only; never contacts a database.
 * Usage: node scripts/check-table-ownership.mjs
 */

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REGISTRY = 'architecture/table-ownership.json'
const MIGRATIONS = 'supabase/migrations'
const CODE = 'apps/web/src'

const LAYERS = ['platform', 'core', 'feature', 'experience']
const STATUSES = ['active', 'legacy', 'phantom']

// ---------------------------------------------------------------------------
// Migrations
// ---------------------------------------------------------------------------
const SQL_STRING_OR_COMMENT = /'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g
const IDENT = '(?:"[^"]+"|[\\w$]+)'
const SQL_NAME = new RegExp(`^\\s*(?:(${IDENT})\\s*\\.\\s*)?(${IDENT})`)
// The lookahead captures the rest of the statement without consuming it. Temp tables never match.
const SQL_STATEMENT =
  /\b(create|drop|alter)\s+(?:or\s+replace\s+)?(?:unlogged\s+)?(table|function)\s+(?:if\s+(?:not\s+)?exists\s+)?(?:only\s+)?(?=([^;]*))/gi

/** First identifier in the text, or null when it belongs to a schema other than public. */
function sqlName(text) {
  const match = SQL_NAME.exec(text)
  if (!match) return null
  const [schema, name] = match
    .slice(1)
    .map((id) => (id?.startsWith('"') ? id.slice(1, -1) : id?.toLowerCase()))
  return schema && schema !== 'public' ? null : name
}

/**
 * Replays migrations in file order. `files` is [{ path, text }]. Returns name -> file maps of what
 * exists at the end, plus `alteredTables`: tables altered but not created here (baseline tables).
 */
export function scanMigrations(files) {
  const tables = new Map()
  const functions = new Map()
  const buckets = new Map()
  const alteredTables = new Set()

  for (const { path: file, text } of [...files].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    const noComments = text.replace(SQL_STRING_OR_COMMENT, (m) => (m[0] === "'" ? m : ' '))
    const noStrings = text.replace(SQL_STRING_OR_COMMENT, (m) => (m[0] === "'" ? "''" : ' '))

    for (const [, verb, kind, rest] of noStrings.matchAll(SQL_STATEMENT)) {
      const action = verb.toLowerCase()
      const isTable = kind.toLowerCase() === 'table'
      const found = isTable ? tables : functions

      if (action === 'drop') {
        // "DROP TABLE a, b" or "DROP FUNCTION f(uuid, text), g()"
        for (const part of rest.replace(/\([^()]*\)/g, '').split(',')) {
          found.delete(sqlName(part))
          if (isTable) alteredTables.delete(sqlName(part))
        }
        continue
      }

      const name = sqlName(rest)
      if (!name) continue
      if (action === 'create') {
        if (!found.has(name)) found.set(name, file)
      } else if (isTable) {
        const renamed = /\srename\s+to\s+(.*)/is.exec(rest)
        if (renamed) {
          tables.delete(name)
          alteredTables.delete(name)
          tables.set(sqlName(renamed[1]), file)
        } else {
          alteredTables.add(name)
        }
      }
    }

    for (const [, values] of noComments.matchAll(
      /insert\s+into\s+storage\.buckets\s*\(\s*id\b[^)]*\)\s*values([^;]*)/gi,
    )) {
      for (const [, id] of values.matchAll(/\(\s*'([^']+)'/g)) buckets.set(id, file)
    }
  }

  return { tables, functions, buckets, alteredTables }
}

// ---------------------------------------------------------------------------
// Application code
// ---------------------------------------------------------------------------
const COMMENT_LINE = /^[ \t]*(?:\/\/|\/?\*).*$/gm
const CONSTANT = /\bconst\s+([A-Z][A-Z0-9_]*)\s*(?::\s*string\s*)?=\s*(['"`])([^'"`$\r\n]+)\2/g
const CALL = /([\w$]*)\s*[?!]?\s*\.\s*(from|rpc)\s*\(\s*(?:(['"`])([^'"`$\r\n]+)\3\s*(?:[,)]|as\b)|([^\s,()]*))/g
const NOT_A_CLIENT = /^(?:\w*Array|Buffer|Readable|ReadableStream)$/

/**
 * Finds .from('x'), .rpc('x') and storage.from('x') in app code. UPPER_CASE string constants are
 * resolved from the same file, or from another file when only one value has that name.
 * `calls` lists every named call site: { kind, name, file, line }.
 */
export function scanCode(files) {
  const found = { tables: new Map(), functions: new Map(), buckets: new Map(), calls: [], unresolved: [] }
  const sources = files.map(({ path: file, text }) => {
    const code = text.replace(COMMENT_LINE, '')
    const constants = new Map([...code.matchAll(CONSTANT)].map((m) => [m[1], m[3]]))
    return { file, code, constants }
  })
  const shared = new Map()
  for (const { constants } of sources) {
    for (const [name, value] of constants) {
      shared.set(name, (shared.get(name) ?? new Set()).add(value))
    }
  }

  for (const { file, code, constants } of sources) {
    for (const match of code.matchAll(CALL)) {
      const [, receiver, method, , literal, expression] = match
      if (method === 'from' && NOT_A_CLIENT.test(receiver)) continue

      const kind = method === 'rpc' ? 'functions' : receiver === 'storage' ? 'buckets' : 'tables'
      const values = shared.get(expression)
      const name =
        literal ?? constants.get(expression) ?? (values?.size === 1 ? [...values][0] : undefined)
      const line = code.slice(0, match.index + match[0].length).split('\n').length
      if (name) {
        if (!found[kind].has(name)) found[kind].set(name, file)
        found.calls.push({ kind, name, file, line })
      } else {
        found.unresolved.push(`${file}:${line} ${kind === 'buckets' ? 'storage' : ''}.${method}(${expression})`)
      }
    }
  }
  return found
}

// ---------------------------------------------------------------------------
// Check
// ---------------------------------------------------------------------------
/** Returns a list of problem messages; empty when the registry is complete and valid. */
export function findProblems(registry, db, code) {
  const problems = []

  for (const [id, { layer }] of Object.entries(registry.modules)) {
    if (!LAYERS.includes(layer)) {
      problems.push(`Module "${id}" has invalid layer "${layer}". Use one of: ${LAYERS.join(', ')}.`)
    }
  }

  for (const [section, label] of [
    ['tables', 'Table'],
    ['functions', 'SQL function'],
    ['buckets', 'Storage bucket'],
  ]) {
    const entries = registry[section]
    const inUse = new Map([...code[section], ...db[section]])

    for (const [name, file] of inUse) {
      if (!Object.hasOwn(entries, name)) {
        problems.push(
          `${label} "${name}" (${file}) has no owner. Add it under "${section}" in ${REGISTRY} with its owning module.`,
        )
      }
    }

    for (const [name, { owner, status }] of Object.entries(entries)) {
      if (!Object.hasOwn(registry.modules, owner)) {
        problems.push(`${label} "${name}" has unknown owner "${owner}". Use a module id listed in ${REGISTRY}.`)
      }
      if (section === 'tables' && !STATUSES.includes(status)) {
        problems.push(`${label} "${name}" has invalid status "${status}". Use one of: ${STATUSES.join(', ')}.`)
      }
      if (!inUse.has(name) && !(section === 'tables' && db.alteredTables.has(name))) {
        problems.push(
          `${label} "${name}" is in ${REGISTRY} but not in migrations or app code. Remove the stale entry.`,
        )
      }
    }
  }
  return problems
}

/** Known tables that no migration creates (they predate the migrations, or do not exist). */
export function tablesWithoutMigration(registry, db, code) {
  return [...new Set([...Object.keys(registry.tables), ...code.tables.keys()])]
    .filter((name) => !db.tables.has(name))
    .sort()
}

// ---------------------------------------------------------------------------
// Repo loading and summary
// ---------------------------------------------------------------------------
export function readFiles(root, dir, pattern) {
  return readdirSync(path.join(root, dir), { recursive: true })
    .map((file) => `${dir}/${file.replaceAll('\\', '/')}`)
    .filter((file) => pattern.test(file))
    .sort()
    .map((file) => ({ path: file, text: readFileSync(path.join(root, file), 'utf8') }))
}

export function checkRepo(root) {
  const registry = JSON.parse(readFileSync(path.join(root, REGISTRY), 'utf8'))
  const db = scanMigrations(readFiles(root, MIGRATIONS, /\.sql$/))
  const code = scanCode(readFiles(root, CODE, /\.[cm]?[jt]sx?$/))
  return {
    registry,
    unresolved: code.unresolved,
    withoutMigration: tablesWithoutMigration(registry, db, code),
    problems: findProblems(registry, db, code),
  }
}

function printReport({ registry, unresolved, withoutMigration, problems }) {
  const tables = Object.values(registry.tables)
  console.log(`Tables per module (${tables.length} total):`)
  for (const id of Object.keys(registry.modules)) {
    const count = tables.filter((table) => table.owner === id).length
    if (count) console.log(`  ${id.padEnd(14)}${count}`)
  }

  console.log(`\nNo migration creates this (${withoutMigration.length}, informational):`)
  for (const name of withoutMigration) {
    const status = registry.tables[name]?.status
    console.log(`  ${name}${status && status !== 'active' ? ` (${status})` : ''}`)
  }

  console.log(`\nUnresolved dynamic names (${unresolved.length}, informational):`)
  for (const call of unresolved) console.log(`  ${call}`)

  if (problems.length) {
    console.error(`\nFAIL: ${problems.length} problem(s)`)
    for (const problem of problems) console.error(`  - ${problem}`)
  } else {
    console.log('\nPASS: every table, SQL function and storage bucket has an owning module.')
  }
}

// Only runs when invoked directly (not when imported by tests)
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const result = checkRepo(fileURLToPath(new URL('..', import.meta.url)))
  printReport(result)
  process.exitCode = result.problems.length ? 1 : 0
}
