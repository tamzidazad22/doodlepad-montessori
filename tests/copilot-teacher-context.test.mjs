import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fakeDatabase } from './helpers/load-typescript.mjs'
import { loadCopilotRoute, mockModel, modelCall, modelText } from './helpers/copilot-registry.mjs'

const teacher = { id: 'auth-teacher', app_metadata: { role: 'teacher_guide' } }
const ACTIVITY = '33333333-3333-4333-8333-333333333333'
const CLASS = '11111111-1111-4111-8111-111111111111'
const PLAN = '44444444-4444-4444-8444-444444444444'

function setup(model) {
  const queryTables = []
  const schoolDb = fakeDatabase({
    schools: [{ id: 'school', name: 'Test School' }],
    learning_activities: [{ id: ACTIVITY, school_id: 'school', plan_id: PLAN, unit_index: 0, unit_title: 'Water', title: 'Rain Gauge', archived: false }],
  })
  const admin = {
    from(table) {
      queryTables.push(table)
      return schoolDb.from(table)
    },
  }
  const route = loadCopilotRoute({
    role: 'teacher_guide',
    user: teacher,
    admin,
    schoolId: 'school',
    model,
    teacherWorkspace: async (user) => {
      assert.equal(user.id, teacher.id)
      return {
        schoolId: 'school',
        classes: [{
          id: CLASS, name: 'Assigned Class', student_ids: ['private-student'], guide_ids: ['private-staff'],
          assignments: [{ plan_id: PLAN, snapshot: { title: 'Science', units: [{ title: 'Water' }] } }],
        }],
      }
    },
  })
  const ask = async (message) => {
    const response = await route.POST(new Request('https://test.invalid/api/ai/copilot', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }))
    assert.equal(response.status, 200)
    return response.body
  }
  return { route, ask, queryTables }
}

test('teacher Copilot uses assigned classes and blocks operator data and actions', async (t) => {
  await t.test('model cannot reach payroll: tool is not offered and the prompt holds no operator data', async () => {
    const model = mockModel([modelCall('summarize_payroll_hours', {}), modelText('An operator can help with payroll.')])
    const { ask, queryTables } = setup(model)
    const body = await ask('Show payroll')
    assert.equal(body.actionCard, undefined)
    assert.equal(body.schoolContext, undefined)
    const offered = model.recorded[0].tools.map((x) => x.name)
    for (const n of ['find_student_or_family', 'generate_image', 'get_child_report', 'list_activities', 'list_classes', 'query_state', 'schedule_session', 'summarize_schedule']) assert.ok(offered.includes(n), `teacher is offered ${n}`)
    for (const n of ['summarize_payroll_hours', 'draft_invoices', 'quick_enroll', 'missing_forms', 'setup_school_suite']) assert.ok(!offered.includes(n), `teacher is not offered ${n}`)
    const system = JSON.stringify(model.recorded[0].prompt.filter((m) => m.role === 'system'))
    assert.match(system, /Assigned Classes: Assigned Class/)
    assert.doesNotMatch(system, /Recorded Invoices|Enrolled Families|private-student|private-staff/)
    // Only the school row was read; no staff or payroll tables.
    assert.deepEqual([...new Set(queryTables)], ['schools'])
  })

  await t.test('offline payroll and missing forms are denied before querying records', async () => {
    const { ask, queryTables } = setup(null)
    const payroll = await ask('Summarize this week’s staff hours for payroll')
    assert.match(payroll.reply, /school operators/)
    const forms = await ask('Who is missing forms?')
    assert.match(forms.reply, /school operators/)
    assert.equal(forms.actionCard, undefined)
    assert.deepEqual([...new Set(queryTables)], ['schools'])
  })

  await t.test('assigned schedule drafting remains available without private roster IDs', async () => {
    const model = mockModel([
      modelCall('schedule_session', { title: 'Science', classId: CLASS, activityId: ACTIVITY, startsAt: new Date(Date.now() + 2 * 86400_000).toISOString() }),
    ])
    const { route, ask } = setup(model)
    const body = await ask('Schedule a class')
    assert.equal(body.actionCard.type, 'schedule_session')
    const [ctx] = route.spy.ctxs
    assert.deepEqual(ctx.school.activeClasses, [{ id: CLASS, name: 'Assigned Class', studentIds: [], guideIds: [] }])
    assert.deepEqual(ctx.school.families, [])
    assert.equal(ctx.role, 'teacher_guide')
  })
})
