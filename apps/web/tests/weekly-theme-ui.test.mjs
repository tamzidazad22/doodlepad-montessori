import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const src = (p) => readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')
const calendar = loadTypescript(file('src/lib/week-calendar.ts'))
const wt = loadTypescript(file('src/lib/weekly-theme.ts'), { '@/lib/week-calendar': calendar })
const view = loadTypescript(file('src/lib/weekly-theme-view.ts'), { '@/lib/week-calendar': calendar, '@/lib/weekly-theme': wt })
const roles = loadTypescript(file('src/lib/auth/roles.ts'))
const guard = loadTypescript(file('src/lib/auth/route-guard.ts'), { './roles': roles })
const nav = loadTypescript(file('src/lib/navigation.ts'), { './auth/roles': roles })

const C1 = '22222222-2222-4222-8222-222222222221'
const C2 = '22222222-2222-4222-8222-222222222222'
const theme = (over = {}) => ({
  id: 't1', school_id: 's', class_id: null, week_start: '2026-11-16', question: 'How energy shapes power',
  summary: 'We explore energy.', subject_focus: [{ subject: 'Science', focus: 'Forms of energy' }], version: 1, ...over,
})

// ---- view model -----------------------------------------------------------------------------

test('weekRangeLabel shows Monday to Sunday and handles month and year ends', () => {
  assert.equal(view.weekRangeLabel('2026-11-23'), 'Mon 23 Nov – Sun 29 Nov')
  assert.equal(view.weekRangeLabel('2026-11-26'), 'Mon 23 Nov – Sun 29 Nov')
  assert.equal(view.weekRangeLabel('2026-12-28'), 'Mon 28 Dec – Sun 3 Jan')
  assert.equal(view.weekRangeLabel('2026-12-28', { includeYear: true }), 'Mon 28 Dec – Sun 3 Jan 2027')
  assert.equal(view.weekRangeLabel('nope'), '')
  assert.equal(view.weekRangeLabel(''), '')
})

test('shiftWeek moves by whole weeks and returns Mondays', () => {
  assert.equal(view.shiftWeek('2026-11-18', -1), '2026-11-09')
  assert.equal(view.shiftWeek('2026-11-18', 1), '2026-11-23')
  assert.equal(view.shiftWeek('bad', 1), 'bad')
  assert.equal(view.upcomingWeeks, undefined) // the upcoming weeks rail is gone
  assert.equal(view.weekRows, undefined)
})

test('bannerModel is null without a usable question and cleans the rest', () => {
  for (const t of [null, undefined, {}, theme({ question: '   ' }), theme({ question: 5 })]) assert.equal(view.bannerModel(t), null)
  const m = view.bannerModel(theme({ question: '  How  energy\nshapes power ', subject_focus: [{ subject: ' Math ', focus: ' x ' }, { subject: ' ', focus: 'y' }] }))
  assert.equal(m.question, 'How energy shapes power')
  assert.equal(m.title, "This week's theme")
  assert.deepEqual(m.items, [{ subject: 'Math', focus: 'x' }])
  assert.equal(m.summaryIsLong, false)
  assert.equal(view.bannerModel(theme({ summary: 'Line <b>one</b>' })).descriptionHtml, '<p>Line &lt;b&gt;one&lt;/b&gt;</p>') // legacy plain text is escaped
  assert.equal(view.bannerModel(theme({ description_html: '<p>Hi<script>x()</script></p>' })).descriptionHtml, '<p>Hi</p>')
  assert.equal(view.bannerModel(theme({ summary: 'x'.repeat(181) })).summaryIsLong, true)
  assert.equal(view.bannerModel(theme({ subject_focus: null })).items.length, 0)
})

