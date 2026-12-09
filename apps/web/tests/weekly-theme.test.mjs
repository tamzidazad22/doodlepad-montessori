import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const src = (p) => readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')
const calendar = loadTypescript(file('src/lib/week-calendar.ts'))
const wt = loadTypescript(file('src/lib/weekly-theme.ts'), { '@/lib/week-calendar': calendar })
const access = loadTypescript(file('src/lib/weekly-theme-access.ts'), {
  '@/lib/weekly-theme': wt,
  '@/lib/week-calendar': calendar,
})

const SCHOOL = '11111111-1111-4111-8111-111111111111'
const C1 = '22222222-2222-4222-8222-222222222221'
const C2 = '22222222-2222-4222-8222-222222222222'
const base = { week_start: '2026-11-16', question: 'How energy shapes power', summary: '', subject_focus: [] }
const theme = (over = {}) => ({
  id: 'a',
  school_id: SCHOOL,
  class_id: null,
  week_start: '2026-11-16',
  question: 'Q',
  summary: '',
  subject_focus: [],
  updated_at: '2026-11-15T00:00:00Z',
  version: 1,
  ...over,
})

// ---- validateThemeInput --------------------------------------------------------------------
test('question boundaries: 1, 200 ok; empty, blank, 201 rejected', () => {
  assert.equal(wt.validateThemeInput({ ...base, question: 'x' }).ok, true)
  assert.equal(wt.validateThemeInput({ ...base, question: 'x'.repeat(200) }).ok, true)
  for (const question of ['', '   ', 'x'.repeat(201), 5, null, undefined])
    assert.equal(wt.validateThemeInput({ ...base, question }).ok, false, String(question))
})

test('question is trimmed and collapsed to one line', () => {
  const r = wt.validateThemeInput({ ...base, question: '  How   energy\n shapes power ' })
  assert.equal(r.value.question, 'How energy shapes power')
  assert.equal(wt.validateThemeInput({ ...base, question: ` ${'x'.repeat(200)} ` }).ok, true)
})

test('summary boundaries and type', () => {
  assert.equal(wt.validateThemeInput({ ...base, summary: 'x'.repeat(1500) }).ok, true)
  assert.equal(wt.validateThemeInput({ ...base, summary: 'x'.repeat(1501) }).ok, false)
  assert.equal(wt.validateThemeInput({ ...base, summary: 7 }).ok, false)
  assert.equal(wt.validateThemeInput({ ...base, summary: undefined }).value.summary, '')
  assert.equal(wt.validateThemeInput({ ...base, summary: null }).value.summary, '')
  assert.equal(wt.validateThemeInput({ ...base, summary: '  hi  ' }).value.summary, 'hi')
})

const items = (n) => Array.from({ length: n }, (_, i) => ({ subject: `Subject ${i}`, focus: 'f' }))
test('focus items: 8 ok, 9 rejected, not-an-array rejected', () => {
  assert.equal(wt.validateThemeInput({ ...base, subject_focus: items(8) }).ok, true)
  assert.equal(wt.validateThemeInput({ ...base, subject_focus: items(9) }).ok, false)
  assert.equal(wt.validateThemeInput({ ...base, subject_focus: 'math' }).ok, false)
  assert.equal(wt.validateThemeInput({ ...base, subject_focus: {} }).ok, false)
  assert.deepEqual(wt.validateThemeInput({ ...base }).value.subject_focus, [])
})

test('focus item rules: subject 1-60, focus <=300 (empty ok), strings only', () => {
  const ok = (i) => wt.validateThemeInput({ ...base, subject_focus: [i] }).ok
  assert.equal(ok({ subject: 'x'.repeat(60), focus: 'y'.repeat(300) }), true)
  assert.equal(ok({ subject: 'x'.repeat(61), focus: '' }), false)
  assert.equal(ok({ subject: 'x', focus: 'y'.repeat(301) }), false)
  assert.equal(ok({ subject: '  ', focus: 'f' }), false)
  assert.equal(ok({ subject: 'Math', focus: '' }), true)
  assert.equal(ok({ subject: 'Math' }), true) // focus is optional
  assert.equal(ok({ subject: 4, focus: 'f' }), false)
  assert.equal(ok(null), false)
  assert.equal(ok('Math'), false)
  assert.equal(ok([]), false)
})

