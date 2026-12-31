import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { loadTypescript } from './helpers/load-typescript.mjs'
const load = (file, dependencies = {}) => loadTypescript(path.join(process.cwd(), file), dependencies)
const modules = load('src/lib/modules.ts')
const roles = load('src/lib/auth/roles.ts')
function access(state) {
  let reads = 0
  const api = load('src/lib/operator-onboarding.ts', {
    'server-only': {}, react: { cache: (fn) => fn },
    './onboarding-server': { loadSetup: async () => { reads++; return state } },
    './modules': modules, './auth/roles': roles,
    './admin-access': { isPlatformAdmin: (user) => user.email === 'admin@school.org' },
  })
  return { ...api, reads: () => reads }
}
const owner = { id: 'owner', email: 'owner@school.org', email_confirmed_at: '2026-01-01', app_metadata: { role: 'operator' } }
const incomplete = { school: { id: 'own', module_visibility: {} }, progress: { ready: false }, guidedProgress: { ready: false } }
test('incomplete operator is denied portal until Finish persists completion', async () => {
  assert.equal(await access(incomplete).canOpenSchoolPortal(owner, null), false)
  const done = { ...incomplete, school: { id: 'own', module_visibility: { onboarding_completed_at: '2026-11-17T00:00:00Z' } } }
  assert.equal(await access(done).canOpenSchoolPortal(owner, null), true)
  assert.equal(await access({ ...incomplete, progress: { ready: true } }).canOpenSchoolPortal(owner, null), true)
})
test('teacher, student and family access do not depend on operator onboarding', async () => {
  const api = access(incomplete)
  for (const role of ['teacher_guide', 'student', 'parent']) assert.equal(await api.canOpenSchoolPortal({ ...owner, app_metadata: { role } }, null), true)
  assert.equal(api.reads(), 0)
})
test('support bypass requires matching verified platform admin identity', async () => {
  const api = access(incomplete)
  const support = { adminId: owner.id, schoolId: 'target' }
  assert.equal(await api.canOpenSchoolPortal(owner, support), false)
  assert.equal(await api.canOpenSchoolPortal({ ...owner, email: 'admin@school.org' }, support), true)
  assert.equal(await api.canOpenSchoolPortal({ ...owner, email: 'admin@school.org', email_confirmed_at: null }, support), false)
  assert.equal(await api.canOpenSchoolPortal({ ...owner, email: 'admin@school.org' }, { ...support, adminId: 'other' }), false)
})
test('feature edits preserve only the stored completion marker', () => {
  const forged = modules.preserveSchoolModel({ ...modules.ARCHETYPE_PRESETS.microschool, onboarding_completed_at: '2026-11-17T00:00:00Z' }, {})
  assert.equal(forged.onboarding_completed_at, undefined)
  const saved = modules.preserveSchoolModel({ ...modules.ARCHETYPE_PRESETS.microschool, billing: false }, { onboarding_completed_at: '2026-11-17T00:00:00Z' })
  assert.equal(saved.onboarding_completed_at, '2026-11-17T00:00:00Z')
  assert.equal(saved.billing, false)
})

function finishRoute(role, state, changed = false) {
  const writes = []
  const query = {
    update: (value) => { writes.push(value); return query },
    eq: () => query,
    is: () => query,
    filter: (_key, _operator, value) => { writes.push({ expected: JSON.parse(value) }); return query },
    select: () => query,
    maybeSingle: async () => ({ data: changed ? null : { id: 'own' }, error: null }),
  }
  const route = load('src/app/api/onboarding/finish/route.ts', {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: role ? { ...owner, app_metadata: { role } } : null } }) } }) },
    '@/lib/supabase/admin': { createAdminClient: () => ({ from: () => query }) },
    '@/lib/auth/roles': roles,
    '@/lib/operator-onboarding': { loadOperatorOnboarding: async () => state },
    '@/lib/modules': modules,
    '@/lib/school-settings': { isValidTimeZone: (zone) => { try { new Intl.DateTimeFormat('en', { timeZone: zone }); return Boolean(zone) } catch { return false } } },
  })
  return { route, writes }
}
test('Finish rejects unauthenticated, other-role and incomplete setup before writing', async () => {
  for (const [role, status] of [[null, 401], ['parent', 403], ['teacher_guide', 403], ['operator', 400]]) {
    const api = finishRoute(role, incomplete)
    assert.equal((await api.route.POST()).status, status)
    assert.equal(api.writes.length, 0)
  }
})
test('Finish validates basic state and stores completion with concurrent-settings protection', async () => {
  const state = { ...incomplete, school: { id: 'own', time_zone: 'America/Toronto', module_visibility: { ...modules.ARCHETYPE_PRESETS.childcare, curriculum: false, school_model: 'childcare' } }, guidedProgress: { ready: true } }
  const api = finishRoute('operator', state)
  assert.equal((await api.route.POST()).status, 200)
  assert.ok(api.writes[0].module_visibility.onboarding_completed_at)
  assert.equal(api.writes[0].module_visibility.curriculum, false)
  assert.deepEqual(api.writes[1].expected, state.school.module_visibility)
  assert.equal((await finishRoute('operator', state, true).route.POST()).status, 409)
})