test('form state round trips a theme: subjects are names only, a legacy summary becomes the description', () => {
  assert.deepEqual(view.formStateFromTheme(null), { question: '', descriptionHtml: '', subjects: [], thumbnail: null, attachments: [] })
  const form = view.formStateFromTheme(theme())
  assert.deepEqual(form.subjects, ['Science'])
  assert.equal(form.descriptionHtml, '<p>We explore energy.</p>')
  const rich = view.formStateFromTheme(theme({ description_html: '<p>Hi</p>', thumbnail_path: 'weekly-themes/s/a/t.png', attachments: [{ name: 'a.pdf', path: 'weekly-themes/s/a/a.pdf', size: 5, type: 'application/pdf' }] }))
  assert.equal(rich.descriptionHtml, '<p>Hi</p>')
  assert.equal(rich.thumbnail.path, 'weekly-themes/s/a/t.png')
  assert.equal(rich.attachments.length, 1)
  const input = view.themeInputFromForm(form, '2026-11-16', theme())
  assert.deepEqual(input.subject_focus, [{ subject: 'Science', focus: 'Forms of energy' }]) // old focus kept
  assert.equal(input.summary, '')
  assert.deepEqual(view.themeInputFromForm({ ...form, subjects: ['Art'] }, '2026-11-16').subject_focus, [{ subject: 'Art', focus: '' }])
})

test('toggleSubject adds, removes case-insensitively, ignores blanks and caps the list', () => {
  assert.deepEqual(view.toggleSubject([], ' Math '), ['Math'])
  assert.deepEqual(view.toggleSubject(['Math'], 'math'), [])
  assert.deepEqual(view.toggleSubject(['Math'], '  '), ['Math'])
  const eight = Array.from({ length: 8 }, (_, i) => `S${i}`)
  assert.deepEqual(view.toggleSubject(eight, 'More'), eight)
})

test('requestBodyFromForm uses the API shape: classId only for classes, version only when saved', () => {
  const form = view.formStateFromTheme(theme({ description_html: '<p>Hi</p>', thumbnail_path: 'weekly-themes/s/a/t.png' }))
  const school = view.requestBodyFromForm(form, { weekStart: '2026-11-16', scope: 'school' })
  assert.equal('classId' in school, false)
  assert.equal('version' in school, false)
  assert.equal(school.weekStart, '2026-11-16')
  assert.equal(school.descriptionHtml, '<p>Hi</p>')
  assert.equal(school.thumbnailPath, 'weekly-themes/s/a/t.png')
  assert.deepEqual(school.attachments, [])
  assert.deepEqual(school.subjectFocus, [{ subject: 'Science', focus: '' }])
  const klass = view.requestBodyFromForm(form, { weekStart: '2026-11-16', scope: C1, version: 3 })
  assert.equal(klass.classId, C1)
  assert.equal(klass.version, 3)
})

test('formError: only the question is required', () => {
  const ok = view.emptyForm()
  assert.match(view.formError(ok, '2026-11-16'), /question/i)
  assert.equal(view.formError({ ...ok, question: 'Q?' }, '2026-11-16'), null)
  assert.match(view.formError({ ...ok, question: ' ' }, '2026-11-16'), /question/i)
  assert.match(view.formError({ ...ok, question: 'x'.repeat(201) }, '2026-11-16'), /200/)
  assert.match(view.formError({ ...ok, question: 'Q', descriptionHtml: '<p>' + 'x'.repeat(20001) + '</p>' }, '2026-11-16'), /20000/)
  assert.match(view.formError({ ...ok, question: 'Q' }, 'bad'), /week/i)
})

test('canEditScope: operators everything, teachers only their classes, nobody else', () => {
  assert.equal(view.canEditScope('operator', 'school', []), true)
  assert.equal(view.canEditScope('operator', C1, []), true)
  assert.equal(view.canEditScope('teacher_guide', 'school', [C1]), false)
  assert.equal(view.canEditScope('teacher_guide', '', [C1]), false)
  assert.equal(view.canEditScope('teacher_guide', C1, [C1]), true)
  assert.equal(view.canEditScope('teacher_guide', C2, [C1]), false)
  for (const role of ['student', 'parent', '', undefined]) assert.equal(view.canEditScope(role, C1, [C1]), false)
})

