import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const { scanMigrations, scanCode, findProblems, tablesWithoutMigration, checkRepo } = await import(
  new URL('../../../scripts/check-table-ownership.mjs', import.meta.url).href
)

const sql = (...texts) => scanMigrations(texts.map((text, i) => ({ path: `m/${i}.sql`, text })))
const ts = (...texts) => scanCode(texts.map((text, i) => ({ path: `src/${i}.ts`, text })))
const names = (map) => [...map.keys()].sort()

const registry = (changes = {}) => ({
  modules: { billing: { layer: 'feature' } },
  tables: { invoices: { owner: 'billing', status: 'active' } },
  functions: {},
  buckets: {},
  ...changes,
})
const invoices = 'create table invoices (id uuid);'

test('the real registry is complete and valid', () => {
  const result = checkRepo(fileURLToPath(new URL('../../..', import.meta.url)))
  assert.deepEqual(result.problems, [])
  // Guards against a scan that silently finds nothing.
  assert.ok(result.withoutMigration.includes('schools'))
  assert.ok(!result.withoutMigration.includes('invoices'))
})

// --- Migration parsing ---

test('create table handles schema prefix, quotes, case and IF NOT EXISTS', () => {
  const { tables } = sql(`
    CREATE TABLE public.a (id uuid);
    create table if not exists "public"."b" (id uuid);
    Create Unlogged Table C(id uuid);
    CREATE TEMP TABLE scratch (id uuid);
    CREATE TEMPORARY TABLE scratch2 (id uuid);
    CREATE TABLE auth.hidden (id uuid);
  `)
  assert.deepEqual(names(tables), ['a', 'b', 'c'])
})

test('SQL comments and strings are ignored', () => {
  const { tables } = sql(`
    -- CREATE TABLE a (id uuid); don't
    /* DROP TABLE real;
       CREATE TABLE b (id uuid); */
    CREATE TABLE real (note text DEFAULT '-- it''s text');
    COMMENT ON TABLE real IS 'create table c (id uuid);';
  `)
  assert.deepEqual(names(tables), ['real'])
})

test('drop and re-create follow file order and statement order', () => {
  assert.deepEqual(names(sql('create table a ();', 'drop table if exists public.a cascade;').tables), [])
  assert.deepEqual(names(sql('create table a (); drop table a; create table a ();').tables), ['a'])
  assert.deepEqual(names(sql('create table a (); create table b (); drop table a, b;').tables), [])

  const unsorted = scanMigrations([
    { path: 'm/2.sql', text: 'drop table a;' },
    { path: 'm/1.sql', text: 'create table a ();' },
  ])
  assert.deepEqual(names(unsorted.tables), [])
})

test('a renamed table is tracked under its new name', () => {
  assert.deepEqual(names(sql('create table a ();', 'alter table a rename to b;').tables), ['b'])
  assert.deepEqual(names(sql('create table a ();', 'alter table a rename column x to y;').tables), ['a'])
})

test('functions and buckets are read from migrations', () => {
  const { functions, buckets } = sql(`
    CREATE OR REPLACE FUNCTION public.keep(p uuid) RETURNS void AS $$ BEGIN END $$;
    CREATE FUNCTION gone(p numeric, q uuid) RETURNS void AS $$ BEGIN END $$;
    DROP FUNCTION IF EXISTS public.gone(numeric, uuid);
    INSERT INTO storage.buckets (id, name, public) VALUES ('one', 'One', false), ('two', 'Two', true);
  `)
  assert.deepEqual(names(functions), ['keep'])
  assert.deepEqual(names(buckets), ['one', 'two'])
})

test('CRLF files parse the same as LF files', () => {
  const migration = '-- create table no ();\ncreate table\n  a (id uuid);\n-- drop table a;\n'
  const code = "// db.from('no')\ndb\n  .from(\n    'a',\n  )\nadmin.storage\n  .from('files')\ndb.from(table)\n"
  const crlf = (text) => text.replaceAll('\n', '\r\n')
  assert.deepEqual(names(sql(crlf(migration)).tables), ['a'])
  assert.deepEqual(ts(crlf(code)), ts(code))
  assert.deepEqual(names(ts(crlf(code)).tables), ['a'])
})

