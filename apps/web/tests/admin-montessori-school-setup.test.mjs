import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const load = (rel, deps = {}) => loadTypescript(path.join(root, rel), deps)
const readSource = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')

const envs = load('src/lib/montessori-environments.ts')
const modules = load('src/lib/modules.ts')
const moduleConfig = load('src/lib/module-config.ts', { '@/lib/modules': modules, '@/lib/montessori-environments': envs })

// ---------------------------------------------------------------------------
// Environments normalizer
// ---------------------------------------------------------------------------

test('normalizeEnvironments tolerates legacy and messy values and returns canonical order', () => {
  assert.deepEqual(envs.normalizeEnvironments(['Primary', 'nido', 'bogus', 'NIDO', 7, null]), ['nido', 'primary'])
  assert.deepEqual(envs.normalizeEnvironments(['Infant', "Children's House", 'toddlers']), ['nido', 'toddler', 'primary'])
  assert.deepEqual(envs.normalizeEnvironments(undefined), [])
  assert.deepEqual(envs.normalizeEnvironments(null), [])
  assert.deepEqual(envs.normalizeEnvironments('primary'), [])
  assert.deepEqual(envs.normalizeEnvironments({ primary: true }), [])
})

test('parseEnvironmentsInput requires at least one known environment', () => {
  assert.equal(envs.parseEnvironmentsInput(undefined).ok, false)
  assert.equal(envs.parseEnvironmentsInput([]).ok, false)
  assert.equal(envs.parseEnvironmentsInput('primary').ok, false)
  const unknown = envs.parseEnvironmentsInput(['primary', 'elementary'])
  assert.equal(unknown.ok, false)
  assert.match(unknown.error, /elementary/)
  assert.equal(envs.parseEnvironmentsInput(['Primary']).ok, false, 'admin input must use exact keys')
  assert.deepEqual(envs.parseEnvironmentsInput(['primary', 'nido', 'primary']), { ok: true, environments: ['nido', 'primary'] })
})

test('schoolEnvironments reads module_visibility and treats missing values as unset', () => {
  assert.deepEqual(envs.schoolEnvironments({ environments: ['toddler'] }), ['toddler'])
  assert.deepEqual(envs.schoolEnvironments({ attendance: true }), [])
  assert.deepEqual(envs.schoolEnvironments(null), [])
  assert.deepEqual(envs.schoolEnvironments([]), [])
})

// ---------------------------------------------------------------------------
// Montessori preset and module_visibility round-trips
// ---------------------------------------------------------------------------

test('buildMontessoriPreset turns on Montessori operations and gates infant/toddler care on Nido or Toddler', () => {
  const primaryOnly = modules.buildMontessoriPreset(['primary'])
  assert.equal(primaryOnly.school_model, 'microschool')
  assert.deepEqual(primaryOnly.environments, ['primary'])
  assert.equal(primaryOnly['curriculum.montessori'], true)
  assert.equal(primaryOnly['daily_care.infant_toddler_routines'], false)
  assert.equal(primaryOnly.daily_care, false)
  for (const key of ['attendance', 'scheduling', 'billing', 'communication', 'forms', 'feed', 'health_safety']) {
    assert.equal(primaryOnly[key], true, key)
  }

  for (const withCare of [['nido'], ['toddler'], ['nido', 'toddler', 'primary']]) {
    const preset = modules.buildMontessoriPreset(withCare)
    assert.equal(preset['daily_care.infant_toddler_routines'], true, withCare.join())
    assert.equal(preset.daily_care, true, withCare.join())
  }

  // The preset is a fixed point of the normalizer, so the first save never changes it.
  assert.deepEqual(modules.normalizeModuleVisibility(primaryOnly), primaryOnly)
  assert.equal(modules.detectArchetype(primaryOnly), 'microschool')
})

test('normalizeModuleVisibility keeps environments and leaves older records without them', () => {
  const legacy = { ...modules.ARCHETYPE_PRESETS.microschool }
  assert.equal('environments' in modules.normalizeModuleVisibility(legacy), false)
  assert.deepEqual(modules.normalizeModuleVisibility({ ...legacy, environments: ['Primary', 'x'] }).environments, ['primary'])
  assert.equal('environments' in modules.normalizeModuleVisibility({ ...legacy, environments: ['x'] }), false)
})

test('preserveSchoolModel keeps stored environments unless the edit carries its own', () => {
  const stored = modules.buildMontessoriPreset(['nido', 'primary'])
  const operatorEdit = { ...modules.ARCHETYPE_PRESETS.microschool, billing: false } // knows nothing about environments
  assert.deepEqual(modules.preserveSchoolModel(operatorEdit, stored).environments, ['nido', 'primary'])
  assert.deepEqual(modules.preserveSchoolModel({ ...stored, environments: ['toddler'] }, stored).environments, ['toddler'])
  assert.equal('environments' in modules.preserveSchoolModel(operatorEdit, modules.ARCHETYPE_PRESETS.microschool), false)
})

