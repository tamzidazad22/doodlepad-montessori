import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { loadTypescript } from './helpers/load-typescript.mjs'
import { getConfigureLibs, loadPureLibs } from './helpers/copilot-registry.mjs'

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))

const billing = loadTypescript(file('src/lib/billing.ts'))
const familiesLib = loadTypescript(file('src/lib/families.ts'))
const enrollment = loadTypescript(file('src/lib/copilot/enrollment.ts'), { '@/lib/families': familiesLib })
const familyBillingProfile = loadTypescript(file('src/lib/family-billing-profile.ts'), { '@/lib/billing': billing })
const formTemplates = loadTypescript(file('src/lib/form-templates.ts'))
const tools = loadTypescript(file('src/lib/copilot/tools.ts'), {
  '@/lib/invoice-coverage': loadTypescript(file('src/lib/invoice-coverage.ts')),
  '@/lib/recurring-billing': loadTypescript(file('src/lib/recurring-billing.ts')),
  '@/lib/billing': billing,
  './enrollment': enrollment,
  '@/lib/form-templates': formTemplates,
  '@/lib/family-billing-profile': familyBillingProfile,
})
const defineToolMod = loadTypescript(file('src/lib/copilot/registry/define-tool.ts'))
const { createRegistry } = loadTypescript(file('src/lib/copilot/registry/registry.ts'))

const authLookups = []
const configureLibs = getConfigureLibs(loadPureLibs())
// The class context the tool receives from getClassesContext; tests swap it per case.
let classesContext = null
const deps = {
  '@/lib/classes': configureLibs.classes,
  '@/lib/copilot/configure': configureLibs.configure,
  '@/lib/classes-server': { getClassesContext: async () => classesContext },
  zod: { z },
  '../define-tool': defineToolMod,
  '@/lib/copilot/tools': tools,
  '@/lib/form-templates': formTemplates,
  '@/lib/staff': {
    findAuthUserByEmail: async (email) => {
      authLookups.push(email)
      return null
    },
  },
}
// loadTypescript resolves 'zod' via dependencies; supply the real module.
deps.zod = await import('zod')
const dir = 'src/lib/copilot/registry/tools/'
const { setupCurriculumTool } = loadTypescript(file(dir + 'setup-curriculum.ts'), deps)
const { draftFormTemplateTool } = loadTypescript(file(dir + 'draft-form-template.ts'), deps)
const { setupSchoolSuiteTool } = loadTypescript(file(dir + 'setup-school-suite.ts'), deps)

// In-memory fake admin: records every query with its eq filters and inserted rows.
// `rejectWrites` lists tables whose insert/update fail with 42501, like the school_classes trigger
// does for the service-role client (it has no auth.uid()).
// Real column lists from supabase/migrations (create_curriculum, learning_workflow); unknown
// columns fail like PostgREST does, so a wrong column name cannot pass silently.
const SCHEMA_COLUMNS = {
  curriculum_subjects: ['id', 'school_id', 'name', 'created_at'],
  curriculum_plans: ['id', 'school_id', 'subject_id', 'title', 'source_type', 'source_name', 'source_url', 'overview', 'goals', 'units', 'version', 'created_at', 'updated_at'],
  learning_activities: ['id', 'school_id', 'plan_id', 'unit_index', 'unit_title', 'title', 'instructions', 'goals', 'materials', 'resources', 'legacy_type', 'legacy_id', 'source_snapshot', 'archived', 'version', 'created_by', 'updated_at'],
}
function fakeAdmin(seed = {}, { rejectWrites = [] } = {}) {
  const tables = {}
  for (const [k, v] of Object.entries(seed)) tables[k] = v.map((r) => ({ ...r }))
  const log = []
  let n = 0
  return {
    tables,
    log,
    from(table) {
      const entry = { table, eq: {}, op: 'select' }
      log.push(entry)
      tables[table] ||= []
      let filters = []
      let patch = null
      let inserted = null
      let single = false
      let rejected = false
      let unknownColumn = null
      const q = {
        select: () => q,
        eq: (k, v) => ((entry.eq[k] = v), filters.push((r) => r[k] === v), q),
        limit: () => q,
        insert: (row) => {
          entry.op = 'insert'
          entry.row = row
          if (rejectWrites.includes(table)) return (rejected = true), q
          const allowed = SCHEMA_COLUMNS[table]
          const unknown = allowed ? Object.keys(row).filter((c) => !allowed.includes(c)) : []
          if (unknown.length) {
            unknownColumn = `Could not find the '${unknown[0]}' column of '${table}' in the schema cache`
            return q
          }
          inserted = { id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, ...row }
          tables[table].push(inserted)
          return q
        },
        update: (p) => {
          entry.op = 'update'
          entry.row = p
          if (rejectWrites.includes(table)) rejected = true
          else patch = p
          return q
        },
        maybeSingle: () => ((single = true), q),
        then: (resolve) => {
          if (unknownColumn) return Promise.resolve(resolve({ data: null, error: { code: 'PGRST204', message: unknownColumn } }))
          if (rejected) return Promise.resolve(resolve({ data: null, error: { code: '42501', message: 'Only the school owner can manage classes' } }))
          let rows = inserted ? [inserted] : tables[table].filter((r) => filters.every((f) => f(r)))
          if (patch) rows.forEach((r) => Object.assign(r, patch))
          return Promise.resolve(resolve({ data: single ? rows[0] || null : rows, error: null }))
        },
      }
      return q
    },
  }
}