test('duplicate subjects differing by case or spacing are rejected', () => {
  const r = (a, b) =>
    wt.validateThemeInput({ ...base, subject_focus: [{ subject: a, focus: '' }, { subject: b, focus: '' }] }).ok
  assert.equal(r('Math', 'math'), false)
  assert.equal(r('Social Studies', 'SOCIAL   studies'), false)
  assert.equal(r(' Math', 'Math '), false)
  assert.equal(r('Math', 'Maths'), true)
})

test('focus items are trimmed in the output', () => {
  const r = wt.validateThemeInput({ ...base, subject_focus: [{ subject: ' Science ', focus: ' circuits ' }] })
  assert.deepEqual(r.value.subject_focus, [{ subject: 'Science', focus: 'circuits' }])
})

test('bad dates are rejected', () => {
  for (const week_start of ['', 'x', '2026-13-01', '2026-02-30', '2026-2-3', '26-11-16', '2026-11-16T00:00:00Z', 20261116, null, undefined, '1999-12-27', '2101-01-04'])
    assert.equal(wt.validateThemeInput({ ...base, week_start }).ok, false, String(week_start))
  assert.equal(wt.validateThemeInput({ ...base, week_start: '2028-02-29' }).ok, true) // leap day
  assert.equal(wt.validateThemeInput({ ...base, week_start: '2027-02-29' }).ok, false)
})

test('non-object input is rejected', () => {
  for (const v of [null, undefined, 'x', 5, [], true]) assert.equal(wt.validateThemeInput(v).ok, false)
})

test('week_start is normalised to Monday for every weekday', () => {
  const days = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22']
  for (const d of days) assert.equal(wt.validateThemeInput({ ...base, week_start: d }).value.week_start, '2026-11-16', d)
  assert.equal(wt.validateThemeInput({ ...base, week_start: '2026-11-23' }).value.week_start, '2026-11-23')
})

test('week_start normalisation across the year end', () => {
  assert.equal(wt.validateThemeInput({ ...base, week_start: '2027-01-01' }).value.week_start, '2026-12-28')
  assert.equal(wt.validateThemeInput({ ...base, week_start: '2026-12-31' }).value.week_start, '2026-12-28')
  assert.equal(wt.validateThemeInput({ ...base, week_start: '2027-01-04' }).value.week_start, '2027-01-04')
})

test('errors list every problem', () => {
  const r = wt.validateThemeInput({ week_start: 'x', question: '', summary: 3 })
  assert.equal(r.ok, false)
  assert.ok(r.errors.length >= 3)
})

// ---- week helpers --------------------------------------------------------------------------
test('weekStartFor: every weekday maps to its Monday (Mon 2026-11-16 .. Sun 2026-11-22)', () => {
  for (let i = 0; i < 7; i++) {
    const d = new Date(Date.UTC(2026, 10, 16 + i)).toISOString().slice(0, 10)
    assert.equal(wt.weekStartFor(d), '2026-11-16', d)
  }
  assert.equal(wt.weekStartFor('2026-11-23'), '2026-11-23')
})

test('weekStartFor agrees with the shared mondayOf for a whole year', () => {
  for (let i = 0; i < 366; i++) {
    const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)
    assert.equal(wt.weekStartFor(d), calendar.mondayOf(d), d)
  }
})

