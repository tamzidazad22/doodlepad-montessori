import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import Module, { builtinModules } from 'node:module'
import { isDeepStrictEqual } from 'node:util'
import ts from 'typescript'
import { fileURLToPath } from 'node:url'
const srcRoot = fileURLToPath(new URL('../../src/', import.meta.url))
const nodeRequire = createRequire(import.meta.url)

// An inert stand-in: every property is a no-op function, so side-effect-free imports load.
function inertModule(label) {
  const noop = () => undefined
  return new Proxy(
    { __esModule: true, default: noop },
    { get: (target, key) => (key in target ? target[key] : typeof key === 'symbol' ? undefined : noop) },
  )
}

// Stand-in for modules that would reach the network or a real database: loading works,
// calling anything throws unless the test supplied its own fake through the dependency map.
function throwingModule(name) {
  const fail = () => {
    throw new Error(`${name} is not stubbed in this test`)
  }
  return new Proxy(
    { __esModule: true },
    { get: (target, key) => (key in target ? target[key] : typeof key === 'symbol' ? undefined : fail) },
  )
}

const defaultStubs = {
  // Never send mail or read RESEND_API_KEY from a test run.
  '@/lib/email': () => ({
    __esModule: true,
    emailConfigured: () => false,
    sendEmail: async () => ({ sent: false, reason: 'not_configured', message: 'stub' }),
  }),
  '@/lib/supabase/admin': () => ({
    __esModule: true,
    ADMIN_EMAILS: ['tamzidazad1@gmail.com', 'tazad22@gmail.com', 'abrar.hasan@doodlepad.ai', 'abrar@doodlepad.ai'],
  }),
}

function resolveSourceFile(base) {
  if (existsSync(base)) return base
  for (const candidate of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (existsSync(candidate)) return candidate
  }
  return null
}

function resolveImport(name, importer, dependencies, cache) {
  if (Object.hasOwn(dependencies, name)) return dependencies[name]
  if (Object.hasOwn(defaultStubs, name)) return defaultStubs[name]()
  if (name.startsWith('@/') || name.startsWith('./') || name.startsWith('../')) {
    const base = name.startsWith('@/') ? join(srcRoot, name.slice(2)) : resolve(dirname(importer), name)
    const file = resolveSourceFile(base)
    if (!file) throw new Error(`Unexpected import ${name}: no source file found for it from ${importer}`)
    if (/[\/]lib[\/]supabase[\/]/.test(file)) return throwingModule(name)
    return loadModule(file, dependencies, cache)
  }
  if (name.startsWith('node:') || builtinModules.includes(name)) return nodeRequire(name)
  if (name === 'server-only' || name === 'react' || name.startsWith('react/') || name === 'react-dom' || name.startsWith('next/') || name === 'next' || name === 'lucide-react') return inertModule(name)
  if (name.startsWith('@supabase/')) return throwingModule(name)
  try {
    return nodeRequire(name)
  } catch {
    throw new Error(`Unexpected import ${name}: not in the dependency map and not an installed package`)
  }
}

function loadModule(path, dependencies, cache) {
  if (cache.has(path)) return cache.get(path).exports
  const mod = new Module(path)
  mod.filename = path
  cache.set(path, mod)
  mod.require = (name) => resolveImport(name, path, dependencies, cache)
  mod._compile(
    ts.transpileModule(readFileSync(path, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText,
    path,
  )
  return mod.exports
}

// Tests build paths with `new URL(...).pathname`, which on Windows is `/E:/dir/file.ts`.
function normalizePath(path) {
  return /^\/[A-Za-z]:[\/]/.test(path) ? decodeURIComponent(path.slice(1)) : path
}

export function loadTypescript(path, dependencies = {}) {
  return loadModule(normalizePath(path), dependencies, new Map())
}
export function fakeDatabase(tables) {
  return {
    from(table) {
      let filters = [],
        patch = null,
        single = false,
        optional = false
      const q = {
        select() {
          return q
        },
        eq(k, v) {
          filters.push((r) => r[k] === v)
          return q
        },
        filter(k, operator, value) {
          if (operator !== 'eq') throw new Error('Unsupported fake database filter')
          const expected = JSON.parse(value)
          filters.push((row) => isDeepStrictEqual(row[k], expected))
          return q
        },
        neq(k,v) { filters.push(r=>r[k]!==v); return q },
        is(k,v) { filters.push(r=>(r[k]??null)===v); return q },
        ilike(k,v) { const literal=v.replace(/\\([\\%_])/g,'$1').toLowerCase(); filters.push(r=>r[k]?.toLowerCase()===literal); return q },
        in(k, values) {
          filters.push((r) => values.includes(r[k]))
          return q
        },
        contains(k, values) {
          filters.push((r) => values.every((v) => r[k]?.includes(v)))
          return q
        },
        gte(k, v) {
          filters.push((r) => r[k] >= v)
          return q
        },
        lte(k, v) {
          filters.push((r) => r[k] <= v)
          return q
        },
        insert(rows) {
          const arr = Array.isArray(rows) ? rows : [rows]
          if (!tables[table]) tables[table] = []
          for (const row of arr) {
            tables[table].push(row)
          }
          return q
        },
        order() {
          return q
        },
        limit() {
          return q
        },
        update(v) {
          patch = v
          return q
        },
        maybeSingle() {
          single = true
          optional = true
          return q
        },
        single() {
          single = true
          return q
        },
        then(resolve) {
          const rows = (tables[table] || []).filter((r) => filters.every((f) => f(r)))
          if (patch) rows.forEach((r) => Object.assign(r, patch))
          return Promise.resolve(
            resolve({
              data: single ? rows[0] || null : rows,
              error:
                single && (rows.length > 1 || (!optional && rows.length !== 1))
                  ? { message: 'Record not found' }
                  : null,
            }),
          )
        },
      }
      return q
    },
  }
}