const school = { schoolId: 'school-1', schoolName: 'Acorn', currency: 'USD', timeZone: 'UTC', families: [], activeClasses: [], curriculumPlans: [] }
function makeCtx(admin, role = 'operator') {
  return {
    user: { id: 'u1', email: 'founder@x.com', user_metadata: { full_name: 'Fran Founder' } },
    role,
    userId: 'u1',
    schoolId: 'school-1',
    admin,
    school,
  }
}

const registry = createRegistry([setupCurriculumTool, draftFormTemplateTool, setupSchoolSuiteTool])

function assertScoped(admin, ignoreTables = []) {
  for (const e of admin.log) {
    if (e.op === 'insert') assert.equal(e.row.school_id, 'school-1', `insert into ${e.table} must carry school_id`)
    else if (e.table === 'schools') assert.equal(e.eq.id, 'school-1')
    else if (!ignoreTables.includes(e.table)) assert.equal(e.eq.school_id, 'school-1', `${e.table} ${e.op} must filter school_id`)
  }
}

test('tool metadata, role gate', () => {
  assert.deepEqual(
    [setupCurriculumTool, draftFormTemplateTool, setupSchoolSuiteTool].map((t) => [t.name, t.risk, t.kind, t.roles]),
    [
      ['setup_curriculum', 'low', 'write', ['operator']],
      ['draft_form_template', 'high', 'write', ['operator']],
      ['setup_school_suite', 'high', 'write', ['operator']],
    ],
  )
  assert.deepEqual(registry.forRole('teacher_guide'), [])
  assert.equal(registry.forRole('operator').length, 3)
})

test('run refuses non-operator contexts', async () => {
  for (const t of [setupCurriculumTool, draftFormTemplateTool, setupSchoolSuiteTool]) {
    const admin = fakeAdmin()
    const res = await t.run({ templateId: 'medical-emergency' }, makeCtx(admin, 'teacher_guide'))
    assert.equal(res.ok, false)
    assert.equal(res.status, 403)
    assert.equal(admin.log.length, 0)
  }
})

test('setup_curriculum schema and preview', () => {
  assert.equal(setupCurriculumTool.input.safeParse({}).success, true)
  assert.equal(setupCurriculumTool.input.safeParse({ unitTitles: Array(13).fill('u') }).success, false)
  assert.equal(setupCurriculumTool.input.safeParse({ unitTitles: [5] }).success, false)
  assert.equal(setupCurriculumTool.input.safeParse({ subjectName: 'x'.repeat(500) }).success, false)
  const input = { subjectName: 'Math', unitTitles: ['A', 'B'] }
  assert.deepEqual(setupCurriculumTool.preview(input, makeCtx(null)), tools.buildSetupCurriculumCard(input, school))
  assert.equal(setupCurriculumTool.preview({}, makeCtx(null)).type, 'setup_curriculum')
})

