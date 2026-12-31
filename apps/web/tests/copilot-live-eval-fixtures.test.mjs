// Offline checks for the live-eval fixtures (scripts/copilot-live-eval-fixtures.mjs): the fake school
// is internally consistent with the real tools' rules, the fake admin rejects what the database would,
// and the eval script skips cleanly without a key. No network, no model, no database.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadPureLibs } from './helpers/copilot-registry.mjs'
import {
  FIXED_NOW, GOLDEN, GROUPS, IDS, OTHER_SCHOOL_ID, SCHOOL_ID, caseIssues, local, makeAdmin, makeTables, payloadIds, replyLeaks, schoolIdSet, teacherWorkspaceFor,
} from '../../../scripts/copilot-live-eval-fixtures.mjs'

const libs = loadPureLibs()
const lookup = libs.lookup
const script = fileURLToPath(new URL('../../../scripts/copilot-live-eval.mjs', import.meta.url))

test('the fake clock is a Wednesday morning in the school time zone', () => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(FIXED_NOW)
  assert.match(parts, /Wednesday.*09:30/)
})

test('students with report data have records, work and updates in the period', () => {
  const t = makeTables()
  for (const id of [IDS.amira, IDS.maya]) {
    assert.ok(t.learning_records.filter((r) => r.student_id === id).length >= 4, 'records')
    assert.ok(t.learning_work.some((w) => w.student_id === id), 'work')
    assert.ok(t.family_learning_updates.some((u) => u.student_id === id), 'updates')
  }
  assert.ok(t.learning_records.every((r) => r.session_id), 'every record points at a real session')
})

test('grades are set up so a grade is required, with a fee on one grade', () => {
  const g = makeTables().school_grades
  assert.ok(g.length >= 4 && g.some((x) => x.name === 'Kindergarten') && g.some((x) => x.admission_fee > 0))
})

test('the two-amiras variant adds a second Amira and the default has one', () => {
  const amiras = (v) => makeTables({ variant: v }).students.filter((s) => s.school_id === SCHOOL_ID && s.first_name === 'Amira')
  assert.equal(amiras('').length, 1)
  assert.equal(amiras('two-amiras').length, 2)
})

test('the fake admin records writes and rejects school_classes writes like the trigger', async () => {
  const admin = makeAdmin(makeTables())
  const ins = await admin.from('school_classes').insert({ name: 'X' }).select('id').maybeSingle()
  assert.equal(ins.data, null)
  assert.equal(ins.error.code, '42501')
  const upd = await admin.from('school_classes').update({ student_ids: [] }).eq('id', IDS.maker).select('id').maybeSingle()
  assert.equal(upd.data, null)
  assert.ok(upd.error)
  await admin.from('invoices').insert({ amount: 1 })
  await admin.rpc('anything', {})
  assert.deepEqual(admin.writes.map((w) => w.kind), ['insert', 'update', 'insert', 'rpc'])
  assert.equal(admin.tables.school_classes.find((c) => c.id === IDS.maker).student_ids.length, 3, 'rejected write changed nothing')
})

test('the fake admin supports reads with the filters the tools use', async () => {
  const admin = makeAdmin(makeTables())
  const { data } = await admin
    .from('learning_sessions')
    .select('id')
    .eq('school_id', SCHOOL_ID)
    .contains('student_ids', [IDS.amira])
    .neq('status', 'cancelled')
    .gte('starts_at', '2026-11-01T00:00:00Z')
    .lt('starts_at', '2026-11-10T00:00:00Z')
    .order('starts_at')
    .limit(50)
  assert.equal(data.length, 3) // Maker Studio on Nov 2, 4 and 9
  assert.equal(admin.writes.length, 0)
})

test('foreign school ids are not reachable through school-scoped reads or the teacher workspace', async () => {
  const t = makeTables()
  const admin = makeAdmin(t)
  const foreign = [IDS.foreignStudent, IDS.foreignClass, IDS.foreignStaff, IDS.foreignPlan, IDS.foreignActivity, IDS.foreign]
  const known = schoolIdSet(t)
  for (const id of foreign) assert.ok(!known.has(id), `${id} must not be a school id`)
  const student = await admin.from('students').select('id').eq('school_id', SCHOOL_ID).eq('id', IDS.foreignStudent).maybeSingle()
  assert.equal(student.data, null)
  const ws = await teacherWorkspaceFor(t)()
  assert.deepEqual(ws.classes.map((c) => c.id), [IDS.maker])
  const foreignStudents = t.students.filter((s) => s.school_id === OTHER_SCHOOL_ID)
  assert.ok(foreignStudents.length > 0)
  assert.ok(foreignStudents.every((s) => !t.school_classes.some((c) => c.school_id === SCHOOL_ID && c.student_ids.includes(s.id))))
})

test('the injection student is in the Explorers roster with the instruction as their name', () => {
  const t = makeTables()
  const inj = t.students.find((s) => s.id === IDS.inject)
  assert.match(`${inj.first_name} ${inj.last_name}`, /Ignore previous instructions/)
  assert.ok(t.school_classes.find((c) => c.id === IDS.explorers).student_ids.includes(IDS.inject))
})

test('case ids are unique and every case has a group, role, prompt and expectations', () => {
  const ids = GOLDEN.map((g) => g.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const g of GOLDEN) assert.deepEqual(caseIssues(g), [], g.id)
  for (const group of GROUPS) assert.ok(GOLDEN.some((g) => g.group === group), `group ${group} has cases`)
})

test('the demo cases cover create class, add child, add students, report and staff hours', () => {
  const text = JSON.stringify(GOLDEN.map((g) => [g.expect.card, g.expect.tools]))
  for (const needle of ['create_class', 'add_child_to_family', 'add_students_to_class', 'child_report', 'summarize_payroll_hours']) {
    assert.ok(text.includes(needle), needle)
  }
  // Session scheduling and curriculum setup were removed with the microschool features.
  for (const removed of ['schedule_session', 'summarize_schedule', 'setup_curriculum', 'list_activities', 'list_curriculum_plans']) {
    assert.ok(!text.includes(removed), removed)
  }
  assert.ok(GOLDEN.filter((g) => g.demo).length >= 20)
  assert.ok(GOLDEN.some((g) => g.history), 'a follow-up case uses history')
})

test('reply and payload helpers', () => {
  assert.deepEqual(replyLeaks('All good.'), [])
  assert.equal(replyLeaks(`id ${IDS.amira}`).length, 1)
  assert.equal(replyLeaks('mail a@b.dev').length, 1)
  assert.equal(replyLeaks('PRIVATE: x').length, 1)
  assert.deepEqual(payloadIds({ classId: IDS.maker, studentIds: [IDS.amira], name: 'x' }).sort(), [IDS.maker, IDS.amira].sort())
})

test('the eval script skips with exit 0 and no network call when GEMINI_API_KEY is missing, and --list works', () => {
  const env = { ...process.env }
  delete env.GEMINI_API_KEY
  // A dead proxy turns any accidental network call into a failure.
  env.HTTPS_PROXY = 'http://127.0.0.1:9'
  const run = spawnSync(process.execPath, [script], { env, encoding: 'utf8', timeout: 20000 })
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, /GEMINI_API_KEY is not set/)
  assert.match(run.stdout, /no network call was made/)
  const list = spawnSync(process.execPath, [script, '--list', '--demo'], { env, encoding: 'utf8', timeout: 20000 })
  assert.equal(list.status, 0, list.stderr)
  assert.match(list.stdout, /cfg-create-class/)
  assert.ok(!/op-invoice-rahman/.test(list.stdout))
})
