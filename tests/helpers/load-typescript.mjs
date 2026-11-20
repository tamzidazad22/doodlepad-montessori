import { readFileSync } from 'node:fs'
import Module from 'node:module'
import { isDeepStrictEqual } from 'node:util'
import ts from 'typescript'
import { fileURLToPath } from 'node:url'
export function loadTypescript(path, dependencies = {}) {
  const mod = new Module(path)
  mod.filename = path
  mod.require = (name) => {
    if (Object.hasOwn(dependencies, name)) return dependencies[name]
    if (name === '@/lib/student-work-revisions' || name === './student-work-revisions') {
      return loadTypescript(fileURLToPath(new URL('../../src/lib/student-work-revisions.ts', import.meta.url)), dependencies)
    }
    if (name === '@/lib/modules' || name === './modules') {
      return loadTypescript(fileURLToPath(new URL('../../src/lib/modules.ts', import.meta.url)), dependencies)
    }
    if (name === '@/lib/auth/safe-redirect' || name === './safe-redirect') {
      return loadTypescript(fileURLToPath(new URL('../../src/lib/auth/safe-redirect.ts', import.meta.url)), dependencies)
    }
    throw new Error(`Unexpected import ${name}`)
  }
  mod._compile(
    ts.transpileModule(readFileSync(path, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText,
    path,
  )
  return mod.exports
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