test('weekStartFor crosses month and year boundaries', () => {
  assert.equal(wt.weekStartFor('2026-12-31'), '2026-12-28') // Thursday
  assert.equal(wt.weekStartFor('2027-01-01'), '2026-12-28') // Friday, new year, old week
  assert.equal(wt.weekStartFor('2027-01-03'), '2026-12-28') // Sunday
  assert.equal(wt.weekStartFor('2027-01-04'), '2027-01-04')
  assert.equal(wt.weekStartFor('2026-03-01'), '2026-02-23') // Sunday over month end
  assert.equal(wt.weekStartFor('2028-03-01'), '2028-02-28') // leap year
})

test('weekStartFor handles invalid input and other week starts', () => {
  for (const v of ['', 'nope', '2026-02-30', null, undefined, 5, new Date('x')]) assert.equal(wt.weekStartFor(v), null, String(v))
  assert.equal(wt.weekStartFor('2026-11-18', 0), '2026-11-15') // Sunday-start
  assert.equal(wt.weekStartFor('2026-11-15', 0), '2026-11-15')
  assert.equal(wt.weekStartFor('2026-11-18', 7), null)
  assert.equal(wt.weekStartFor('2026-11-18', 1.5), null)
})

test('weekStartFor reads a Date in the given time zone (DST safe)', () => {
  // 2026-03-08 is the US spring-forward Sunday; 04:30Z is still Saturday evening in New York.
  assert.equal(wt.weekStartFor(new Date('2026-03-08T04:30:00Z'), 1, 'America/New_York'), '2026-03-02')
  assert.equal(wt.weekStartFor(new Date('2026-03-08T12:00:00Z'), 1, 'America/New_York'), '2026-03-02')
  assert.equal(wt.weekStartFor(new Date('2026-03-09T05:00:00Z'), 1, 'America/New_York'), '2026-03-09')
  // Same instant is already Monday in Auckland.
  assert.equal(wt.weekStartFor(new Date('2026-11-22T12:00:00Z'), 1, 'Pacific/Auckland'), '2026-11-23')
  assert.equal(wt.weekStartFor(new Date('2026-11-22T12:00:00Z'), 1, 'UTC'), '2026-11-16')
  assert.equal(wt.weekStartFor('2026-11-01'), '2026-10-26') // fall-back weekend
})

test('nextWeekStart steps whole weeks', () => {
  assert.equal(wt.nextWeekStart('2026-11-18'), '2026-11-23')
  assert.equal(wt.nextWeekStart('2026-12-28'), '2027-01-04')
  assert.equal(wt.nextWeekStart('2026-11-18', 2), '2026-11-30')
  assert.equal(wt.nextWeekStart('2026-11-18', -1), '2026-11-09')
  assert.equal(wt.nextWeekStart('2026-11-18', 0), '2026-11-16')
  assert.equal(wt.nextWeekStart('bad'), null)
  assert.equal(wt.nextWeekStart('2026-11-18', 1.5), null)
  assert.equal(wt.nextWeekStart('2026-03-02'), '2026-03-09') // across US DST change
})

// ---- themeForDate / themesForRange ---------------------------------------------------------
test('themeForDate: class theme beats school-wide; school-wide is the fallback', () => {
  const wide = theme({ id: 'wide' })
  const own = theme({ id: 'own', class_id: C1 })
  const other = theme({ id: 'other', class_id: C2 })
  const all = [wide, other, own]
  assert.equal(wt.themeForDate(all, '2026-11-18', { classId: C1 }).id, 'own')
  assert.equal(wt.themeForDate(all, '2026-11-18', { classId: C2 }).id, 'other')
  assert.equal(wt.themeForDate([wide, other], '2026-11-18', { classId: C1 }).id, 'wide')
  assert.equal(wt.themeForDate(all, '2026-11-18').id, 'wide')
  assert.equal(wt.themeForDate([own, other], '2026-11-18'), null) // no school-wide, no class asked
  assert.equal(wt.themeForDate(all, '2026-11-18', { classId: null }).id, 'wide')
})

