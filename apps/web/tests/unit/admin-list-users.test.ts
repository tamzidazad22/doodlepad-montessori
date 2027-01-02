import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from '../helpers/load-typescript.mjs'

// Cloud SQL auth mode: no Supabase project configured, users come from auth.users.
delete process.env.NEXT_PUBLIC_SUPABASE_URL
delete process.env.SUPABASE_SERVICE_ROLE_KEY

const TOTAL = 2345
const calls: Array<[number, number]> = []
const users = Array.from({ length: TOTAL }, (_, index) => ({ id: `u${index}`, email: `user${index}@school.test` }))

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const admin: any = loadTypescript(fileURLToPath(new URL('../../src/lib/supabase/admin.ts', import.meta.url)), {
  '@supabase/supabase-js': { __esModule: true, createClient: () => { throw new Error('Supabase must not be used') } },
  '../db-query-builder.ts': { __esModule: true, PostgresClient: class {} },
  './storage.ts': { __esModule: true, createStorageAdapter: () => ({}) },
  '@/lib/auth/constants': { __esModule: true, ADMIN_EMAILS: [] },
  '../auth/session.ts': {
    __esModule: true,
    listAuthUsers: async (page = 1, perPage = 50) => {
      calls.push([page, perPage])
      return users.slice((page - 1) * perPage, page * perPage)
    },
  },
})

test('listUsers() without paging options returns every auth user, not just the first page', async () => {
  calls.length = 0
  const { data, error } = await admin.createAdminClient().auth.admin.listUsers()
  assert.equal(error, null)
  assert.equal(data.users.length, TOTAL)
  assert.equal(data.users.at(-1).email, `user${TOTAL - 1}@school.test`)
  assert.deepEqual(calls, [[1, 1000], [2, 1000], [3, 1000]])
})

test('listUsers() with paging options returns just that page', async () => {
  calls.length = 0
  const { data } = await admin.createAdminClient().auth.admin.listUsers({ page: 2, perPage: 100 })
  assert.equal(data.users.length, 100)
  assert.equal(data.users[0].id, 'u100')
  assert.deepEqual(calls, [[2, 100]])
})