test('scopeOptions lists school-wide first and marks teachers view only there', () => {
  const classes = [{ id: C1, name: 'Studio A' }, { id: C2, name: 'Studio B' }]
  const op = view.scopeOptions('operator', classes)
  assert.deepEqual(op.map((o) => o.label), ['Whole school', 'Studio A', 'Studio B'])
  assert.ok(op.every((o) => o.editable))
  const teacher = view.scopeOptions('teacher_guide', [classes[0]])
  assert.deepEqual(teacher.map((o) => [o.label, o.editable]), [['Whole school', false], ['Studio A', true]])
})

test('themeForScope never substitutes the school-wide theme for a class', () => {
  const list = [theme(), theme({ id: 't2', class_id: C1, question: 'Class Q' })]
  assert.equal(view.themeForScope(list, '2026-11-18', 'school').id, 't1')
  assert.equal(view.themeForScope(list, '2026-11-18', C1).id, 't2')
  assert.equal(view.themeForScope(list, '2026-11-18', C2), null)
  assert.equal(view.themeForScope(list, '2026-11-23', 'school'), null)
  assert.equal(view.themeForScope(null, '2026-11-16', 'school'), null)
})

test('themeErrorMessage is friendly for 503 and keeps real API messages', () => {
  assert.match(view.themeErrorMessage(503, 'Weekly themes are not available yet.'), /Ask your Doodlepad administrator/)
  assert.match(view.themeErrorMessage(409), /Reload/)
  assert.equal(view.themeErrorMessage(409, 'This theme changed. Refresh before saving.'), 'This theme changed. Refresh before saving.')
  assert.equal(view.themeErrorMessage(422, 'The question can be up to 200 characters.'), 'The question can be up to 200 characters.')
  assert.ok(view.themeErrorMessage(500))
})

// ---- navigation and route guard --------------------------------------------------------------

test('operator and teacher navigation include Weekly Theme, gated on the curriculum module', () => {
  for (const archetype of [undefined, 'microschool', 'hybrid_microschool', 'elementary']) {
    for (const role of ['operator', 'teacher_guide']) {
      const link = nav.flatPrimaryNavigation(role, archetype).find((l) => l.href === '/weekly-theme')
      assert.ok(link, `${role} ${archetype}`)
      assert.equal(link.module, 'curriculum')
      assert.equal(link.section, 'weekly-theme')
    }
  }
  for (const role of ['student', 'parent'])
    assert.ok(!nav.flatPrimaryNavigation(role).some((l) => l.href === '/weekly-theme'), role)
})

test('Weekly Theme sits next to Curriculum for operators and after the schedule for teachers', () => {
  const op = nav.flatPrimaryNavigation('operator', 'hybrid_microschool').map((l) => l.href)
  assert.equal(op[op.indexOf('/curriculum') + 1], '/weekly-theme')
  const teacher = nav.flatPrimaryNavigation('teacher_guide', 'hybrid_microschool').map((l) => l.href)
  assert.equal(teacher[teacher.indexOf('/sessions') + 1], '/weekly-theme')
})

test('navigation hides Weekly Theme when the curriculum module is off', () => {
  const groups = nav.primaryNavigation('operator', 'hybrid_microschool')
  const off = nav.filterNavigationByModules(groups, { curriculum: false }).flatMap((g) => g.links)
  assert.ok(!off.some((l) => l.href === '/weekly-theme'))
  const on = nav.filterNavigationByModules(groups, { curriculum: true }).flatMap((g) => g.links)
  assert.ok(on.some((l) => l.href === '/weekly-theme'))
})

test('the weekly theme route highlights its own section', () => {
  assert.equal(nav.navigationSection('operator', '/weekly-theme'), 'weekly-theme')
  assert.equal(nav.navigationSection('teacher_guide', '/weekly-theme'), 'weekly-theme')
})