test('themeForDate: week matching, Sunday vs Monday, other weeks', () => {
  const t = theme({ id: 't' })
  assert.equal(wt.themeForDate([t], '2026-11-16').id, 't')
  assert.equal(wt.themeForDate([t], '2026-11-22').id, 't')
  assert.equal(wt.themeForDate([t], '2026-11-23'), null)
  assert.equal(wt.themeForDate([t], '2026-11-15'), null)
  assert.equal(wt.themeForDate([theme({ id: 'y', week_start: '2026-12-28' })], '2027-01-02').id, 'y')
})

test('themeForDate: none, empty, invalid inputs', () => {
  assert.equal(wt.themeForDate([], '2026-11-18'), null)
  assert.equal(wt.themeForDate(null, '2026-11-18'), null)
  assert.equal(wt.themeForDate(undefined, '2026-11-18'), null)
  assert.equal(wt.themeForDate([theme()], 'garbage'), null)
  assert.equal(wt.themeForDate([theme()], new Date('x')), null)
  assert.equal(wt.themeForDate([theme()], '2026-11-18', { classId: 'unknown' }).id, 'a')
})

test('themeForDate: duplicates resolve deterministically regardless of input order', () => {
  const a = theme({ id: 'a', updated_at: '2026-11-10T00:00:00Z', version: 1 })
  const b = theme({ id: 'b', updated_at: '2026-11-12T00:00:00Z', version: 1 })
  const c = theme({ id: 'c', updated_at: '2026-11-12T00:00:00Z', version: 3 })
  const d = theme({ id: 'd', updated_at: '2026-11-12T00:00:00Z', version: 3 })
  for (const order of [[a, b, c, d], [d, c, b, a], [b, d, a, c]]) assert.equal(wt.themeForDate(order, '2026-11-18').id, 'c')
})

test('themeForDate tolerates a non-Monday stored week_start', () => {
  assert.equal(wt.themeForDate([theme({ week_start: '2026-11-18' })], '2026-11-20').id, 'a')
})

test('themesForRange: overlap, order, invalid and duplicate handling', () => {
  const w1 = theme({ id: 'w1', week_start: '2026-11-09' })
  const w2 = theme({ id: 'w2', week_start: '2026-11-16' })
  const c2 = theme({ id: 'c2', week_start: '2026-11-16', class_id: C1 })
  const w3 = theme({ id: 'w3', week_start: '2026-11-23' })
  const all = [w3, c2, w2, w1]
  const ids = (list) => list.map((t) => t.id)
  assert.deepEqual(ids(wt.themesForRange(all, '2026-11-16', '2026-11-22')), ['w2', 'c2'])
  assert.deepEqual(ids(wt.themesForRange(all, '2026-11-15', '2026-11-16')), ['w1', 'w2', 'c2']) // Sunday of w1's week
  assert.deepEqual(ids(wt.themesForRange(all, '2026-11-01', '2026-12-31')), ['w1', 'w2', 'c2', 'w3'])
  assert.deepEqual(ids(wt.themesForRange(all, '2026-11-22', '2026-11-22')), ['w2', 'c2'])
  assert.deepEqual(wt.themesForRange(all, '2026-10-01', '2026-10-31'), [])
  assert.deepEqual(wt.themesForRange(all, '2026-11-22', '2026-11-16'), [])
  assert.deepEqual(wt.themesForRange(all, 'bad', '2026-11-16'), [])
  assert.deepEqual(wt.themesForRange(null, '2026-11-16', '2026-11-22'), [])
  assert.deepEqual(ids(wt.themesForRange([w2, w2], '2026-11-16', '2026-11-22')), ['w2'])
})

// ---- subjectFocusFor / themeSummaryLine ----------------------------------------------------
test('subjectFocusFor matches case-insensitively and returns null otherwise', () => {
  const t = theme({ subject_focus: [{ subject: 'Math', focus: 'Rates of change' }, { subject: 'Science', focus: '  ' }] })
  assert.equal(wt.subjectFocusFor(t, 'math'), 'Rates of change')
  assert.equal(wt.subjectFocusFor(t, ' MATH '), 'Rates of change')
  assert.equal(wt.subjectFocusFor(t, 'Science'), null)
  assert.equal(wt.subjectFocusFor(t, 'ELA'), null)
  assert.equal(wt.subjectFocusFor(t, ''), null)
  assert.equal(wt.subjectFocusFor(null, 'Math'), null)
  assert.equal(wt.subjectFocusFor(theme({ subject_focus: null }), 'Math'), null)
})

