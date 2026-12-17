import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const announcements = loadTypescript(file('src/lib/announcements.ts'))
const badges = loadTypescript(file('src/lib/badges.ts'))
const roles = loadTypescript(file('src/lib/auth/roles.ts'))
const nav = loadTypescript(file('src/lib/navigation.ts'))

const own = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'

test('teacher navigation has Messages, and Messages and Account are inside their access', () => {
  const teacherLinks = nav.primaryNavigation('teacher_guide').flatMap((g) => g.links)
  assert.deepEqual(
    teacherLinks.map((l) => l.label),
    [
      "Today's Hub",
      'Cohort Content',
      'Sessions Calendar',
      'Weekly Theme',
      'Whiteboard',
      'Assignments',
      'Timesheets',
      'My Classes',
      'Classroom Moments',
      'Student Progress',
      'Messages',
    ],
  )
  assert.equal(nav.navigationSection('teacher_guide', '/teacher-messages'), 'messages')
  assert.equal(nav.navigationSection('teacher_guide', '/teacher-account'), 'account')
  for (const p of [
    '/teacher-messages',
    '/teacher-account',
    '/sessions',
    '/assignments',
    '/programs/content',
    '/attendance',
    '/staff',
  ])
    assert.equal(roles.canAccessPath('teacher_guide', p), true, p)
  for (const p of ['/billing', '/settings', '/parents', '/families', '/quizzes'])
    assert.equal(roles.canAccessPath('teacher_guide', p), false, p)
})

test('teachers clear Messages by opening it, parents clear Messages and Billing', () => {
  assert.equal(badges.areaForPath('teacher_guide', '/teacher-messages'), 'messages')
  assert.equal(badges.areaForPath('teacher_guide', '/parents/billing'), null)
  assert.equal(badges.areaForPath('parent', '/parents/messages'), 'messages')
  assert.equal(badges.areaForPath('parent', '/parents/billing'), 'billing')
  assert.equal(badges.areaForPath('operator', '/billing'), null)
})

test('a teacher sees announcements for everyone and for their own classes only', () => {
  assert.equal(
    announcements.teacherFilter([own, other]),
    `and(class_id.is.null,audience.in.(all,staff)),class_id.in.(${own},${other})`,
  )
  assert.equal(announcements.teacherFilter([]), 'and(class_id.is.null,audience.in.(all,staff))')
})

// The announcements route, with a teacher who teaches one class.
const response = (body, options = {}) => ({ body, status: options.status || 200 })
function loadRoute(access, rows = []) {
  const calls = { inserted: [], filters: [] }
  const query = (name) => {
    const q = {
      select: () => q,
      insert: (v) => ((calls.inserted.push(v)), q),
      update: () => q,
      delete: () => q,
      eq: () => q,
      in: (k, v) => (calls.filters.push([k, v]), q),
      or: () => q,
      order: () => q,
      limit: () => q,
      single: async () => ({ data: { id: 'new', ...calls.inserted[0] }, error: null }),
      maybeSingle: async () => ({ data: name === 'school_classes' ? { name: 'Explorers', student_ids: [] } : { id: 'a' }, error: null }),
      then: (resolve) => resolve({ data: name === 'school_classes' ? [{ id: own, name: 'Explorers', student_ids: [] }] : rows, error: null }),
    }
    return q
  }
  const route = loadTypescript(file('src/app/api/announcements/route.ts'), {
    'next/server': { after: () => {}, NextResponse: { json: response } },
    '@/lib/supabase/admin': { createAdminClient: () => ({ from: query }) },
    '@/lib/auth/operator': { requireAnnouncer: async () => access },
    '@/lib/announcements': announcements,
    '@/lib/email': { emailConfigured: () => false, sendEmail: async () => ({ sent: true }) },
    '@/lib/email-templates': { announcementEmail: () => ({}) },
    '@/lib/school-profile': { getSchoolProfile: async () => ({}) },
    '@/lib/site-origin': { siteOrigin: (o) => o },
  })
  return { route, calls }
}
const teacher = { user: { id: 'u' }, schoolId: 's', role: 'teacher_guide', classIds: [own] }
const post = (body) => ({ json: async () => body, nextUrl: { origin: 'https://app.test' } })

test('a teacher cannot post to the whole school or to a class they do not teach', async () => {
  const { route, calls } = loadRoute(teacher)
  for (const body of [
    { title: 'Hi', body: 'All', audience: 'all' },
    { title: 'Hi', body: 'Other class', class_id: other },
  ]) {
    const result = await route.POST(post(body))
    assert.equal(result.status, 403, JSON.stringify(body))
  }
  assert.equal(calls.inserted.length, 0)
})

test('a teacher can post to their own class, and it goes to parents', async () => {
  const { route, calls } = loadRoute(teacher)
  const result = await route.POST(post({ title: 'Trip', body: 'Pack lunch', class_id: own, audience: 'all' }))
  assert.equal(result.status, 200)
  assert.equal(calls.inserted[0].class_id, own)
  assert.equal(calls.inserted[0].audience, 'parents')
  assert.equal(calls.inserted[0].school_id, 's')
})

test('a teacher can change or delete only announcements for their own classes', async () => {
  const { route, calls } = loadRoute(teacher)
  const url = 'https://app.test/api/announcements?id=a'
  await route.PATCH({ url, json: async () => ({ is_pinned: true }) })
  await route.DELETE({ url })
  assert.deepEqual(calls.filters, [['class_id', [own]], ['class_id', [own]]])
})

test('an operator is not limited to particular classes', async () => {
  const { route, calls } = loadRoute({ user: { id: 'o' }, schoolId: 's', role: 'operator', classIds: null })
  const url = 'https://app.test/api/announcements?id=a'
  await route.DELETE({ url })
  assert.deepEqual(calls.filters, [])
})

test('learner profiles are open to teachers only and sit under My classes', () => {
  assert.equal(roles.canAccessPath('teacher_guide', '/teacher-learners/abc'), true)
  for (const role of ['parent', 'student'])
    assert.equal(roles.canAccessPath(role, '/teacher-learners/abc'), false, role)
  assert.equal(nav.navigationSection('teacher_guide', '/teacher-learners/abc'), 'classes')
})