// --- Code parsing ---

test('table and rpc names are found in every quote style and across line breaks', () => {
  const { tables, functions, unresolved } = ts(`
    db.from('a'); db.from("b"); db.from(\`c\`); createClient().from('d' as const)
    db
      .from(
        'e',
      )
    db.rpc('do_it', { x: 1 })
  `)
  assert.deepEqual(names(tables), ['a', 'b', 'c', 'd', 'e'])
  assert.deepEqual(names(functions), ['do_it'])
  assert.deepEqual(unresolved, [])
})

test('storage.from is a bucket, and simple constants resolve across files', () => {
  const { tables, buckets, unresolved } = ts(
    `admin.storage.from('direct'); admin.storage
       .from(LOCAL); admin.storage.from(SHARED)
     const LOCAL = 'local'`,
    "export const SHARED = 'shared'",
  )
  assert.deepEqual(names(tables), [])
  assert.deepEqual(names(buckets), ['direct', 'local', 'shared'])
  assert.deepEqual(unresolved, [])
})

test('dynamic names are unresolved and non-client .from calls are skipped', () => {
  const { tables, unresolved } = ts(
    "Array.from('abc'); Buffer.from('x'); Uint8Array.from(y)\n// db.from('old')\ndb.from(table)\ndb.from(`t_${x}`)\nadmin.storage.from(UNKNOWN)",
  )
  assert.deepEqual(names(tables), [])
  assert.equal(unresolved.length, 3)
  assert.equal(unresolved[0], 'src/0.ts:3 .from(table)')
})

// --- Registry checks ---

test('a complete registry has no problems', () => {
  assert.deepEqual(findProblems(registry(), sql(invoices), ts("db.from('invoices')")), [])
})

test('missing tables, functions and buckets name the file and the fix', () => {
  const problems = findProblems(
    registry(),
    sql(`${invoices} create table extra ();`),
    ts("db.from('used'); db.rpc('run_it'); db.storage.from('photos')"),
  )
  assert.equal(problems.length, 4)
  for (const [name, file, section] of [
    ['Table "used"', 'src/0.ts', 'tables'],
    ['Table "extra"', 'm/0.sql', 'tables'],
    ['SQL function "run_it"', 'src/0.ts', 'functions'],
    ['Storage bucket "photos"', 'src/0.ts', 'buckets'],
  ]) {
    assert.ok(
      problems.includes(
        `${name} (${file}) has no owner. Add it under "${section}" in architecture/table-ownership.json with its owning module.`,
      ),
      name,
    )
  }
})

test('unknown owner, bad status and bad layer fail', () => {
  const problems = findProblems(
    registry({
      modules: { billing: { layer: 'basement' } },
      tables: { invoices: { owner: 'nobody', status: 'old' } },
    }),
    sql(invoices),
    ts(''),
  )
  assert.equal(problems.length, 3)
  assert.match(problems[0], /invalid layer "basement"/)
  assert.match(problems[1], /unknown owner "nobody"/)
  assert.match(problems[2], /invalid status "old"/)
})

test('stale entries fail, including tables that were dropped', () => {
  const stale = /"invoices" is in .* Remove the stale entry/
  assert.match(findProblems(registry(), sql(''), ts(''))[0], stale)
  assert.match(findProblems(registry(), sql(invoices, 'drop table invoices;'), ts(''))[0], stale)
})

test('tables without a creating migration are listed, not failed', () => {
  const db = sql('alter table invoices add column x text;')
  assert.deepEqual(findProblems(registry(), db, ts('')), [])
  assert.deepEqual(tablesWithoutMigration(registry(), db, ts('')), ['invoices'])
})
