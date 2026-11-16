import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadTypescript } from './helpers/load-typescript.mjs'

const fromSource = (path, dependencies) => loadTypescript(
  new URL(`../src/${path}`, import.meta.url).pathname,
  dependencies,
)
const admissionAccess = fromSource('lib/admission-access.ts')
const dailyFeed = fromSource('lib/daily-feed.ts')
const guardianFamily = new Map([['guardian-a', ['family-a']], ['guardian-b', ['family-b']]])
const scopedFeed = fromSource('lib/parent-feed-server.ts', {
  'server-only': {},
  '@/lib/admission-access': admissionAccess,
  '@/lib/families-server': {
    getParentFamilyIds: async (_, guardian) => guardianFamily.get(guardian) || [],
  },
})

const date = '2026-11-16'
function entry(id, class_id, student_ids, school_id = 'school', day = date) {
  return { id, school_id, class_id, student_ids, entry_type: 'activity', metadata: {}, timestamp: `${day}T15:00:00.000Z` }
}
const tables = {
  students: [
    { id: 'child-a', school_id: 'school', family_id: 'family-a', status: 'active', admission_status: 'admitted' },
    { id: 'sibling-a', school_id: 'school', family_id: 'family-a', status: 'active', admission_status: 'admitted' },
    { id: 'pending-a', school_id: 'school', family_id: 'family-a', status: 'active', admission_status: 'pending_payment' },
    { id: 'child-b', school_id: 'school', family_id: 'family-b', status: 'active', admission_status: 'admitted' },
  ],
  school_classes: [
    { id: 'shared', school_id: 'school', archived: false, student_ids: ['child-a', 'child-b'] },
    { id: 'sibling-room', school_id: 'school', archived: false, student_ids: ['sibling-a'] },
    { id: 'pending-room', school_id: 'school', archived: false, student_ids: ['pending-a'] },
    { id: 'unrelated-room', school_id: 'school', archived: false, student_ids: ['unrelated'] },
    { id: 'spoofed-room', school_id: 'other-school', archived: false, student_ids: ['child-a'] },
    { id: 'archived', school_id: 'school', archived: true, student_ids: ['child-a'] },
  ],
  daily_feed_entries: [
    entry('private-a', 'shared', ['child-a']),
    entry('private-b', 'shared', ['child-b']),
    entry('both-tagged', 'shared', ['child-a', 'child-b']),
    entry('shared-room-post', 'shared', []),
    entry('private-sibling', 'sibling-room', ['sibling-a']),
    entry('sibling-room-post', 'sibling-room', []),
    entry('pending-private', 'pending-room', ['pending-a']),
    entry('pending-room-post', 'pending-room', []),
    entry('unrelated-room-post', 'unrelated-room', []),
    entry('wrong-school-tagged', 'spoofed-room', ['child-a'], 'other-school'),
    entry('mislabelled-room-post', 'spoofed-room', []),
    entry('archived-room-post', 'archived', []),
    entry('yesterday', 'shared', ['child-a'], 'school', '2026-11-15'),
  ],
}

function database(failingTable) {
  return {
    from(table) {
      const predicates = []
      let maxRows = Infinity
      const query = {
        select: () => query,
        eq(key, value) { predicates.push((row) => row[key] === value); return query },
        in(key, values) { predicates.push((row) => values.includes(row[key])); return query },
        overlaps(key, values) { predicates.push((row) => values.some((value) => row[key].includes(value))); return query },
        filter(key, op, value) {
          assert.equal(op, 'eq')
          assert.equal(value, '{}')
          predicates.push((row) => row[key].length === 0)
          return query
        },
        gte(key, value) { predicates.push((row) => row[key] >= value); return query },
        lt(key, value) { predicates.push((row) => row[key] < value); return query },
        order: () => query,
        limit(n) { maxRows = n; return query },
        then(resolve) {
          return Promise.resolve(resolve({
            data: tables[table].filter((row) => predicates.every((predicate) => predicate(row))).slice(0, maxRows),
            error: table === failingTable ? { message: 'Query failed' } : null,
          }))
        },
      }
      return query
    },
  }
}

