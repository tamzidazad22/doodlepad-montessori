// Privilege escalation guard: roles that grant access must come from server-controlled
// app_metadata (or a confirmed env-listed admin email), never from user-editable user_metadata.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

process.env.ADMIN_EMAILS = 'platform-admin@example.test'
process.env.SUPER_ADMIN_EMAILS = 'super-admin@example.test'

const src = (file) => fileURLToPath(new URL(`../src/${file}`, import.meta.url))
const roles = loadTypescript(src('lib/auth/roles.ts'))
const { getUserRole, isRetiredStudentAccount, isOperatorRole } = roles

const adminAccess = loadTypescript(src('lib/admin-access.ts'), {
  'server-only': {},
  'next/headers': { cookies: async () => ({ get: () => undefined }) },
  '@supabase/supabase-js': { createClient: () => ({}) },
  '@/lib/supabase/server': { createClient: async () => ({}) },
})

const invitations = loadTypescript(src('lib/invitations.ts'), { 'server-only': {} })

const backfill = await import(new URL('../../../scripts/backfill-app-metadata-roles.mjs', import.meta.url))

const CONFIRMED = '2026-01-01T00:00:00Z'

test('privileged roles in user_metadata alone never grant privilege', () => {
  for (const role of ['admin', 'super_admin', 'operator', 'school_admin']) {
    const user = { email: 'someone@example.com', email_confirmed_at: CONFIRMED, app_metadata: {}, user_metadata: { role } }
    const resolved = getUserRole(user)
    assert.equal(resolved, 'parent', `user_metadata.role=${role} must not escalate (got ${resolved})`)
    assert.equal(isOperatorRole(resolved), false)
    assert.equal(adminAccess.isPlatformAdmin(user), false)
    assert.equal(adminAccess.isSuperAdmin(user), false)
  }
})

test('privileged user_metadata does not override a non-privileged app_metadata role', () => {
  assert.equal(getUserRole({ app_metadata: { role: 'parent' }, user_metadata: { role: 'admin' } }), 'parent')
  assert.equal(
    getUserRole({ app_metadata: { role: 'teacher_guide' }, user_metadata: { role: 'operator' } }),
    'teacher_guide',
  )
})

test('app_metadata roles resolve, including the admin-panel school_admin alias', () => {
  assert.equal(getUserRole({ app_metadata: { role: 'admin' } }), 'admin')
  assert.equal(getUserRole({ app_metadata: { role: 'super_admin' } }), 'super_admin')
  assert.equal(getUserRole({ app_metadata: { role: 'operator' } }), 'operator')
  assert.equal(getUserRole({ app_metadata: { role: 'school_admin' } }), 'operator')
  assert.equal(getUserRole({ app_metadata: { role: 'teacher' } }), 'teacher_guide')
  assert.equal(adminAccess.isPlatformAdmin({ app_metadata: { role: 'admin' } }), true)
})

test('env-listed admin emails count only once the email is confirmed', () => {
  const unconfirmedAdmin = { email: 'platform-admin@example.test', app_metadata: {} }
  const unconfirmedSuper = { email: 'SUPER-admin@example.test', email_confirmed_at: null, app_metadata: {} }
  assert.equal(getUserRole(unconfirmedAdmin), 'parent')
  assert.equal(getUserRole(unconfirmedSuper), 'parent')
  assert.equal(adminAccess.isPlatformAdmin(unconfirmedAdmin), false)
  assert.equal(adminAccess.isSuperAdmin(unconfirmedSuper), false)

  const confirmedAdmin = { ...unconfirmedAdmin, email_confirmed_at: CONFIRMED }
  const confirmedSuper = { ...unconfirmedSuper, email_confirmed_at: CONFIRMED }
  assert.equal(getUserRole(confirmedAdmin), 'admin')
  assert.equal(getUserRole(confirmedSuper), 'super_admin')
  assert.equal(adminAccess.isPlatformAdmin(confirmedAdmin), true)
  assert.equal(adminAccess.isSuperAdmin(confirmedSuper), true)
})

