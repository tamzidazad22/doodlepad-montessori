import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { fakeDatabase, loadTypescript } from './helpers/load-typescript.mjs'

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))
const curriculum = loadTypescript(file('src/lib/curriculum.ts'))
const learningWorkflow = loadTypescript(file('src/lib/learning-workflow.ts'), { './curriculum': curriculum })
const classId = '11111111-1111-4111-8111-111111111111'
const otherClassId = '22222222-2222-4222-8222-222222222222'
const activityId = '33333333-3333-4333-8333-333333333333'
const familyId = '44444444-4444-4444-8444-444444444444'
const foreignFamilyId = '55555555-5555-4555-8555-555555555555'
const studentId = '66666666-6666-4666-8666-666666666666'
const guideId = '77777777-7777-4777-8777-777777777777'
const roster = { student_ids: [studentId], guide_ids: [guideId] }
const schoolClass = { id: classId, school_id: 'ours', archived: false, ...roster }
const schoolDb = fakeDatabase({
  school_classes: [schoolClass, { ...schoolClass, id: otherClassId, school_id: 'theirs' }],
  families: [
    { id: familyId, school_id: 'ours', status: 'active', email: 'parent@test.org' },
    { id: foreignFamilyId, school_id: 'theirs', status: 'active', email: 'other@test.org' },
  ],
})

function confirmation(role, { classes = [], rpcError = null } = {}) {
  const calls = { rpc: [], invoices: [] }
  const { POST } = loadTypescript(file('src/app/api/ai/copilot/execute/route.ts'), {
    '@/lib/invoice-coverage': loadTypescript(file('src/lib/invoice-coverage.ts')),
    'next/server': { NextResponse: { json: (body, { status = 200 } = {}) => ({ status, body }) } },
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'actor' } } }) } }) },
    '@/lib/supabase/admin': { createAdminClient: () => ({
      from(table) {
        if (table !== 'invoices') return schoolDb.from(table)
        return { insert: (row) => {
          calls.invoices.push(row)
          return { select: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }
        } }
      },
      async rpc(name, args) {
        calls.rpc.push({ name, args })
        return { data: rpcError ? null : { id: 'new-session' }, error: rpcError }
      },
    }) },
    '@/lib/auth/roles': { getUserRole: () => role },
    '@/lib/school-context': { getPrimarySchoolContextForUser: async () => ({ schoolId: 'ours' }) },
    '@/lib/school-week': { getSchoolTimeZone: async () => 'America/Toronto' },
    '@/lib/learning-workflow': learningWorkflow,
    '@/lib/curriculum': curriculum,
    '@/lib/portal-server': { getTeacherWorkspace: async () => ({ schoolId: 'ours', classes }) },
    '@/lib/staff': {},
    '@/lib/copilot/enrollment': {},
  })
  return {
    calls,
    execute: (actionId, payload) => POST({ json: async () => ({ actionId, payload }) }),
  }
}

test('invoice confirmation refuses missing or foreign family and writes only to the selected active family', async () => {
  const { calls, execute } = confirmation('operator')
  assert.equal((await execute('draft_invoices', { amount: 100 })).status, 400)
  assert.equal((await execute('draft_invoices', { familyId: foreignFamilyId, amount: 100 })).status, 403)
  assert.equal(calls.invoices.length, 0)
  assert.equal((await execute('draft_invoices', {
    familyId, familyEmail: 'spoofed@test.org', amount: 100,
  })).status, 200)
  assert.equal(calls.invoices[0].family_id, familyId)
  assert.equal(calls.invoices[0].parent_email, 'parent@test.org')
})

const session = { classId, activityId, startsAt: '2026-11-16T18:00:00Z', durationMinutes: 45 }

test('session confirmation refuses missing targets, foreign operator classes, and unassigned teacher classes', async () => {
  const operator = confirmation('operator')
  assert.equal((await operator.execute('schedule_session', { ...session, activityId: undefined })).status, 400)
  assert.equal((await operator.execute('schedule_session', { ...session, classId: otherClassId })).status, 403)
  assert.equal(operator.calls.rpc.length, 0)
  const teacher = confirmation('teacher_guide')
  assert.equal((await teacher.execute('schedule_session', session)).status, 403)
  assert.equal(teacher.calls.rpc.length, 0)
})

test('assigned teacher schedules through the existing roster- and activity-validating RPC', async () => {
  const { calls, execute } = confirmation('teacher_guide', { classes: [schoolClass] })
  assert.equal((await execute('schedule_session', session)).status, 200)
  const [{ name, args }] = calls.rpc
  assert.equal(name, 'save_learning_session')
  assert.equal(args.p_school, 'ours')
  assert.equal(args.p_actor, 'actor')
  assert.equal(args.p_data.class_id, classId)
  assert.equal(args.p_data.activity_id, activityId)
  assert.deepEqual(args.p_data.guide_ids, [guideId])
  assert.deepEqual(args.p_data.student_ids, [studentId])
  assert.equal(args.p_data.timezone, 'America/Toronto')
  assert.equal(args.p_data.ends_at, '2026-11-16T18:45:00.000Z')
})

test('session confirmation does not expose RPC validation details', async () => {
  const { execute } = confirmation('operator', { rpcError: { code: '23514', message: 'private row details' } })
  const response = await execute('schedule_session', session)
  assert.equal(response.status, 400)
  assert.match(response.body.error, /assigned activity/)
  assert.doesNotMatch(response.body.error, /private row details/)
})