test('route guard: operators and teachers reach /weekly-theme, students and parents go home', () => {
  assert.equal(guard.routeDecision('/weekly-theme', 'operator'), null)
  assert.equal(guard.routeDecision('/weekly-theme', 'teacher_guide'), null)
  assert.equal(guard.routeDecision('/weekly-theme/', 'teacher_guide'), null)
  assert.equal(guard.routeDecision('/weekly-theme', 'student'), '/student-home')
  assert.equal(guard.routeDecision('/weekly-theme', 'parent'), '/parents')
  assert.equal(guard.routeDecision('/weekly-theme', null), '/login')
  assert.equal(guard.routeDecision('/weekly-themes', 'teacher_guide'), '/teacher-home')
})

// ---- source wiring ---------------------------------------------------------------------------

const MOUNTS = [
  ['parent home', 'src/app/(dashboard)/parents/ParentHome.tsx', /base\.classes\.map\(\(c\) => c\.id\)/],
  ['student home', 'src/app/(dashboard)/student-home/page.tsx', /contains\('student_ids', \[student\.id\]\)/],
  ['teacher home', 'src/app/(dashboard)/teacher-home/page.tsx', /workspace\.classes\.map\(\(c\) => c\.id\)/],
]

for (const [name, path, classSource] of MOUNTS) {
  test(`${name} banner loads the theme safely from the viewer's own classes`, () => {
    const text = src(path)
    assert.match(text, /WeeklyThemeBanner/)
    assert.match(text, /loadCurrentTheme\(/)
    assert.match(text, /weeklyThemesEnabled\(/)
    assert.match(text, classSource)
    // The loader call sits inside a try whose catch yields null.
    const call = text.indexOf('loadCurrentTheme(', text.indexOf('weeklyThemesEnabled('))
    assert.ok(call > 0)
    assert.match(text.slice(Math.max(0, call - 700), call), /try \{/)
    assert.match(text.slice(call, call + 700), /catch \{\s*(weeklyTheme = null|return null)/)
    assert.match(text, /\{weeklyTheme && /)
  })
}

test('banner renders nothing without a theme, has a labelled region and no sparkle icons', () => {
  const text = src('src/components/WeeklyThemeBanner.tsx')
  assert.match(text, /if \(!model\) return null/)
  assert.match(text, /aria-labelledby/)
  assert.match(text, /aria-expanded/)
  assert.doesNotMatch(text, /Sparkle|Wand|✨/)
  assert.doesNotMatch(text, /gradient|purple|violet/i)
})

test('editor is one card: posts to the API, announces results, no clutter', () => {
  const client = src('src/app/(dashboard)/weekly-theme/WeeklyThemeClient.tsx')
  assert.match(client, /fetch\('\/api\/weekly-themes', \{\s*method: 'POST'/)
  assert.match(client, /\/api\/weekly-themes\?id=/)
  assert.match(client, /method: 'DELETE'/)
  assert.match(client, /\/api\/weekly-themes\/upload/)
  assert.match(client, /role="status" aria-live="polite"/)
  assert.match(client, /role="alert"/)
  assert.match(client, /res\.status === 409/)
  assert.match(client, /Copy last week/)
  assert.match(client, /htmlFor=/)
  assert.match(client, /options\.length > 1/) // scope select only when there is a choice
  assert.match(client, /RichTextEditor/)
  assert.doesNotMatch(client, /Upcoming|Quick actions|Counter|Sparkle|Wand|gradient/i)
  assert.ok(client.split('\n').length < 540, 'client stays small (it was 803 lines)')
  assert.match(src('src/lib/weekly-theme-view.ts'), /aren't switched on for this school yet\. Ask your Doodlepad administrator\./)
})

test('editor page is limited to operators and teachers and checks the module gate', () => {
  const page = src('src/app/(dashboard)/weekly-theme/page.tsx')
  assert.match(page, /!isOperatorRole\(role\) && role !== 'teacher_guide'\) redirect\(getRoleHomePath\(role\)\)/)
  assert.match(page, /themeContext\(\)/)
  assert.match(page, /not turned on/)
  assert.match(page, /try \{\s*result = await themeContext\(\)/)
  assert.ok(src('src/app/(dashboard)/weekly-theme/loading.tsx').includes('role="status"'))
})
