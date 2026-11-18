import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { fakeDatabase, loadTypescript } from './helpers/load-typescript.mjs'

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))

test('teacher Copilot uses assigned classes and blocks operator data and actions', async (t) => {
  const teacher = { id: 'auth-teacher', app_metadata: { role: 'teacher_guide' } }
  const queryTables = []
  const schoolDb = fakeDatabase({ schools: [{ id: 'school', name: 'Test School' }] })
  const previousKey = process.env.GEMINI_API_KEY
  let modelPrompt
  let modelResult
  let scheduleContext
  let POST

  try {
    process.env.GEMINI_API_KEY = 'mock-key'
    const deps = {
      'next/server': { NextResponse: { json: (body, init) => Response.json(body, init) } },
      '@google/generative-ai': {
        GoogleGenerativeAI: class {
          getGenerativeModel() {
            return {
              generateContent: async (prompt) => {
                modelPrompt = prompt
                return { response: { text: () => JSON.stringify(modelResult) } }
              },
            }
          }
        },
      },
      '@/lib/supabase/server': {
        createClient: async () => ({ auth: { getUser: async () => ({ data: { user: teacher } }) } }),
      },
      '@/lib/supabase/admin': {
        createAdminClient: () => ({
          from(table) {
            queryTables.push(table)
            return schoolDb.from(table)
          },
        }),
      },
      '@/lib/auth/roles': { getUserRole: (user) => user.app_metadata.role },
      '@/lib/school-context': { getPrimarySchoolContextForUser: async () => ({ schoolId: 'school' }) },
      '@/lib/portal-server': {
        getTeacherWorkspace: async (user) => {
          assert.equal(user.id, teacher.id)
          return {
            schoolId: 'school',
            classes: [{
              id: 'assigned-class',
              name: 'Assigned Class',
              student_ids: ['private-student'],
              guide_ids: ['private-staff'],
            }],
          }
        },
      },
      '@/lib/copilot/tools': {
        cleanConversationalText: (text) => text,
        isExplicitActionRequest: (message) => message.includes('payroll')
          ? { isAction: true, actionType: 'summarize_payroll_hours' }
          : { isAction: false },
        extractScheduleParameters: () => ({ classId: 'assigned-class', activityId: 'activity' }),
        buildScheduleSessionCard: (_params, context) => {
          scheduleContext = context
          return { type: 'schedule_session' }
        },
      },
      '@/lib/form-templates': {},
    }
    deps['@/lib/copilot/context'] = loadTypescript(file('src/lib/copilot/context.ts'), deps)
    deps['@/lib/copilot/staff-hours'] = loadTypescript(file('src/lib/copilot/staff-hours.ts'), deps)
    ;({ POST } = loadTypescript(file('src/app/api/ai/copilot/route.ts'), deps))
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = previousKey
  }

  const ask = async (message, modeled) => {
    modelResult = modeled
    const response = await POST(new Request('https://test.invalid/api/ai/copilot', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }))
    assert.equal(response.status, 200)
    return response.json()
  }

  await t.test('modeled payroll action is denied before querying staff', async () => {
    const body = await ask('Show payroll', {
      reply: 'Preparing staff hours',
      action: { type: 'summarize_payroll_hours', params: {} },
    })
    assert.match(body.reply, /school operators/)
    assert.equal(body.actionCard, undefined)
    assert.equal(body.schoolContext, undefined)
    assert.match(modelPrompt, /Assigned Classes: Assigned Class/)
    assert.doesNotMatch(modelPrompt, /Recorded Invoices|Enrolled Families|private-student|private-staff/)
  })

  await t.test('fallback payroll and missing forms are denied before querying records', async () => {
    const payroll = await ask('Show payroll', {})
    assert.match(payroll.reply, /school operators/)
    const forms = await ask('Who is missing forms?', {})
    assert.match(forms.reply, /school operators/)
    assert.equal(forms.actionCard, undefined)
  })

  await t.test('assigned schedule drafting remains available without private roster IDs', async () => {
    const body = await ask('Schedule a class', {
      reply: 'Review the session',
      action: { type: 'schedule_session', params: {} },
    })
    assert.equal(body.actionCard.type, 'schedule_session')
    assert.deepEqual(scheduleContext.activeClasses, [{
      id: 'assigned-class', name: 'Assigned Class', studentIds: [], guideIds: [],
    }])
    assert.deepEqual(scheduleContext.families, [])
  })
  assert.deepEqual(queryTables, ['schools', 'schools', 'schools', 'schools'])
})