test('legacy non-privileged user_metadata roles still resolve', () => {
  assert.equal(getUserRole({ user_metadata: { role: 'parent' } }), 'parent')
  assert.equal(getUserRole({ user_metadata: { role: 'teacher_guide' } }), 'teacher_guide')
  assert.equal(getUserRole({ user_metadata: { role: 'teacher' } }), 'teacher_guide')
})

test('retired student and kiosk identities stay refused and least-privileged', () => {
  for (const user of [
    { app_metadata: { role: 'student' } },
    { user_metadata: { role: 'student' } },
    { email: 'maya@students.doodlepad.invalid', app_metadata: {}, user_metadata: { role: 'admin' } },
  ]) {
    assert.equal(isRetiredStudentAccount(user), true)
    assert.equal(getUserRole(user), 'parent')
  }
  // A server-set role is not overridden by a self-set student marker.
  assert.equal(isRetiredStudentAccount({ app_metadata: { role: 'operator' }, user_metadata: { role: 'student' } }), false)
})

test('missing or unrecognized roles default to least-privileged parent, never operator', () => {
  assert.equal(getUserRole(null), 'parent')
  assert.equal(getUserRole({}), 'parent')
  assert.equal(getUserRole({ app_metadata: {}, user_metadata: {} }), 'parent')
  assert.equal(getUserRole({ app_metadata: { role: 'owner' } }), 'parent')
  assert.equal(getUserRole({ user_metadata: { role: 'anything' } }), 'parent')
  assert.equal(roles.DEFAULT_USER_ROLE, 'parent')
})

test('admin picker emails are listed by email only; access still needs a confirmed session', () => {
  assert.equal(adminAccess.isPlatformAdminEmail('Platform-Admin@example.test'), true)
  assert.equal(adminAccess.isSuperAdminEmail('super-admin@example.test'), true)
  assert.equal(adminAccess.isPlatformAdminEmail('someone@example.com'), false)
})

test('accepting an invitation never copies a self-set privileged user_metadata role into app_metadata', () => {
  const attacker = { id: 'u1', email: 'a@example.com', app_metadata: {}, user_metadata: { role: 'admin', roles: ['super_admin', 'parent'] } }
  const claims = invitations.resolveMergedAuthClaims(attacker, 'parent', 'school-1')
  assert.equal(claims.app_metadata.role, 'parent')
  assert.equal(claims.role, 'parent')
  assert.ok(!claims.roles.includes('admin'))
  assert.ok(!claims.roles.includes('super_admin'))

  // A server-set operator role still outranks a new parent invite.
  const operator = { id: 'u2', app_metadata: { role: 'operator', school_id: 's-own' }, user_metadata: {} }
  const merged = invitations.resolveMergedAuthClaims(operator, 'parent', 'school-2')
  assert.equal(merged.app_metadata.role, 'operator')
  assert.equal(merged.school_id, 's-own')

  // A legacy teacher recorded only in user_metadata keeps that role when invited as a parent.
  const teacher = { id: 'u3', app_metadata: {}, user_metadata: { role: 'teacher_guide' } }
  assert.equal(invitations.resolveMergedAuthClaims(teacher, 'parent', 'school-3').role, 'teacher_guide')
})

// ---------------------------------------------------------------------------
// Backfill planner (scripts/backfill-app-metadata-roles.mjs)
// ---------------------------------------------------------------------------

