import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { fakeDatabase, loadTypescript } from './helpers/load-typescript.mjs'
import { loadExecuteRoute } from './helpers/copilot-registry.mjs'

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))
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
  const admin = {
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
  }
  const { POST } = loadExecuteRoute({
    role,
    admin,
    schoolId: 'ours',
    teacherWorkspace: async () => ({ schoolId: 'ours', classes }),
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

test('session scheduling was removed: schedule_session cannot be confirmed by anyone and nothing runs', async () => {
  for (const role of ['operator', 'teacher_guide']) {
    const { calls, execute } = confirmation(role, { classes: [schoolClass] })
    const response = await execute('schedule_session', session)
    assert.ok(response.status >= 400 && response.status < 500, `${role} ${response.status}`)
    assert.equal(calls.rpc.length, 0)
  }
})