function settingsRaceRoute(file, before) {
  const marker = '2026-11-18T00:00:00.000Z'
  const school = { id: 'own', operator_id: owner.id, name: 'Original', module_visibility: before }
  let applied = false
  const db = {
    from() {
      let patch
      let matches = true
      const query = {
        select: () => query,
        eq: () => query,
        is: (key, value) => { matches = matches && (school[key] ?? null) === value; return query },
        filter: (key, operator, raw) => {
          assert.equal(operator, 'eq')
          matches = matches && JSON.stringify(school[key]) === JSON.stringify(JSON.parse(raw))
          return query
        },
        update: (value) => { patch = value; return query },
        async maybeSingle() {
          if (patch) {
            if (!matches) return { data: null, error: null }
            Object.assign(school, patch)
            applied = true
            return { data: structuredClone(school), error: null }
          }
          const snapshot = structuredClone(school)
          // Finish commits after this request reads its prior snapshot.
          school.module_visibility = { ...(before || {}), onboarding_completed_at: marker }
          return { data: snapshot, error: null }
        },
      }
      return query
    },
  }
  const route = load(file, {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: owner } }) } }) },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/auth/roles': roles,
    // The school lookup is its own read; mocking it keeps the simulated race on the route's snapshot read.
    '@/lib/auth/operator': { findActiveOperatorSchoolId: async () => ({ schoolId: school.id, error: null }) },
    '@/lib/modules': modules,
    '@/lib/school-settings': { parseSchoolSettings: (value) => ({ ok: true, value }), isValidTimeZone: () => true },
  })
  return { route, school, wasApplied: () => applied, marker }
}
test('settings saves cannot erase completion committed after their read, for JSON and null legacy flags', async () => {
  for (const previous of [null, { ...modules.ARCHETYPE_PRESETS.microschool, school_model: 'microschool' }]) {
    const race = settingsRaceRoute('src/app/api/settings/route.ts', previous)
    const result = await race.route.PUT({ json: async () => ({ name: 'Updated', module_visibility: modules.ARCHETYPE_PRESETS.microschool }) })
    assert.equal(result.status, 409)
    assert.equal(race.wasApplied(), false)
    assert.equal(race.school.name, 'Original')
    assert.equal(race.school.module_visibility.onboarding_completed_at, race.marker)
  }
})
test('school details cannot erase completion committed after their read', async () => {
  for (const previous of [null, { ...modules.ARCHETYPE_PRESETS.microschool, school_model: 'microschool', billing: false }]) {
    const race = settingsRaceRoute('src/app/api/onboarding/school/route.ts', previous)
    const result = await race.route.POST({ json: async () => ({ name: 'Updated', archetype: 'microschool', time_zone: 'America/Toronto' }) })
    assert.equal(result.status, 409)
    assert.equal(race.wasApplied(), false)
    assert.equal(race.school.name, 'Original')
    assert.equal(race.school.module_visibility.onboarding_completed_at, race.marker)
  }
})

// The platform-admin PATCH is deliberately last-write-wins (see the comment in the route: the old jsonb
// equality guard produced false 409s). It must still carry over the completion marker it read.
test('admin feature changes keep the stored completion marker and apply without a concurrency guard', async () => {
  const marker = '2026-11-18T00:00:00.000Z'
  for (const previous of [null, { ...modules.ARCHETYPE_PRESETS.childcare, school_model: 'childcare', onboarding_completed_at: marker }]) {
    const school = { id: 'own', operator_id: 'owner', name: 'School', module_visibility: previous }
    const updates = []
    const db = {
      auth: { admin: { listUsers: async () => ({ data: { users: [{ id: 'owner', email: 'owner@school.org' }] } }) } },
      from(table) {
        let update
        const query = {
          select: () => query, eq: () => query, neq: () => query,
          update: (value) => { update = value; return query },
          is: () => { throw new Error('the admin PATCH must not add a concurrency guard') },
          filter: () => { throw new Error('the admin PATCH must not add a concurrency guard') },
          then(resolve, reject) {
            if (update) {
              Object.assign(school, structuredClone(update))
              updates.push(structuredClone(update))
              return Promise.resolve({ data: null, error: null }).then(resolve, reject)
            }
            return Promise.resolve({ data: [], error: null }).then(resolve, reject)
          },
          async maybeSingle() {
            return { data: table === 'schools' ? structuredClone(school) : null, error: null }
          },
        }
        return query
      },
    }
    const route = load('src/app/api/admin/schools/route.ts', {
      'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
      '@/lib/supabase/admin': { createAdminClient: () => db },
      '@/lib/admin-access': { requirePlatformAdmin: async () => ({ user: { id: 'admin' } }) },
      '@/lib/modules': modules,
      '@/lib/email': {}, '@/lib/email-templates': {}, '@/lib/site-origin': {}, '@/lib/admin-school-health': {},
    })
    const result = await route.PATCH({ json: async () => ({ schoolId: 'own', module_visibility: { ...modules.ARCHETYPE_PRESETS.childcare, billing: false, onboarding_completed_at: '2030-01-01T00:00:00.000Z' } }) })
    assert.equal(result.status, 200, JSON.stringify(result.body))
    assert.equal(updates.length, 1)
    assert.equal(updates[0].module_visibility.billing, false)
    // A forged marker in the request is ignored; the stored one (if any) is kept.
    assert.equal(updates[0].module_visibility.onboarding_completed_at, previous ? marker : undefined)
    assert.equal(result.body.school.operator_email, 'owner@school.org')
  }
})