test('setup_curriculum run creates subject, plan, activity; re-run is idempotent', async () => {
  const admin = fakeAdmin()
  const ctx = makeCtx(admin)
  const res = await setupCurriculumTool.run({ subjectName: ' Math ', planTitle: 'Plan A', unitTitles: [' U1 ', '', 'U2'] }, ctx)
  assert.equal(res.ok, true)
  assert.equal(res.href, '/sessions')
  assert.equal(admin.tables.curriculum_subjects.length, 1)
  assert.equal(admin.tables.curriculum_subjects[0].name, 'Math')
  assert.deepEqual(admin.tables.curriculum_plans[0].units.map((u) => u.title), ['U1', 'U2'])
  assert.equal(admin.tables.learning_activities.length, 1)
  assert.equal(admin.tables.learning_activities[0].created_by, 'u1')
  assert.equal(res.planId, admin.tables.curriculum_plans[0].id)
  assertScoped(admin)

  const again = await setupCurriculumTool.run({ subjectName: 'Math', planTitle: 'Plan A' }, ctx)
  assert.equal(again.ok, true)
  assert.equal(admin.tables.curriculum_subjects.length, 1)
  assert.equal(admin.tables.curriculum_plans.length, 1)
  assert.equal(admin.tables.learning_activities.length, 1)
  assertScoped(admin)
})

test('setup_curriculum inserts the starter activity with real columns', async () => {
  const admin = fakeAdmin()
  const res = await setupCurriculumTool.run({ planTitle: 'Plan B', unitTitles: ['U1'] }, makeCtx(admin))
  assert.equal(res.ok, true)
  assert.doesNotMatch(res.message, /could not be added/)
  const [act] = admin.tables.learning_activities
  assert.ok(act, 'starter activity inserted')
  assert.equal(act.plan_id, res.planId)
  assert.equal(act.unit_index, 0)
  assert.equal(act.unit_title, 'U1')
  assert.deepEqual(act.goals, ['Develop foundational inquiry methods'])
  assert.equal(act.created_by, 'u1')
  assert.equal('goal_refs' in act, false)
})

test('setup_curriculum reports a failed starter activity instead of claiming success', async () => {
  const admin = fakeAdmin({}, { rejectWrites: ['learning_activities'] })
  const res = await setupCurriculumTool.run({ planTitle: 'Plan C', unitTitles: ['U1'] }, makeCtx(admin))
  assert.equal(res.ok, true)
  assert.equal(admin.tables.curriculum_plans.length, 1)
  assert.match(res.message, /could not be added/)
  assert.match(res.message, /Only the school owner/)
})

test('setup_curriculum run rejects hostile payloads without writing', async () => {
  for (const bad of [
    { unitTitles: Array(50).fill('u') },
    { unitTitles: [{ x: 1 }] },
    { unitTitles: 'nope' },
    { subjectName: 42 },
    { planTitle: 'x'.repeat(1000) },
  ]) {
    const admin = fakeAdmin()
    const res = await setupCurriculumTool.run(bad, makeCtx(admin))
    assert.equal(res.ok, false, JSON.stringify(bad).slice(0, 40))
    assert.equal(res.status, 400)
    assert.equal(admin.log.length, 0)
  }
})

test('draft_form_template schema, preview, and enum from starter templates', () => {
  const ids = formTemplates.STARTER_FORM_TEMPLATES.map((t) => t.id)
  for (const id of ids) assert.equal(draftFormTemplateTool.input.safeParse({ templateId: id }).success, true)
  assert.equal(draftFormTemplateTool.input.safeParse({}).success, true)
  assert.equal(draftFormTemplateTool.input.safeParse({ templateId: 'nope' }).success, false)
  assert.deepEqual(
    draftFormTemplateTool.preview({ templateId: ids[1] }, makeCtx(null)),
    tools.buildDraftFormTemplateCard({ templateId: ids[1] }, school),
  )
  // Client-supplied fields in a stored payload are stripped by the schema.
  const parsed = registry.parsePayload('draft_form_template', { templateId: ids[0], fields: ['evil'], title: 'Evil' })
  assert.equal(parsed.ok, true)
  assert.deepEqual(parsed.input, { templateId: ids[0] })
})