test('setEnvironments keeps infant/toddler care logs in step with Nido and Toddler', () => {
  const start = modules.buildMontessoriPreset(['primary'])
  const added = moduleConfig.setEnvironments(start, ['nido', 'primary'])
  assert.deepEqual(added.visibility.environments, ['nido', 'primary'])
  assert.equal(added.visibility['daily_care.infant_toddler_routines'], true)
  assert.equal(added.notes.length, 1)

  const removed = moduleConfig.setEnvironments(added.visibility, ['primary'])
  assert.equal(removed.visibility['daily_care.infant_toddler_routines'], false)
  assert.equal(removed.notes.length, 1)

  const unchanged = moduleConfig.setEnvironments(added.visibility, ['nido', 'toddler', 'primary'])
  assert.equal(unchanged.notes.length, 0)
  assert.equal(moduleConfig.sameCapabilities(start, added.visibility), false, 'environment edits make the page dirty')
})

// ---------------------------------------------------------------------------
// POST /api/admin/schools
// ---------------------------------------------------------------------------

function createRoute({
  users = [],
  ownedSchools = [],
  createUserError = null,
  syncError = null,
  insertError = null,
} = {}) {
  const log = []
  const calls = { createUser: [], updateUserById: [], sync: [], inserted: null, pilot: [] }
  const db = {
    auth: {
      admin: {
        listUsers: async () => ({ data: { users }, error: null }),
        createUser: async (attrs) => {
          log.push('createUser')
          calls.createUser.push(attrs)
          if (createUserError) return { data: { user: null }, error: createUserError }
          return { data: { user: { id: 'new-user', email: attrs.email, app_metadata: attrs.app_metadata, user_metadata: attrs.user_metadata } }, error: null }
        },
        updateUserById: async (id, attrs) => {
          log.push('updateUserById')
          calls.updateUserById.push({ id, attrs })
          return { data: { user: { id, app_metadata: attrs.app_metadata, user_metadata: attrs.user_metadata } }, error: null }
        },
        syncUserToDatabase: async (input) => {
          log.push('sync')
          calls.sync.push(input)
          return syncError ? { data: { user: null }, error: syncError } : { data: { user: { id: input.id } }, error: null }
        },
      },
    },
    from(table) {
      const query = {
        select: () => query,
        eq: () => query,
        neq: () => query,
        limit: async () => ({ data: table === 'schools' ? ownedSchools : [], error: null }),
        maybeSingle: async () => {
          throw new Error('POST must not use maybeSingle(): it errors for operators with several schools')
        },
        insert(row) {
          log.push('insert')
          calls.inserted = row
          return {
            select: () => ({
              single: async () => (insertError ? { data: null, error: insertError } : { data: { id: 'school-1', created_at: 'now', ...row }, error: null }),
            }),
          }
        },
        update(value) {
          calls.pilot.push(value)
          return { eq: async () => ({ error: null }) }
        },
      }
      return query
    },
  }
  const route = load('src/app/api/admin/schools/route.ts', {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/admin-access': { requirePlatformAdmin: async () => ({ user: { id: 'admin' }, isSuperAdmin: true, role: 'super_admin' }) },
    '@/lib/modules': modules,
    '@/lib/montessori-environments': envs,
    '@/lib/email-templates': {},
    '@/lib/site-origin': {},
    '@/lib/admin-school-health': {},
  })
  const post = (body) => route.POST({ json: async () => body, nextUrl: { origin: 'https://montessori.doodlepad.ai' } })
  return { route, post, calls, log }
}

const validBody = {
  schoolName: 'Maple Grove Montessori',
  operatorEmail: 'Head@MapleGrove.org',
  contactName: 'Jordan Lee',
  password: 'Doodlepad-Test123!',
  environments: ['toddler', 'primary'],
}

test('POST rejects a school with no environments before touching any account', async () => {
  const { post, calls } = createRoute()
  for (const environments of [undefined, [], 'primary']) {
    const result = await post({ ...validBody, environments })
    assert.equal(result.status, 400)
    assert.equal(result.body.field, 'environments')
  }
  assert.equal(calls.createUser.length, 0)
  assert.equal(calls.inserted, null)
})

test('POST rejects unknown environments', async () => {
  const { post, calls } = createRoute()
  const result = await post({ ...validBody, environments: ['primary', 'elementary'] })
  assert.equal(result.status, 400)
  assert.equal(result.body.field, 'environments')
  assert.match(result.body.error, /elementary/)
  assert.equal(calls.createUser.length, 0)
})