test('themeSummaryLine: question, optional first sentence', () => {
  assert.equal(wt.themeSummaryLine(null), '')
  assert.equal(wt.themeSummaryLine(theme({ question: '' })), '')
  assert.equal(wt.themeSummaryLine(theme({ question: 'How energy shapes power', summary: '' })), 'How energy shapes power')
  assert.equal(
    wt.themeSummaryLine(theme({ question: 'How energy shapes power', summary: 'We trace power from sun to socket. Then we build circuits.' })),
    'How energy shapes power: We trace power from sun to socket.',
  )
  assert.equal(
    wt.themeSummaryLine(theme({ question: 'Where does power come from?', summary: 'Look at wind and water.\nMore later.' })),
    'Where does power come from? Look at wind and water.',
  )
  assert.equal(wt.themeSummaryLine(theme({ question: 'Q', summary: 'No full stop here' })), 'Q: No full stop here')
  assert.equal(wt.themeSummaryLine(theme({ question: 'Q', summary: 'Version 2.5 is out. Next.' })), 'Q: Version 2.5 is out.')
  const long = wt.themeSummaryLine(theme({ question: 'Q', summary: 'x'.repeat(500) }))
  assert.ok(long.length <= 'Q: '.length + 160)
  assert.ok(long.endsWith('…'))
})

test('weeklyThemesEnabled prefers the weekly themes submodule and falls back to legacy curriculum', () => {
  assert.equal(wt.weeklyThemesEnabled({ curriculum: true, 'curriculum.weekly_themes': false }), false)
  assert.equal(wt.weeklyThemesEnabled({ curriculum: false, 'curriculum.weekly_themes': true }), true)
  assert.equal(wt.weeklyThemesEnabled({ curriculum: true }), true)
  assert.equal(wt.weeklyThemesEnabled({ curriculum: false }), false)
  assert.equal(wt.weeklyThemesEnabled({ gradebook: true }), false)
  assert.equal(wt.weeklyThemesEnabled(null), false)
  assert.equal(wt.weeklyThemesEnabled(undefined), false)
})

// ---- access matrix -------------------------------------------------------------------------
const on = { curriculum: true }
const ctx = (role, classes = [{ id: C1 }], moduleVisibility = on) => ({ role, moduleVisibility, classes })
const status = (r) => (r.ok ? 200 : r.status)

test('authorizeThemeAccess: roles and module gate', () => {
  assert.equal(access.authorizeThemeAccess(ctx('operator')).ok, true)
  assert.equal(access.authorizeThemeAccess(ctx('teacher_guide')).ok, true)
  for (const role of ['student', 'parent', 'super_admin', '', undefined])
    assert.equal(status(access.authorizeThemeAccess(ctx(role))), 403, String(role))
  assert.equal(status(access.authorizeThemeAccess(ctx('operator', [], { curriculum: false }))), 403)
  assert.equal(status(access.authorizeThemeAccess(ctx('teacher_guide', [], {}))), 403)
  assert.equal(status(access.authorizeThemeAccess(ctx('operator', [], null))), 403)
})