test('draft_form_template run rebuilds fields server-side and rejects unknown ids', async () => {
  const admin = fakeAdmin()
  const ctx = makeCtx(admin)
  const tpl = formTemplates.STARTER_FORM_TEMPLATES[0]
  const res = await draftFormTemplateTool.run({ templateId: tpl.id, fields: ['evil'], title: 'Evil' }, ctx)
  assert.equal(res.ok, true)
  assert.equal(res.href, '/forms')
  const row = admin.tables.forms[0]
  assert.equal(row.title, tpl.title)
  assert.deepEqual(row.fields, tpl.fields)
  assert.equal(row.school_id, 'school-1')
  assert.equal(row.created_by, 'u1')
  assert.equal(row.status, 'published')
  assertScoped(admin)

  for (const bad of [{ templateId: 'nope' }, {}, { templateId: 5 }]) {
    const a2 = fakeAdmin()
    const r = await draftFormTemplateTool.run(bad, makeCtx(a2))
    assert.equal(r.ok, false)
    assert.equal(a2.log.length, 0)
  }
})

test('setup_school_suite schema and preview', () => {
  const s = setupSchoolSuiteTool.input
  assert.equal(s.safeParse({}).success, true)
  assert.equal(s.safeParse({ cohorts: ['A', { name: 'B', ageRange: '3-6' }] }).success, true)
  assert.equal(s.safeParse({ leadTeacherEmail: 'not-an-email' }).success, false)
  assert.equal(s.safeParse({ monthlyTuition: -5 }).success, false)
  assert.equal(s.safeParse({ monthlyTuition: '100' }).success, false)
  assert.equal(s.safeParse({ cohorts: Array(13).fill('x') }).success, false)
  const input = { schoolName: 'Oak', philosophy: 'Montessori', monthlyTuition: 900 }
  assert.deepEqual(setupSchoolSuiteTool.preview(input, makeCtx(null)), tools.buildSetupSchoolSuiteCard(input, school))
})

// The service-role admin cannot write school_classes (42501); only the user-scoped classes context can.
function suiteSetup(seed = {}) {
  const admin = fakeAdmin(seed, { rejectWrites: ['school_classes'] })
  const userDb = fakeAdmin()
  classesContext = { db: userDb, schoolId: 'school-1', setupClassCount: 1 }
  return { admin, userDb, ctx: makeCtx(admin) }
}

test('setup_school_suite run configures school; re-run does not duplicate', async () => {
  const { admin, userDb, ctx } = suiteSetup({ schools: [{ id: 'school-1', name: 'Old' }] })
  const input = {
    schoolName: ' Oak ',
    philosophy: 'Montessori',
    cohorts: ['Reds', { name: 'Blues', ageRange: 'Ages 5-7' }],
    leadTeacherName: 'Lee',
    leadTeacherEmail: 'LEE@X.com',
    monthlyTuition: 950,
  }
  const res = await setupSchoolSuiteTool.run(input, ctx)
  assert.equal(res.ok, true)
  assert.equal(res.href, '/getting-started')
  assert.equal(admin.tables.schools[0].name, 'Oak')
  assert.equal(admin.tables.schools[0].monthly_fee, 950)
  assert.equal(admin.tables.schools[0].setup_class_count, 2)
  assert.deepEqual(authLookups, ['lee@x.com'])
  const staff = admin.tables.staff_members
  assert.equal(staff.length, 1)
  assert.equal(staff[0].email, 'lee@x.com')
  assert.equal(staff[0].status, 'invited')
  assert.equal(admin.tables.curriculum_subjects[0].name, 'Montessori')
  assert.equal(admin.tables.curriculum_plans[0].title, 'Montessori Core Framework')
  assert.ok(!admin.log.some((e) => e.table === 'school_classes' && e.op !== 'select'), 'no school_classes write through admin')
  const classes = userDb.tables.school_classes
  assert.deepEqual(classes.map((c) => c.name), ['Reds', 'Blues'])
  assert.equal(classes[1].grade_notes, 'Ages 5-7')
  assert.deepEqual(classes[0].student_ids, [])
  assert.equal(classes[0].archived, false)
  assert.deepEqual(classes[0].guide_ids, [staff[0].id])
  assert.equal(classes[0].assignments[0].plan_id, admin.tables.curriculum_plans[0].id)
  assertScoped(admin)

  const again = await setupSchoolSuiteTool.run(input, ctx)
  assert.equal(again.ok, true)
  assert.equal(admin.tables.staff_members.length, 1)
  assert.equal(admin.tables.curriculum_subjects.length, 1)
  assert.equal(admin.tables.curriculum_plans.length, 1)
  assert.equal(userDb.tables.school_classes.length, 2)
  assertScoped(admin)
  assertScoped(userDb)
})