test('POST rejects an invalid time zone and an invalid email with the field named', async () => {
  const { post } = createRoute()
  const tz = await post({ ...validBody, time_zone: 'Mars/Olympus' })
  assert.equal(tz.status, 400)
  assert.equal(tz.body.field, 'timeZone')
  const email = await post({ ...validBody, operatorEmail: 'not-an-email' })
  assert.equal(email.status, 400)
  assert.equal(email.body.field, 'operatorEmail')
})

test('POST creates the operator, syncs it to the database before the school insert, and stores the Montessori preset', async () => {
  const { post, calls, log } = createRoute()
  const result = await post({
    ...validBody,
    // Old clients still send these; they must be ignored.
    archetype: 'childcare',
    philosophy: 'waldorf',
    module_visibility: { attendance: false, billing: false },
  })
  assert.equal(result.status, 200, JSON.stringify(result.body))

  assert.equal(calls.createUser.length, 1)
  assert.equal(calls.createUser[0].email, 'head@maplegrove.org')
  assert.deepEqual(calls.createUser[0].app_metadata, { role: 'operator' })

  assert.deepEqual(log, ['createUser', 'sync', 'insert'], 'the database row exists before schools.operator_id references it')
  assert.equal(calls.sync[0].id, 'new-user')
  assert.equal(calls.sync[0].email, 'head@maplegrove.org')
  assert.equal(calls.sync[0].password, validBody.password)
  assert.equal(calls.sync[0].app_metadata.role, 'operator')

  const row = calls.inserted
  assert.equal(row.operator_id, 'new-user')
  assert.equal(row.philosophy, 'montessori')
  assert.equal(row.time_zone, 'America/New_York')
  assert.deepEqual(row.module_visibility, modules.buildMontessoriPreset(['toddler', 'primary']))
  assert.deepEqual(row.module_visibility.environments, ['toddler', 'primary'])
  assert.equal(row.module_visibility.attendance, true, 'submitted module_visibility is ignored')
  assert.equal(row.module_visibility.school_model, 'microschool', 'submitted archetype is ignored')

  assert.deepEqual(result.body.school.environments, ['toddler', 'primary'])
  assert.equal(result.body.operator.temporaryPassword, validBody.password)
})

test('POST keeps an explicitly chosen valid time zone', async () => {
  const { post, calls } = createRoute()
  const result = await post({ ...validBody, time_zone: 'America/Chicago' })
  assert.equal(result.status, 200)
  assert.equal(calls.inserted.time_zone, 'America/Chicago')
})

test('POST reuses an existing account with no school, making it an operator and keeping admin roles', async () => {
  for (const [role, expected] of [['parent', 'operator'], ['super_admin', 'super_admin']]) {
    const existing = { id: 'existing', email: 'head@maplegrove.org', app_metadata: { role }, user_metadata: { full_name: 'Old Name' } }
    const { post, calls, log } = createRoute({ users: [existing] })
    const result = await post(validBody)
    assert.equal(result.status, 200, JSON.stringify(result.body))
    assert.equal(calls.createUser.length, 0)
    assert.equal(calls.updateUserById[0].attrs.app_metadata.role, expected)
    assert.deepEqual(log, ['updateUserById', 'sync', 'insert'])
    assert.equal(calls.sync[0].id, 'existing')
    assert.equal(calls.inserted.operator_id, 'existing')
    assert.equal(result.body.operator.isExistingUser, true)
  }
})

test('POST returns a clear 409 for an operator who already runs one or several schools', async () => {
  const existing = { id: 'busy', email: 'head@maplegrove.org', app_metadata: { role: 'operator' } }
  for (const ownedSchools of [[{ id: 's1', name: 'Sage Montessori' }], [{ id: 's1', name: 'Sage Montessori' }, { id: 's2', name: 'Second' }]]) {
    const { post, calls } = createRoute({ users: [existing], ownedSchools })
    const result = await post(validBody)
    assert.equal(result.status, 409)
    assert.equal(result.body.field, 'operatorEmail')
    assert.equal(result.body.code, 'operator_has_school')
    assert.match(result.body.error, /Sage Montessori/)
    assert.equal(calls.updateUserById.length, 0)
    assert.equal(calls.inserted, null)
  }
})

test('POST maps a duplicate account from the auth provider to a 409 on the email field', async () => {
  const { post, calls } = createRoute({ createUserError: { message: 'A user with this email address has already been registered', code: 'email_exists' } })
  const result = await post(validBody)
  assert.equal(result.status, 409)
  assert.equal(result.body.field, 'operatorEmail')
  assert.equal(calls.inserted, null)
})

