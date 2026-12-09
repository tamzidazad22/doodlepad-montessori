import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const migDir = path.join(root, '..', '..', 'supabase', 'migrations')
const read = (p) => readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n')
const NEW = '20261208_version_conflict_pt409_legacy.sql'
const sql = read(`../../supabase/migrations/${NEW}`)

// Function name -> argument types used in REVOKE/GRANT.
const FUNCTIONS = {
  save_learning_session: 'uuid,uuid,uuid,integer,jsonb',
  save_learning_record: 'uuid,uuid,uuid,uuid,integer,jsonb',
  publish_learning_update: 'uuid,uuid,uuid,integer,boolean',
  submit_learning_work: 'uuid,uuid,uuid,uuid,integer,text,jsonb',
}
// Raises of 40001 deliberately left alone: none (every one is a stale-version conflict).
const DELIBERATE_40001 = []

const norm = (s) => s.replace(/\s+/g, ' ').replace(/CREATE (OR REPLACE )?FUNCTION/, 'CREATE OR REPLACE FUNCTION').trim()

function definitions(text, name) {
  const re = new RegExp('CREATE (?:OR REPLACE )?FUNCTION public[.]' + name + '[(]', 'g')
  const out = []
  let m
  while ((m = re.exec(text))) out.push(text.slice(m.index, text.indexOf('$$;', text.indexOf('$$', m.index) + 2) + 3))
  return out
}

const older = readdirSync(migDir).filter((f) => f.endsWith('.sql') && f < NEW).sort()

function latestDefinition(name) {
  let latest = null
  for (const f of older) {
    const defs = definitions(read(`../../supabase/migrations/${f}`), name)
    if (defs.length) latest = { file: f, text: defs[defs.length - 1] }
  }
  return latest
}

test('new migration is transactional and redefines exactly the legacy functions', () => {
  assert.match(sql, /^BEGIN;$/m)
  assert.match(sql, /^COMMIT;$/m)
  const names = [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\(/g)].map((m) => m[1])
  assert.deepEqual(names.sort(), Object.keys(FUNCTIONS).sort())
  const code = sql.split('\n').filter((l) => !l.startsWith('--')).join('\n')
  assert.doesNotMatch(code, /CREATE TABLE|ALTER TABLE|DROP |TRUNCATE/i)
})

test('every legacy 40001 raise is covered by a redefined function or a superseded definition', () => {
  // Any older migration function that still raises 40001 in its latest definition must be redefined here.
  const all = new Set()
  for (const f of older) {
    for (const m of read(`../../supabase/migrations/${f}`).matchAll(/CREATE (?:OR REPLACE )?FUNCTION public\.(\w+)\(/g)) all.add(m[1])
  }
  for (const name of all) {
    const latest = latestDefinition(name)
    if (/ERRCODE\s*=\s*'40001'/.test(latest.text)) {
      assert.ok(FUNCTIONS[name] || DELIBERATE_40001.includes(name), `${name} still raises 40001 and is not redefined`)
    }
  }
})

for (const [name, sig] of Object.entries(FUNCTIONS)) {
  test(`${name}: body is identical to the latest definition except the ERRCODE`, () => {
    const latest = latestDefinition(name)
    assert.ok(latest, name)
    const [fresh] = definitions(sql, name)
    assert.ok(fresh, name)
    assert.match(latest.text, /ERRCODE\s*=\s*'40001'/, 'source should have had a 40001 raise')
    assert.equal(norm(fresh.replace(/PT409/g, '40001')), norm(latest.text))
    assert.doesNotMatch(fresh, /ERRCODE\s*=\s*'40001'/)
    const conv = (fresh.match(/ERRCODE\s*=\s*'PT409'/g) || []).length
    const orig = (latest.text.match(/ERRCODE\s*=\s*'40001'/g) || []).length
    assert.equal(conv, orig)
    // Attributes (SECURITY DEFINER / search_path) are unchanged because the header text is identical.
    assert.equal(/SECURITY DEFINER/.test(fresh), /SECURITY DEFINER/.test(latest.text))
    assert.match(fresh, /SET search_path=''/)
    assert.ok(sql.includes(`REVOKE ALL ON FUNCTION public.${name}(${sig}) FROM PUBLIC,anon,authenticated;`))
    assert.ok(sql.includes(`GRANT EXECUTE ON FUNCTION public.${name}(${sig}) TO service_role;`))
  })
}

test('no ERRCODE 40001 remains in the new migration', () => {
  assert.doesNotMatch(sql, /ERRCODE\s*=\s*'40001'/)
})

test('routes accept both PT409 and 40001 for version conflicts', () => {
  for (const p of ['src/app/api/learning-workspace/route.ts', 'src/app/api/student/work/route.ts']) {
    const s = read(p)
    assert.match(s, /\['PT409', '40001', '23P01', '23505'\]\.includes\(e\.code \|\| ''\) \? 409 : 400/, p)
  }
})
