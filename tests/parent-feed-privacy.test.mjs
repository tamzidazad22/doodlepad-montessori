import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadTypescript } from './helpers/load-typescript.mjs'

const fromSource = (path, dependencies) => loadTypescript(
  fileURLToPath(new URL(`../src/${path}`, import.meta.url)),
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

function writeDatabase({ failWrite = false } = {}) {
  const writes = []
  const rows = [
    entry('editable', 'shared', ['child-a']),
    entry('unassigned', 'sibling-room', ['sibling-a']),
    entry('foreign', 'spoofed-room', [], 'other-school'),
  ]
  const ownedRooms = tables.school_classes
  return {
    writes,
    rows,
    from(table) {
      const predicates = []
      let mutation
      let fields
      const query = {
        select: () => query,
        eq(key, value) { predicates.push((row) => row[key] === value); return query },
        insert(value) { mutation = 'insert'; fields = value; return query },
        update(value) { mutation = 'update'; fields = value; return query },
        delete() { mutation = 'delete'; return query },
        async maybeSingle() {
          const source = table === 'daily_feed_entries'
            ? rows
            : table === 'school_classes' ? ownedRooms : [{ id: 'school', operator_id: 'operator' }]
          const index = source.findIndex((row) => predicates.every((predicate) => predicate(row)))
          if (!mutation) return { data: source[index] || null, error: null }
          if (failWrite) return { data: null, error: { message: 'Simulated write failure' } }
          if (mutation === 'insert') {
            const created = { id: 'new-entry', ...fields }
            writes.push(['insert', created])
            rows.push(created)
            return { data: created, error: null }
          }
          if (index === -1) return { data: null, error: null }
          if (mutation === 'delete') {
            const [removed] = rows.splice(index, 1)
            writes.push(['delete', removed])
            return { data: removed, error: null }
          }
          Object.assign(rows[index], fields)
          writes.push(['update', rows[index]])
          return { data: rows[index], error: null }
        },
      }
      return query
    },
  }
}

function writeRequest(method, payload, query = '') {
  return new Request(`https://example.test/api/daily-feed${query}`, {
    method,
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  })
}
const post = { class_id: 'shared', entry_type: 'activity', title: 'Outdoor work', metadata: { category: 'outdoor_nature' } }
const assignedTeacher = { id: 'guide', role: 'teacher_guide', classes: [{ id: 'shared' }] }

test('room log creation uses the signed-in actor and rejects unassigned rooms and nonmembers', async () => {
  const db = writeDatabase()
  const teacher = dailyFeedRoute(db, assignedTeacher)
  assert.equal((await teacher.POST(writeRequest('POST', { ...post, class_id: 'sibling-room' }))).status, 404)
  assert.equal((await teacher.POST(writeRequest('POST', { ...post, student_ids: ['sibling-a'] }))).status, 400)
  assert.equal((await teacher.POST(writeRequest('POST', { ...post, student_ids: [''] }))).status, 400)
  assert.equal((await teacher.POST(writeRequest('POST', { ...post, student_ids: 'child-a' }))).status, 400)
  assert.equal(db.writes.length, 0)

  const response = await teacher.POST(writeRequest('POST', {
    ...post, student_ids: ['child-a'], school_id: 'other-school', author_id: 'spoofed-user',
  }))
  assert.equal(response.status, 200)
  assert.equal(response.body.entry.school_id, 'school')
  assert.equal(response.body.entry.author_id, 'guide')
  assert.deepEqual(response.body.entry.student_ids, ['child-a'])

  const operator = dailyFeedRoute(db, { id: 'operator', role: 'operator' })
  assert.equal((await operator.POST(writeRequest('POST', { ...post, class_id: 'spoofed-room' }))).status, 404)
  assert.equal((await operator.POST(writeRequest('POST', { ...post, class_id: 'archived' }))).status, 404)
  const group = await operator.POST(writeRequest('POST', { ...post, class_id: 'sibling-room', student_ids: [] }))
  assert.equal(group.status, 200)
  assert.deepEqual(group.body.entry.student_ids, [])
})

test('room log updates and removals require a scoped row and return a real write result', async () => {
  const db = writeDatabase()
  const teacher = dailyFeedRoute(db, assignedTeacher)
  for (const id of ['foreign', 'unassigned', 'missing']) {
    assert.equal((await teacher.PATCH(writeRequest('PATCH', { id, title: 'Wrong scope' }))).status, 404)
    assert.equal((await teacher.DELETE(writeRequest('DELETE', { id }))).status, 404)
  }
  const operator = dailyFeedRoute(db, { id: 'operator', role: 'operator' })
  assert.equal((await operator.DELETE(writeRequest('DELETE', { id: 'foreign' }))).status, 404)
  assert.equal((await teacher.PATCH(writeRequest('PATCH', { id: 'editable', student_ids: ['sibling-a'] }))).status, 400)
  assert.equal(db.writes.length, 0)

  const updated = await teacher.PATCH(writeRequest('PATCH', {
    id: 'editable', title: 'Updated title', school_id: 'other-school', class_id: 'sibling-room', student_ids: [],
  }))
  assert.equal(updated.status, 200)
  assert.equal(updated.body.entry.title, 'Updated title')
  assert.equal(updated.body.entry.class_id, 'shared')
  assert.equal(updated.body.entry.school_id, 'school')
  assert.deepEqual(updated.body.entry.student_ids, [])
  assert.deepEqual((await teacher.DELETE(writeRequest('DELETE', null, '?id=editable'))).body, {
    ok: true, deletedId: 'editable',
  })
  assert.equal((await teacher.DELETE(writeRequest('DELETE', { id: 'editable' }))).status, 404)

  const unavailable = dailyFeedRoute(writeDatabase({ failWrite: true }), assignedTeacher)
  assert.equal((await unavailable.POST(writeRequest('POST', post))).status, 500)
  assert.equal((await unavailable.PATCH(writeRequest('PATCH', { id: 'editable', title: 'Attempt' }))).status, 500)
  assert.equal((await unavailable.DELETE(writeRequest('DELETE', { id: 'editable' }))).status, 500)
})
