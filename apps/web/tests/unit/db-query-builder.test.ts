import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from '../helpers/load-typescript.mjs'

// Every statement the builder sends is captured here instead of reaching Postgres.
type Captured = { text: string; values: unknown[] }
const executed: Captured[] = []
let nextRows: Record<string, unknown>[] = []
// json/jsonb columns per table, answered to the builder's catalog lookup.
const jsonColumns: Record<string, string[]> = {
  '"public"."forms"': ['fields'],
  '"public"."messages"': ['attachments'],
}
const catalogLookups: string[] = []

const fakeDb = {
  __esModule: true,
  withDatabaseContext: async (_context: unknown, run: (client: unknown) => Promise<unknown>) => run({
    query: async (text: string, values: unknown[]) => {
      if (text.includes('pg_catalog.pg_attribute')) {
        catalogLookups.push(String(values[0]))
        return { rows: (jsonColumns[String(values[0])] ?? []).map((name) => ({ name })) }
      }
      executed.push({ text, values })
      return { rows: nextRows }
    },
  }),
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const qb: any = loadTypescript(fileURLToPath(new URL('../../src/lib/db-query-builder.ts', import.meta.url)), { './db.ts': fakeDb })

function client() {
  return qb.createPostgresAdminClient()
}

async function lastSql(builder: PromiseLike<unknown>, rows: Record<string, unknown>[] = []) {
  executed.length = 0
  nextRows = rows
  const result = await builder
  assert.equal(executed.length, 1, 'expected exactly one statement')
  return { ...executed[0], result: result as { data: unknown; error: unknown } }
}

// Postgres rejects RETURNING "base".* unless the target table declares the alias.
function assertAliasDeclared(text: string) {
  if (text.includes('"base"')) assert.match(text, /^(INSERT INTO|UPDATE|DELETE FROM) "public"\."[a-z_]+" AS "base"/)
}

test('insert().select() declares the base alias that RETURNING references', async () => {
  const { text, values, result } = await lastSql(
    client().from('schools').insert({ name: 'Sage', slug: 'sage' }).select(),
    [{ id: 's1', name: 'Sage' }],
  )
  assert.equal(text, 'INSERT INTO "public"."schools" AS "base" ("name", "slug") VALUES ($1, $2) RETURNING "base".*')
  assert.deepEqual(values, ['Sage', 'sage'])
  assert.deepEqual(result.data, [{ id: 's1', name: 'Sage' }])
  assert.equal(result.error, null)
})

test('insert().select(columns).single() qualifies columns with the declared alias', async () => {
  const { text, result } = await lastSql(
    client().from('schools').insert({ name: 'Sage' }).select('id, display:name').single(),
    [{ id: 's1', display: 'Sage' }],
  )
  assert.equal(text, 'INSERT INTO "public"."schools" AS "base" ("name") VALUES ($1) RETURNING "base"."id", "base"."name" AS "display"')
  assert.deepEqual(result.data, { id: 's1', display: 'Sage' })
})

test('multi-row insert fills missing columns with NULL and keeps the alias', async () => {
  const { text, values } = await lastSql(client().from('families').insert([{ a: 1 }, { b: 2 }]).select('id'))
  assert.equal(text, 'INSERT INTO "public"."families" AS "base" ("a", "b") VALUES ($1, $2), ($3, $4) RETURNING "base"."id"')
  assert.deepEqual(values, [1, null, null, 2])
})

test('insert returning a relation correlates the subquery with the base alias', async () => {
  const { text } = await lastSql(client().from('staff_members').insert({ school_id: 's1' }).select('id, schools(name)'))
  assert.ok(text.startsWith('INSERT INTO "public"."staff_members" AS "base" ("school_id") VALUES ($1) RETURNING "base"."id", '))
  assert.ok(text.includes('WHERE "related"."id" = "base"."school_id"'))
  assertAliasDeclared(text)
})

test('insert without select() sends no RETURNING clause', async () => {
  const { text, result } = await lastSql(client().from('schools').insert({ name: 'Sage' }))
  assert.equal(text, 'INSERT INTO "public"."schools" AS "base" ("name") VALUES ($1)')
  assert.equal(result.data, null)
  assert.equal(result.error, null)
})

test('upsert with onConflict updates from EXCLUDED and returns through the alias', async () => {
  const { text } = await lastSql(
    client().from('school_operators').upsert({ school_id: 's1', user_id: 'u1', role: 'owner' }, { onConflict: 'school_id,user_id' }).select().single(),
    [{ school_id: 's1' }],
  )
  assert.equal(
    text,
    'INSERT INTO "public"."school_operators" AS "base" ("school_id", "user_id", "role") VALUES ($1, $2, $3)'
      + ' ON CONFLICT ("school_id", "user_id") DO UPDATE SET "role" = EXCLUDED."role" RETURNING "base".*',
  )
})

test('upsert with ignoreDuplicates does nothing on conflict and keeps the alias', async () => {
  const { text } = await lastSql(
    client().from('families').upsert({ id: 'f1', name: 'X' }, { onConflict: 'id', ignoreDuplicates: true }).select('id'),
  )
  assert.equal(text, 'INSERT INTO "public"."families" AS "base" ("id", "name") VALUES ($1, $2) ON CONFLICT ("id") DO NOTHING RETURNING "base"."id"')
})

test('upsert where every column is a conflict column falls back to DO NOTHING', async () => {
  const { text } = await lastSql(client().from('families').upsert({ id: 'f1' }, { onConflict: 'id' }))
  assert.equal(text, 'INSERT INTO "public"."families" AS "base" ("id") VALUES ($1) ON CONFLICT ("id") DO NOTHING')
})

test('update().eq().select() uses the declared alias in WHERE and RETURNING', async () => {
  const { text, values } = await lastSql(client().from('schools').update({ name: 'New' }).eq('id', 's1').select('id').single(), [{ id: 's1' }])
  assert.equal(text, 'UPDATE "public"."schools" AS "base" SET "name" = $1 WHERE "base"."id" = $2 RETURNING "base"."id"')
  assert.deepEqual(values, ['New', 's1'])
})

test('delete().eq().select() uses the declared alias in WHERE and RETURNING', async () => {
  const { text } = await lastSql(client().from('schools').delete().eq('id', 's1').select())
  assert.equal(text, 'DELETE FROM "public"."schools" AS "base" WHERE "base"."id" = $1 RETURNING "base".*')
})

test('update and delete without select() send no RETURNING clause', async () => {
  assert.equal((await lastSql(client().from('schools').update({ name: 'x' }).eq('id', 1))).text, 'UPDATE "public"."schools" AS "base" SET "name" = $1 WHERE "base"."id" = $2')
  assert.equal((await lastSql(client().from('schools').delete().eq('id', 1))).text, 'DELETE FROM "public"."schools" AS "base" WHERE "base"."id" = $1')
})

test('select and count declare the base alias', async () => {
  executed.length = 0
  nextRows = [{ count: 3 }]
  await client().from('schools').select('id', { count: 'exact' }).eq('id', 's1')
  assert.equal(executed[0].text, 'SELECT count(*)::int AS count FROM "public"."schools" AS "base" WHERE "base"."id" = $1')
  assert.equal(executed[1].text, 'SELECT "base"."id" FROM "public"."schools" AS "base" WHERE "base"."id" = $1')
})

test('schema() targets the named schema and still declares the alias', async () => {
  const { text } = await lastSql(client().schema('auth').from('users').insert({ id: 'u1' }).select('id'))
  assert.equal(text, 'INSERT INTO "auth"."users" AS "base" ("id") VALUES ($1) RETURNING "base"."id"')
})

test('array values bound to jsonb columns are JSON-encoded; other arrays pass through', async () => {
  const fields = [{ id: 'q1', label: 'Allergies' }]
  const { values } = await lastSql(
    client().from('forms').insert({ title: 'Intake', fields, tags: ['a', 'b'] }).select('id').single(),
    [{ id: 'f1' }],
  )
  assert.deepEqual(values, ['Intake', JSON.stringify(fields), ['a', 'b']])
})

test('empty arrays bound to jsonb stay arrays on update and upsert', async () => {
  const updated = await lastSql(client().from('messages').update({ attachments: [], body: null }).eq('id', 'm1'))
  assert.deepEqual(updated.values, ['[]', null, 'm1'])
  const upserted = await lastSql(client().from('forms').upsert([{ id: 'f1', fields: [] }, { id: 'f2' }], { onConflict: 'id' }))
  assert.deepEqual(upserted.values, ['f1', '[]', 'f2', null])
})

test('column types are looked up once per table, and only when the payload has arrays', async () => {
  catalogLookups.length = 0
  await lastSql(client().from('forms').insert({ title: 'No arrays' }))
  await lastSql(client().from('forms').delete().eq('id', 'f1'))
  assert.deepEqual(catalogLookups, [])
  await lastSql(client().from('families').insert({ names: ['x'] }))
  await lastSql(client().from('families').insert({ names: ['y'] }))
  assert.deepEqual(catalogLookups, ['"public"."families"'])
})