test('POST never inserts a school when the operator cannot be written to the database', async () => {
  const conflict = createRoute({ syncError: { code: 'email_conflict', message: 'clash' } })
  const conflictResult = await conflict.post(validBody)
  assert.equal(conflictResult.status, 409)
  assert.equal(conflictResult.body.field, 'operatorEmail')
  assert.equal(conflict.calls.inserted, null)

  const failed = createRoute({ syncError: { code: 'AUTH_ERROR', message: 'connection refused' } })
  const failedResult = await failed.post(validBody)
  assert.equal(failedResult.status, 500)
  assert.match(failedResult.body.error, /connection refused/)
  assert.equal(failed.calls.inserted, null)
})

test('POST explains a foreign key failure on the school insert instead of returning raw SQL', async () => {
  const { post } = createRoute({ insertError: { code: '23503', message: 'insert or update on table "schools" violates foreign key constraint' } })
  const result = await post(validBody)
  assert.equal(result.status, 500)
  assert.match(result.body.error, /operator account is missing/)
})

// ---------------------------------------------------------------------------
// PATCH /api/admin/schools environments
// ---------------------------------------------------------------------------

function patchRoute(stored) {
  const school = { id: 'own', operator_id: null, name: 'Sage Montessori', module_visibility: stored }
  const updates = []
  const db = {
    auth: { admin: { listUsers: async () => ({ data: { users: [] } }) } },
    from(table) {
      let update
      const query = {
        select: () => query, eq: () => query, neq: () => query,
        update: (value) => { update = value; return query },
        then(resolve, reject) {
          if (update) {
            Object.assign(school, structuredClone(update))
            updates.push(structuredClone(update))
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
    '@/lib/montessori-environments': envs,
    '@/lib/email-templates': {}, '@/lib/site-origin': {}, '@/lib/admin-school-health': {},
  })
  return { patch: (body) => route.PATCH({ json: async () => ({ schoolId: 'own', ...body }) }), updates }
}

test('PATCH validates environments and stores them on module_visibility', async () => {
  const stored = modules.buildMontessoriPreset(['primary'])
  const bad = patchRoute(stored)
  for (const environments of [[], ['grade_1']]) {
    const result = await bad.patch({ environments })
    assert.equal(result.status, 400)
    assert.equal(result.body.field, 'environments')
  }
  assert.equal(bad.updates.length, 0)

  const good = patchRoute(stored)
  const result = await good.patch({ environments: ['nido', 'primary'] })
  assert.equal(result.status, 200, JSON.stringify(result.body))
  assert.deepEqual(good.updates[0].module_visibility.environments, ['nido', 'primary'])
  assert.deepEqual(result.body.school.environments, ['nido', 'primary'])
})

test('PATCH module edits without environments keep the stored environments', async () => {
  const stored = modules.buildMontessoriPreset(['toddler'])
  const { patch, updates } = patchRoute(stored)
  const { environments: _dropped, ...withoutEnvironments } = stored
  const result = await patch({ module_visibility: { ...withoutEnvironments, billing: false } })
  assert.equal(result.status, 200)
  assert.equal(updates[0].module_visibility.billing, false)
  assert.deepEqual(updates[0].module_visibility.environments, ['toddler'])
})

// ---------------------------------------------------------------------------
// Create School modal (source checks, the repo's style for admin pages)
// ---------------------------------------------------------------------------

test('Create School modal is Montessori-only: environments, no archetype or philosophy, Eastern Time default', () => {
  const page = readSource('src/app/admin/schools/page.tsx')
  for (const legacy of ['Operational Archetype Preset', 'Learning Philosophy', 'PHILOSOPHIES', 'selectedArchetype', 'Microschool', 'school.doodlepad.ai', 'Willow Creek']) {
    assert.ok(!page.includes(legacy), `modal must not contain "${legacy}"`)
  }
  assert.ok(page.includes('Set up a new Montessori school and its operator account.'))
  assert.ok(page.includes('School Name <span'))
  assert.ok(page.includes('e.g. Maple Grove Montessori'))
  assert.ok(page.includes('Head of School'))
  assert.ok(page.includes('Environments offered'))
  assert.ok(page.includes('MONTESSORI_ENVIRONMENTS.map('))
  assert.ok(page.includes("const DEFAULT_TIME_ZONE = 'America/New_York'"))
  assert.ok(page.includes('useState(DEFAULT_TIME_ZONE)'))
  assert.ok(page.includes('Auto-generate'))
  assert.ok(page.includes("createErrorField === 'environments'"), 'server field errors show inline')
  assert.ok(page.includes('montessori.doodlepad.ai/login'))
})

test('School config screen edits environments and has no archetype preset picker', () => {
  const client = readSource('src/app/admin/schools/[id]/config/SchoolConfigClient.tsx')
  assert.ok(!client.includes('PRESET_OPTIONS'))
  assert.ok(!client.includes('ARCHETYPE_LABELS'))
  assert.ok(!client.includes('school-philosophy'))
  assert.ok(client.includes('Environments offered'))
  assert.ok(client.includes('setEnvironments(visibility, next)'))
})
