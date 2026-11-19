import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))

// Fake admin client: records every query (table + eq filters) and returns canned rows.
function fakeAdmin(tables, log) {
  return {
    from(table) {
      const entry = { table, eq: {} }
      log.push(entry)
      const q = {
        select: () => q,
        eq: (k, v) => ((entry.eq[k] = v), q),
        maybeSingle: () => ((entry.single = true), q),
        then: (resolve) => {
          const rows = tables[table] || []
          return Promise.resolve(resolve({ data: entry.single ? rows[0] || null : rows, error: null }))
        },
      }
      return q
    },
  }
}

function load({ tables, schoolId = 'school-1', workspace }) {
  const log = []
  const calls = { workspace: 0 }
  const { loadCopilotContext } = loadTypescript(file('src/lib/copilot/context.ts'), {
    '@/lib/supabase/admin': { createAdminClient: () => fakeAdmin(tables, log) },
    '@/lib/school-context': { getPrimarySchoolContextForUser: async () => ({ schoolId }) },
    '@/lib/portal-server': {
      getTeacherWorkspace: async () => {
        calls.workspace++
        return workspace
      },
    },
  })
  return { loadCopilotContext, log, calls }
}

const tables = {
  schools: [{ id: 'school-1', name: 'Acorn', currency: 'GBP', time_zone: 'Europe/London' }],
  families: [
    { id: 'f1', name: 'Smiths', email: 's@x.com', status: 'active', payment_split_notes: 'n' },
    { id: 'f2', name: '', email: 'b@x.com', status: 'active', payment_split_notes: null },
  ],
  school_classes: [{ id: 'c1', name: 'Oaks', student_ids: ['s1'], guide_ids: ['g1'] }],
  curriculum_plans: [{ id: 'p1', title: 'Plan', subject_id: 'sub', units: null }],
  invoices: [
    { id: 'i1', amount: '10.105', status: 'sent' },
    { id: 'i2', amount: 20.2, status: 'sent' },
    { id: 'i3', amount: 99, status: 'paid' },
  ],
}

test('operator context includes school-wide data and unpaid totals', async () => {
  const { loadCopilotContext, log } = load({ tables })
  const user = { id: 'u1' }
  const res = await loadCopilotContext(user, 'operator')
  assert.equal(res.ok, true)
  const { ctx } = res
  assert.equal(ctx.userId, 'u1')
  assert.equal(ctx.role, 'operator')
  assert.equal(ctx.schoolId, 'school-1')
  assert.equal(ctx.user, user)
  assert.equal(typeof ctx.admin.from, 'function')
  assert.deepEqual(ctx.school, {
    schoolId: 'school-1',
    schoolName: 'Acorn',
    currency: 'GBP',
    timeZone: 'Europe/London',
    families: [
      { id: 'f1', name: 'Smiths', email: 's@x.com', notes: 'n' },
      { id: 'f2', name: 'b@x.com', email: 'b@x.com', notes: null },
    ],
    activeClasses: [{ id: 'c1', name: 'Oaks', studentIds: ['s1'], guideIds: ['g1'] }],
    curriculumPlans: [{ id: 'p1', title: 'Plan', subjectId: 'sub', units: [] }],
    invoicesCount: 3,
    unpaidInvoicesCount: 2,
    unpaidTotal: 30.31,
  })
  assert.deepEqual(log.map((q) => q.table).sort(), ['curriculum_plans', 'families', 'invoices', 'school_classes', 'schools'])
})

test('operator school defaults apply when the school row is missing', async () => {
  const { loadCopilotContext } = load({ tables: { ...tables, schools: [] } })
  const { ctx } = await loadCopilotContext({ id: 'u1' }, 'operator')
  assert.equal(ctx.school.schoolName, 'Microschool')
  assert.equal(ctx.school.currency, 'USD')
  assert.equal(ctx.school.timeZone, 'America/New_York')
})

test('teacher context uses workspace classes and excludes school-wide data', async () => {
  const workspace = {
    schoolId: 'school-1',
    classes: [{ id: 'w1', name: 'Assigned', student_ids: ['private'], guide_ids: ['private-g'] }],
  }
  const { loadCopilotContext, log, calls } = load({ tables, workspace })
  const { ctx } = await loadCopilotContext({ id: 't1' }, 'teacher_guide')
  assert.equal(calls.workspace, 1)
  assert.deepEqual(ctx.school.activeClasses, [{ id: 'w1', name: 'Assigned', studentIds: [], guideIds: [] }])
  assert.deepEqual(ctx.school.families, [])
  assert.deepEqual(ctx.school.curriculumPlans, [])
  assert.equal(ctx.school.invoicesCount, 0)
  assert.equal(ctx.school.unpaidInvoicesCount, 0)
  assert.equal(ctx.school.unpaidTotal, 0)
  assert.deepEqual(log.map((q) => q.table), ['schools'])
})

test('teacher workspace from another school yields no classes', async () => {
  const workspace = { schoolId: 'other', classes: [{ id: 'w1', name: 'X' }] }
  const { loadCopilotContext } = load({ tables, workspace })
  const { ctx } = await loadCopilotContext({ id: 't1' }, 'teacher_guide')
  assert.deepEqual(ctx.school.activeClasses, [])
})

test('no school returns ok:false without querying', async () => {
  const { loadCopilotContext, log } = load({ tables, schoolId: null })
  const res = await loadCopilotContext({ id: 'u1' }, 'operator')
  assert.deepEqual(res, { ok: false, reason: 'no_school' })
  assert.equal(log.length, 0)
})

test('every query is scoped to the school', async () => {
  const { loadCopilotContext, log } = load({ tables })
  await loadCopilotContext({ id: 'u1' }, 'operator')
  for (const q of log) {
    const key = q.table === 'schools' ? 'id' : 'school_id'
    assert.equal(q.eq[key], 'school-1', `${q.table} must be scoped by ${key}`)
  }
})

test('getStaffWeeklyHours scopes by school and sums hours', async () => {
  const log = []
  const start = new Date()
  const sessions = [
    { starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 90 * 60000).toISOString(), guide_ids: ['g1'], status: 'scheduled' },
    { starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 60 * 60000).toISOString(), guide_ids: ['g1'], status: 'cancelled' },
  ]
  const admin = {
    from(table) {
      const entry = { table, eq: {} }
      log.push(entry)
      const q = {
        select: () => q,
        eq: (k, v) => ((entry.eq[k] = v), q),
        gte: () => q,
        lt: () => q,
        then: (resolve) =>
          Promise.resolve(
            resolve({ data: table === 'learning_sessions' ? sessions : [{ user_id: 'g1', name: 'Gia', email: 'g@x.com' }] }),
          ),
      }
      return q
    },
  }
  const { getStaffWeeklyHours } = loadTypescript(file('src/lib/copilot/staff-hours.ts'))
  const { staff, weekLabel } = await getStaffWeeklyHours(admin, 'school-1')
  assert.match(weekLabel, /^the week of \d{4}-\d{2}-\d{2}$/)
  assert.deepEqual(staff, [{ staffId: 'g1', name: 'Gia', role: 'Teacher-Guide', hours: 1.5 }])
  for (const q of log) assert.equal(q.eq.school_id, 'school-1')
})