test('canManageTheme matrix', () => {
  const op = ctx('operator', [{ id: C1 }, { id: C2 }])
  const teacher = ctx('teacher_guide', [{ id: C1 }])
  assert.equal(status(access.canManageTheme(op, { class_id: null })), 200) // operator school-wide
  assert.equal(status(access.canManageTheme(op, { class_id: C2 })), 200)
  assert.equal(status(access.canManageTheme(op, { class_id: '33333333-3333-4333-8333-333333333333' })), 404) // other school's class
  assert.equal(status(access.canManageTheme(teacher, { class_id: null })), 403) // teacher school-wide
  assert.equal(status(access.canManageTheme(teacher, { class_id: C1 })), 200) // own class
  assert.equal(status(access.canManageTheme(teacher, { class_id: C2 })), 403) // other class
  for (const role of ['student', 'parent']) {
    assert.equal(status(access.canManageTheme(ctx(role), { class_id: null })), 403)
    assert.equal(status(access.canManageTheme(ctx(role), { class_id: C1 })), 403)
  }
  assert.equal(status(access.canManageTheme(ctx('operator', [{ id: C1 }], { curriculum: false }), { class_id: null })), 403) // module off
  assert.equal(status(access.canManageTheme(ctx('teacher_guide', [{ id: C1 }], {}), { class_id: C1 })), 403)
  assert.equal(status(access.canManageTheme(teacher, { class_id: 'not-an-id' })), 400)
})

test('authorizeThemeRead scopes teachers to school-wide plus their classes', () => {
  const op = access.authorizeThemeRead(ctx('operator'))
  assert.equal(op.ok, true)
  assert.equal(op.classIds, null)
  assert.deepEqual(access.authorizeThemeRead(ctx('teacher_guide', [{ id: C1 }])).classIds, [C1])
  assert.deepEqual(access.authorizeThemeRead(ctx('teacher_guide', [])).classIds, [])
  assert.equal(status(access.authorizeThemeRead(ctx('teacher_guide', [{ id: C1 }]), C2)), 403)
  assert.deepEqual(access.authorizeThemeRead(ctx('teacher_guide', [{ id: C1 }]), C1).classIds, [C1])
  assert.equal(status(access.authorizeThemeRead(ctx('operator'), C2)), 404)
  assert.equal(status(access.authorizeThemeRead(ctx('student'))), 403)
  assert.equal(status(access.authorizeThemeRead(ctx('parent'))), 403)
  assert.equal(status(access.authorizeThemeRead(ctx('operator', [], {}))), 403)
})

test('parseThemeListQuery', () => {
  const q = (o) => access.parseThemeListQuery({ get: (k) => (k in o ? o[k] : null) })
  assert.deepEqual(q({ from: '2026-11-01', to: '2026-11-30' }).value, { from: '2026-11-01', to: '2026-11-30' })
  assert.equal(q({ from: '2026-11-01', to: '2026-11-30', classId: C1 }).value.classId, C1)
  assert.equal(q({ from: '2026-11-01', to: '2026-11-30', classId: '' }).value.classId, undefined)
  for (const o of [
    {},
    { from: '2026-11-01' },
    { from: 'x', to: '2026-11-30' },
    { from: '2026-12-01', to: '2026-11-30' },
    { from: '2026-01-01', to: '2028-01-01' },
    { from: '2026-11-01', to: '2026-11-30', classId: 'bad' },
  ])
    assert.equal(q(o).status, 400, JSON.stringify(o))
  assert.equal(q({ from: '2026-01-01', to: '2027-02-05' }).ok, true) // 400 days
  assert.equal(q({ from: '2026-01-01', to: '2027-02-06' }).ok, false)
})

