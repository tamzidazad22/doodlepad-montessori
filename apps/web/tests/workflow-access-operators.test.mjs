import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'

// workflowAccess() feeds the gradebook, weekly-theme, newsletter and assignment-stats routes. It must treat
// a school_operators member (not the schools.operator_id owner) and an admin as an operator, and always
// report role 'operator' so the per-feature gates (`role === 'operator'`) accept them.
const root = process.cwd()
const SCHOOL = 'school-1'

function setup(user, extra = {}) {
  const db = fakeDatabase({
    schools: [{ id: SCHOOL, operator_id: 'owner-1', name: 'Sage', module_visibility: null }],
    school_operators: [
      { school_id: SCHOOL, user_id: 'member-1', status: 'active', created_at: '2026-01-01' },
      { school_id: SCHOOL, user_id: 'pending-1', status: 'invited', created_at: '2026-01-02' },
    ],
    school_classes: [{ id: 'c1', school_id: SCHOOL, name: 'Oaks' }],
    ...extra,
  })
  const schoolContext = loadTypescript(path.join(root, 'src/lib/school-context.ts'), {
    react: { cache: (fn) => fn },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/support-impersonation': { getSupportImpersonation: async () => null },
  })
  const mod = loadTypescript(path.join(root, 'src/lib/workflow-access.ts'), {
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/school-context': schoolContext,
    '@/lib/portal-server': { getTeacherWorkspace: async () => ({ schoolId: null, classes: [], studentIds: [] }) },
    '@/lib/student-portal': { getStudentProfile: async () => null },
    '@/lib/families-server': { getParentChildIds: async () => [], getParentFamilyIds: async () => [] },
  })
  return mod.workflowAccess
}

const u = (id, role, email = `${id}@example.test`) => ({
  id,
  email,
  email_confirmed_at: 'yes',
  app_metadata: role ? { role } : {},
  user_metadata: {},
})

test('the schools.operator_id owner is an operator with their classes', async () => {
  const a = await setup(u('owner-1', 'operator'))()
  assert.equal(a.role, 'operator')
  assert.deepEqual(a.schoolIds, [SCHOOL])
  assert.equal(a.classes.length, 1)
})

test('an active school_operators member (not the owner) is an operator of that school', async () => {
  const a = await setup(u('member-1', 'operator'))()
  assert.equal(a.error, undefined)
  assert.equal(a.role, 'operator')
  assert.deepEqual(a.schoolIds, [SCHOOL])
})

test('an invited (not yet active) member gets no school', async () => {
  const a = await setup(u('pending-1', 'operator'))()
  assert.equal(a.status, 403)
})

test('a user with no school is told to set one up', async () => {
  const a = await setup(u('nobody', 'operator'))()
  assert.equal(a.status, 403)
  assert.match(a.error, /Set up your school/)
})

test('an admin who owns or belongs to a school is reported as operator, not treated as a parent', async () => {
  const a = await setup(u('member-1', 'admin'))()
  assert.equal(a.role, 'operator')
  assert.deepEqual(a.schoolIds, [SCHOOL])
})