test('setup_school_suite falls back to founder as lead guide and default cohorts', async () => {
  const { admin, userDb, ctx } = suiteSetup()
  const res = await setupSchoolSuiteTool.run({}, ctx)
  assert.equal(res.ok, true)
  assert.equal(admin.tables.staff_members.length, 1)
  assert.equal(admin.tables.staff_members[0].user_id, 'u1')
  assert.equal(admin.tables.staff_members[0].name, 'Fran Founder')
  assert.deepEqual(userDb.tables.school_classes.map((c) => c.name), ['Primary Studio', 'Elementary Studio'])
  assertScoped(admin)
})

test('setup_school_suite refuses before any write when the classes context is another school or unavailable', async () => {
  for (const [context, status] of [
    [{ db: fakeAdmin(), schoolId: 'school-2', setupClassCount: 1 }, 403],
    [{ error: 'Sign in to manage classes.', status: 401 }, 401],
  ]) {
    const { admin, ctx } = suiteSetup()
    classesContext = context
    const res = await setupSchoolSuiteTool.run({ schoolName: 'Oak', cohorts: ['A'] }, ctx)
    assert.equal(res.ok, false)
    assert.equal(res.status, status)
    assert.equal(admin.log.length, 0, 'nothing is written when cohorts cannot be created')
  }
})

test('setup_school_suite maps a class save error and stops', async () => {
  const { ctx } = suiteSetup()
  const failing = fakeAdmin({}, { rejectWrites: ['school_classes'] })
  classesContext = { db: failing, schoolId: 'school-1', setupClassCount: 1 }
  const res = await setupSchoolSuiteTool.run({ cohorts: ['A', 'B'] }, ctx)
  assert.equal(res.ok, false)
  assert.equal(res.status, 403)
  assert.match(res.error, /school owner/)
  assert.equal(failing.log.filter((e) => e.op === 'insert').length, 1, 'stops at the first failure')
})

test('no copilot tool writes school_classes through ctx.admin (the trigger needs auth.uid())', async () => {
  const { readdirSync, readFileSync } = await import('node:fs')
  const toolsDir = file('src/lib/copilot/registry/tools')
  const offenders = []
  for (const f of readdirSync(toolsDir).filter((n) => n.endsWith('.ts'))) {
    const src = readFileSync(`${toolsDir}/${f}`, 'utf8')
    // Any `<receiver>.from('school_classes')` chain; it is a violation when the receiver is the
    // service-role client and the chain (up to the next .from( call) writes.
    const re = /([\w.]+)\s*\.from\(\s*['"]school_classes['"]\s*\)(?=((?:(?!\.from\()[\s\S])*))/g
    for (const m of src.matchAll(re)) {
      const chain = m[2].slice(0, 600)
      if (/(^|\.)admin$/.test(m[1]) && /\.(insert|update|upsert|delete)\(/.test(chain)) offenders.push(`${f}: ${m[1]}.from('school_classes')`)
    }
    assert.ok(!/\.rpc\(\s*['"][^'"]*class[^'"]*['"]/.test(src), `${f} calls a class rpc`)
  }
  assert.deepEqual(offenders, [])
})

test('setup_school_suite run rejects hostile payloads without writing', async () => {
  for (const bad of [
    { leadTeacherEmail: 'bad@@x' },
    { leadTeacherEmail: 'a b@x.com' },
    { cohorts: Array(100).fill('x') },
    { cohorts: [123] },
    { cohorts: [{ name: 'x'.repeat(500) }] },
    { monthlyTuition: -1 },
    { monthlyTuition: '900' },
    { monthlyTuition: Infinity },
    { schoolName: 7 },
    { philosophy: 'p'.repeat(1000) },
  ]) {
    const admin = fakeAdmin()
    const res = await setupSchoolSuiteTool.run(bad, makeCtx(admin))
    assert.equal(res.ok, false, JSON.stringify(bad).slice(0, 50))
    assert.equal(res.status, 400)
    assert.equal(admin.log.length, 0)
  }
})