test('parseThemeRequest: create, update, school-wide, and ignored school_id', () => {
  const body = {
    weekStart: '2026-11-18',
    question: ' How energy shapes power ',
    summary: 's',
    subjectFocus: [{ subject: 'Math', focus: 'rates' }],
  }
  const created = access.parseThemeRequest(body)
  assert.equal(created.ok, true)
  assert.deepEqual(created.value, {
    classId: null,
    version: 0,
    input: { week_start: '2026-11-16', question: 'How energy shapes power', summary: 's', description_html: '', thumbnail_path: null, attachments: [], subject_focus: [{ subject: 'Math', focus: 'rates' }] },
  })
  const forClass = access.parseThemeRequest({ ...body, classId: C1, version: 3, school_id: 'evil', schoolId: 'evil' })
  assert.equal(forClass.value.classId, C1)
  assert.equal(forClass.value.version, 3)
  assert.equal(JSON.stringify(forClass).includes('evil'), false)
  assert.equal(access.parseThemeRequest({ ...body, classId: '' }).value.classId, null)
  assert.equal(access.parseThemeRequest({ ...body, classId: 'nope' }).status, 422)
  for (const version of [-1, 1.5, '2', NaN]) assert.equal(access.parseThemeRequest({ ...body, version }).status, 409, String(version))
  assert.equal(access.parseThemeRequest({ ...body, question: '' }).status, 422)
  assert.equal(access.parseThemeRequest({ ...body, weekStart: 'x' }).status, 422)
  assert.equal(access.parseThemeRequest(null).status, 422)
  assert.equal(access.parseThemeRequest([]).status, 422)
})

// ---- source wiring -------------------------------------------------------------------------
test('server module: server-only, admin client, limits, graceful degrade', () => {
  const s = src('src/lib/weekly-theme-server.ts')
  assert.match(s, /^import 'server-only'/)
  assert.match(s, /createAdminClient/)
  assert.match(s, /\.limit\(ROW_LIMIT\)/)
  assert.match(s, /rpc\('save_weekly_theme'/)
  assert.match(s, /42P01/)
  assert.match(s, /PGRST205/)
  assert.match(s, /warnMissingOnce/)
  assert.match(s, /export async function loadCurrentTheme/)
  const load = s.slice(s.indexOf('export async function loadCurrentTheme'))
  assert.match(load, /catch \(e\)[\s\S]*return null/)
})

test('server module maps error codes to statuses', () => {
  const s = src('src/lib/weekly-theme-server.ts')
  assert.match(s, /code === '42501'[^\n]*status: 403/)
  assert.match(s, /isVersionConflictCode\(code\)[^\n]*status: 409/)
  assert.match(s, /code === '23505'[^\n]*status: 409/)
  assert.match(s, /code === '23514'[^\n]*status: 422/)
})

test('every weekly_themes query is school scoped', () => {
  const s = src('src/lib/weekly-theme-server.ts')
  const parts = s.split(".from('weekly_themes')").slice(1)
  assert.equal(parts.length, 4) // list, get, delete, current
  for (const p of parts) assert.match(p.slice(0, 260), /\.eq\('school_id', schoolId\)/)
})

test('route: imports helpers and never reads the school from the request', () => {
  const r = src('src/app/api/weekly-themes/route.ts')
  assert.match(r, /from '@\/lib\/weekly-theme-access'/)
  assert.match(r, /canManageTheme/)
  assert.match(r, /parseThemeRequest/)
  assert.match(r, /export async function GET/)
  assert.match(r, /export async function POST/)
  assert.match(r, /export async function DELETE/)
  assert.doesNotMatch(r, /school_id|schoolId\s*[:=]\s*(body|req)/)
  assert.doesNotMatch(r, /searchParams\.get\('school/)
  assert.match(r, /c\.ctx\.schoolId/)
  const plumbing = src('src/lib/weekly-theme-route.ts')
  assert.match(plumbing, /^import 'server-only'/)
  assert.match(plumbing, /workflowAccess\(\)/)
  assert.match(plumbing, /module_visibility/)
  assert.match(plumbing, /schoolIds\[0\]/)
  assert.doesNotMatch(plumbing, /req\.(json|nextUrl|headers)/)
})

test('pure modules carry no server code and reuse the shared week helper', () => {
  for (const p of ['src/lib/weekly-theme.ts', 'src/lib/weekly-theme-access.ts']) {
    assert.doesNotMatch(src(p), /^import .*(server-only|supabase|next\/server)/m)
  }
  assert.match(src('src/lib/weekly-theme.ts'), /mondayOf/)
})

test('migration file is present', () => {
  assert.ok(existsSync(file('../../supabase/migrations/20261206_weekly_themes.sql')))
})
