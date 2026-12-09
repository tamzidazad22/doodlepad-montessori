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

test('admin feature changes cannot overwrite a completion committed after their initial read', async () => {
  for (const previous of [null, { ...modules.ARCHETYPE_PRESETS.childcare, school_model: 'childcare' }]) {
    const marker = '2026-11-18T00:00:00.000Z'
    const school = { id: 'own', operator_id: 'owner', name: 'School', module_visibility: previous }
    let applied = false
    const db = { from() {
      let update
      let matches = true
      const query = {
        select: () => query, eq: () => query,
        update: (value) => { update = value; return query },
        is: (key, value) => { matches = matches && (school[key] ?? null) === value; return query },
        filter: (key, _op, value) => { matches = matches && JSON.stringify(school[key]) === JSON.stringify(JSON.parse(value)); return query },
        async maybeSingle() {
          if (update) {
            if (!matches) return { data: null, error: null }
            Object.assign(school, update)
            applied = true
            return { data: structuredClone(school), error: null }
          }
          const snapshot = structuredClone(school)
          school.module_visibility = { ...(previous || {}), onboarding_completed_at: marker }
          return { data: snapshot, error: null }
        },
      }
      return query
    } }
    const route = load('src/app/api/admin/schools/route.ts', {
      'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
      '@/lib/supabase/admin': { createAdminClient: () => db },
      '@/lib/admin-access': { requirePlatformAdmin: async () => ({ user: { id: 'admin' } }) },
      '@/lib/modules': modules,
      '@/lib/email': {}, '@/lib/email-templates': {}, '@/lib/site-origin': {}, '@/lib/admin-school-health': {},
    })
    const result = await route.PATCH({ json: async () => ({ schoolId: 'own', module_visibility: { ...modules.ARCHETYPE_PRESETS.childcare, billing: false } }) })
    assert.equal(result.status, 409)
    assert.equal(applied, false)
    assert.equal(school.module_visibility.onboarding_completed_at, marker)
  }
})