test('backfill derives roles from verified DB membership and never assigns admin', () => {
  const users = [
    { id: 'owner', email: 'owner@x.test', app_metadata: {}, user_metadata: { role: 'operator' } },
    { id: 'coop', email: 'coop@x.test', app_metadata: {}, user_metadata: {} },
    { id: 'guide', email: 'guide@x.test', email_confirmed_at: CONFIRMED, app_metadata: {}, user_metadata: {} },
    { id: 'parent', email: 'p@x.test', app_metadata: {}, user_metadata: { role: 'admin' } },
    { id: 'both', email: 'both@x.test', app_metadata: {}, user_metadata: {} },
    { id: 'set', email: 'set@x.test', app_metadata: { role: 'teacher_guide' }, user_metadata: { role: 'operator' } },
    { id: 'faker', email: 'faker@x.test', app_metadata: {}, user_metadata: { role: 'super_admin' } },
    { id: 'legacy', email: 'legacy@x.test', app_metadata: {}, user_metadata: { role: 'teacher' } },
    { id: 'nobody', email: 'n@x.test', app_metadata: {}, user_metadata: {} },
    { id: 'kiosk', email: 'k1@students.doodlepad.invalid', app_metadata: {}, user_metadata: {} },
    { id: 'unconfirmed', email: 'pending@x.test', app_metadata: {}, user_metadata: {} },
  ]
  const { changes, review, summary } = backfill.planRoleBackfill({
    users,
    schools: [{ id: 's1', operator_id: 'owner' }],
    operators: [
      { school_id: 's1', user_id: 'coop', status: 'active' },
      // Email-only match on an unconfirmed account must not grant operator.
      { school_id: 's1', user_id: null, email: 'pending@x.test', status: 'active' },
      { school_id: 's1', user_id: 'nobody', status: 'inactive' },
    ],
    staff: [{ school_id: 's1', user_id: null, email: 'GUIDE@x.test', role: 'teacher_guide', status: 'active' }],
    families: [
      { school_id: 's1', user_id: 'parent', status: 'active' },
      { school_id: 's1', user_id: 'both', status: 'active' },
    ],
    studentAccounts: [],
  })
  const byId = Object.fromEntries(changes.map((c) => [c.userId, c]))
  assert.equal(byId.owner.role, 'operator')
  assert.equal(byId.owner.source, 'membership')
  assert.equal(byId.coop.role, 'operator')
  assert.equal(byId.guide.role, 'teacher_guide')
  assert.equal(byId.parent.role, 'parent', 'a self-set admin claim is ignored in favour of membership')
  assert.equal(byId.both.role, 'parent')
  assert.equal(byId.legacy.role, 'teacher_guide')
  assert.equal(byId.legacy.source, 'legacy_user_metadata')
  assert.equal(byId.kiosk.role, 'student')
  assert.equal(byId.set, undefined, 'existing app_metadata.role is never changed')
  assert.equal(byId.faker, undefined, 'unverified privileged claim is not written')
  assert.equal(byId.nobody, undefined)
  assert.equal(byId.unconfirmed, undefined)
  assert.deepEqual(review.map((r) => r.userId), ['faker'])
  assert.ok(changes.every((c) => c.role !== 'admin' && c.role !== 'super_admin'))
  assert.equal(summary.already_set, 1)
  assert.equal(summary.operator, 2)
  assert.equal(summary.unverified_privileged_claim, 1)
  assert.equal(summary.no_role_found, 2)
  assert.equal(summary.to_update, changes.length)
})

test('backfill ranks operator above teacher and parent memberships', () => {
  const { changes } = backfill.planRoleBackfill({
    users: [{ id: 'multi', email: 'm@x.test', app_metadata: {}, user_metadata: {} }],
    schools: [],
    operators: [{ school_id: 's2', user_id: 'multi', status: 'active' }],
    staff: [{ school_id: 's1', user_id: 'multi', role: 'teacher_guide', status: 'active' }],
    families: [{ school_id: 's1', user_id: 'multi', status: 'active' }],
  })
  assert.equal(changes[0].role, 'operator')
})

test('backfill is dry-run by default and validates its options', () => {
  assert.deepEqual(backfill.parseArgs([]), { apply: false, target: 'auto', verbose: false })
  assert.equal(backfill.parseArgs(['--apply']).apply, true)
  assert.equal(backfill.parseArgs(['--target=cloudsql']).target, 'cloudsql')
  assert.throws(() => backfill.parseArgs(['--target=prod']))
  assert.throws(() => backfill.parseArgs(['--force']))
  assert.equal(backfill.resolveTarget('auto', {}), 'cloudsql')
  assert.equal(
    backfill.resolveTarget('auto', { NEXT_PUBLIC_SUPABASE_URL: 'https://x', SUPABASE_SERVICE_ROLE_KEY: 'k' }),
    'supabase',
  )
})