const ids = (entries) => entries.map(({ id }) => id).sort()
const expectedA = ['both-tagged', 'private-a', 'private-sibling', 'shared-room-post', 'sibling-room-post']
const expectedB = ['both-tagged', 'private-b', 'shared-room-post']

test('family feed isolates two families in the same classroom and scopes group posts to sibling rooms', async () => {
  const db = database()
  const a = await scopedFeed.getParentFeedChildren(db, 'guardian-a')
  const b = await scopedFeed.getParentFeedChildren(db, 'guardian-b')
  const entriesA = await scopedFeed.loadParentFeedEntries(db, a, { date })
  const entriesB = await scopedFeed.loadParentFeedEntries(db, b, { date })
  assert.deepEqual(ids(entriesA), expectedA)
  assert.deepEqual(ids(entriesB), expectedB)
  assert.deepEqual(entriesA.find(({ id }) => id === 'both-tagged').student_ids, ['child-a'])
  assert.deepEqual(entriesB.find(({ id }) => id === 'both-tagged').student_ids, ['child-b'])
  assert.deepEqual(ids(dailyFeed.filterDailyFeedForChild(entriesA, 'sibling-a')), ['private-sibling', 'sibling-room-post'])
  assert.deepEqual(ids(await scopedFeed.loadParentFeedEntries(db, a, { date: '2026-11-15' })), ['yesterday'])
  assert.deepEqual(await scopedFeed.loadParentFeedEntries(db, [], { date }), [])
})

test('failed room lookup excludes all group entries and failed ownership lookup returns no children', async () => {
  const db = database('school_classes')
  const children = await scopedFeed.getParentFeedChildren(db, 'guardian-a')
  assert.deepEqual(ids(await scopedFeed.loadParentFeedEntries(db, children, { date })), [
    'both-tagged', 'private-a', 'private-sibling',
  ])
  assert.deepEqual(await scopedFeed.getParentFeedChildren(database('students'), 'guardian-a'), [])
  assert.deepEqual(await scopedFeed.loadParentFeedEntries(database('daily_feed_entries'), children, { date }), [])
  assert.deepEqual(await scopedFeed.loadParentFeedEntries(db, children, { date: '2026-02-31' }), [])
})

function dailyFeedRoute(db, { id = 'guardian-a', role = 'parent', confirmed = true, classes = [] } = {}) {
  return fromSource('app/api/daily-feed/route.ts', {
    'next/server': { NextResponse: { json: (body, init) => ({ body, status: init?.status || 200 }) } },
    '@/lib/supabase/server': {
      createClient: async () => ({ auth: { getUser: async () => ({ data: { user: {
        id, email_confirmed_at: confirmed ? date : null,
      } } }) } }),
    },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/auth/roles': { getUserRole: () => role },
    '@/lib/portal-server': { getTeacherWorkspace: async () => ({ schoolId: 'school', classes }) },
    '@/lib/parent-feed-server': scopedFeed,
    '@/lib/daily-feed': dailyFeed,
  })
}
const request = (query) => new Request(`https://example.test/api/daily-feed?date=${date}&${query}`)

test('parent API guards explicit child, class, All Children, and unconfirmed access', async () => {
  const route = dailyFeedRoute(database())
  assert.equal((await route.GET(request('childId=child-b'))).status, 403)
  assert.equal((await route.GET(request('childId=pending-a'))).status, 403)
  assert.deepEqual(ids((await route.GET(request('childId=all'))).body.entries), expectedA)
  assert.deepEqual(ids((await route.GET(request('classId=unrelated-room'))).body.entries), [])
  const sibling = await route.GET(request('childId=sibling-a'))
  assert.deepEqual(ids(sibling.body.entries), ['private-sibling', 'sibling-room-post'])
  assert.equal(sibling.body.summary.entryCount, 2)
  const unconfirmed = dailyFeedRoute(database(), { confirmed: false })
  assert.deepEqual((await unconfirmed.GET(request('childId=all'))).body.entries, [])
})

test('unassigned teacher GET does not query the feed', async () => {
  const route = dailyFeedRoute({ from() { assert.fail('Unassigned teacher must not query the feed') } }, {
    role: 'teacher_guide',
  })
  assert.deepEqual((await route.GET(request(''))).body.entries, [])
})
