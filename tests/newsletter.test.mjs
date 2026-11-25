import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const calendar = loadTypescript(file('src/lib/week-calendar.ts'))
const settings = loadTypescript(file('src/lib/newsletter-settings.ts'))
const nl = loadTypescript(file('src/lib/newsletter.ts'), { '@/lib/week-calendar': calendar, '@/lib/newsletter-settings': settings })
const access = loadTypescript(file('src/lib/newsletter-access.ts'), { '@/lib/newsletter': nl })

const C1 = '22222222-2222-4222-8222-222222222221'
const C2 = '22222222-2222-4222-8222-222222222222'
const range = { from: '2026-11-16', to: '2026-11-22' }
const theme = (over = {}) => ({
  week_start: '2026-11-16',
  class_id: null,
  question: 'How does energy shape power?',
  summary: 'We explored power in many forms.',
  subject_focus: [
    { subject: 'Science', focus: 'Circuits' },
    { subject: 'History', focus: '' },
  ],
  ...over,
})
const section = (over = {}) => ({ id: 's1', kind: 'text', heading: 'Hello', body: 'Body', ...over })
const valid = (over = {}) => ({
  title: 'Week 12',
  date_from: '2026-11-16',
  date_to: '2026-11-22',
  sections: [section()],
  ...over,
})

// ---- constants and gate ---------------------------------------------------------------------
test('limits match the spec', () => {
  assert.equal(nl.MAX_TITLE_LENGTH, 160)
  assert.equal(nl.MAX_HEADING_LENGTH, 120)
  assert.equal(nl.MAX_BODY_LENGTH, 5000)
  assert.equal(nl.MAX_SECTIONS, 12)
  assert.equal(nl.MAX_RANGE_DAYS, 93)
  assert.equal(nl.MAX_SESSION_LINES, 20)
  assert.equal(nl.MAX_SKILL_LINES, 12)
})

test('newslettersEnabled needs communication strictly true', () => {
  assert.equal(nl.newslettersEnabled({ communication: true }), true)
  assert.equal(nl.newslettersEnabled({ communication: false }), false)
  assert.equal(nl.newslettersEnabled({}), false)
  assert.equal(nl.newslettersEnabled(null), false)
  assert.equal(nl.newslettersEnabled(undefined), false)
  assert.equal(nl.newslettersEnabled({ communication: 'yes' }), false)
})

// ---- range ----------------------------------------------------------------------------------
test('rangeError: valid, reversed, invalid, too long, boundary 93 days', () => {
  assert.equal(nl.rangeError(range), null)
  assert.equal(nl.rangeError({ from: '2026-11-16', to: '2026-11-16' }), null)
  assert.ok(nl.rangeError({ from: '2026-11-22', to: '2026-11-16' }))
  assert.ok(nl.rangeError({ from: '2026-02-30', to: '2026-03-01' }))
  assert.ok(nl.rangeError({ from: 'nope', to: '2026-03-01' }))
  assert.ok(nl.rangeError({ from: undefined, to: undefined }))
  assert.ok(nl.rangeError(null))
  assert.ok(nl.rangeError({ from: '1999-01-01', to: '1999-01-02' }))
  assert.equal(nl.rangeError({ from: '2026-01-01', to: '2026-04-04' }), null) // 93 days
  assert.ok(nl.rangeError({ from: '2026-01-01', to: '2026-04-05' })) // 94 days
})

test('presetRange: this week, last week, this month, across years and bad input', () => {
  assert.deepEqual(nl.presetRange('this_week', '2026-11-18'), { from: '2026-11-16', to: '2026-11-22' })
  assert.deepEqual(nl.presetRange('last_week', '2026-11-18'), { from: '2026-11-09', to: '2026-11-15' })
  assert.deepEqual(nl.presetRange('last_week', '2027-01-01'), { from: '2026-12-21', to: '2026-12-27' })
  assert.deepEqual(nl.presetRange('this_month', '2026-11-18'), { from: '2026-11-01', to: '2026-11-30' })
  assert.deepEqual(nl.presetRange('this_month', '2028-02-10'), { from: '2028-02-01', to: '2028-02-29' })
  assert.deepEqual(nl.presetRange('this_month', '2026-12-31'), { from: '2026-12-01', to: '2026-12-31' })
  assert.equal(nl.presetRange('this_week', 'bad'), null)
})

// ---- validation boundaries ------------------------------------------------------------------
test('validateNewsletterInput accepts a good newsletter and cleans whitespace', () => {
  const r = nl.validateNewsletterInput(valid({ title: '  Week \n 12  ', sections: [section({ heading: ' A  B ', body: ' text ' })] }))
  assert.equal(r.ok, true)
  assert.equal(r.value.title, 'Week 12')
  assert.equal(r.value.sections[0].heading, 'A B')
  assert.equal(r.value.sections[0].body, 'text')
  assert.equal(r.value.class_id, null)
})

test('title boundary 1..160', () => {
  assert.equal(nl.validateNewsletterInput(valid({ title: 'a' })).ok, true)
  assert.equal(nl.validateNewsletterInput(valid({ title: 'a'.repeat(160) })).ok, true)
  assert.equal(nl.validateNewsletterInput(valid({ title: 'a'.repeat(161) })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ title: '   ' })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ title: 5 })).ok, false)
})

test('heading boundary 120 and body boundary 5000', () => {
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ heading: 'h'.repeat(120) })] })).ok, true)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ heading: 'h'.repeat(121) })] })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ body: 'b'.repeat(5000) })] })).ok, true)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ body: 'b'.repeat(5001) })] })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ heading: '', body: '' })] })).ok, true)
})

test('section count boundary 12 and unique ids', () => {
  const many = (n) => Array.from({ length: n }, (_, i) => section({ id: `s${i}` }))
  assert.equal(nl.validateNewsletterInput(valid({ sections: many(12) })).ok, true)
  assert.equal(nl.validateNewsletterInput(valid({ sections: many(13) })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section(), section()] })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [] })).ok, true)
  assert.equal(nl.validateNewsletterInput({ ...valid(), sections: undefined }).ok, true)
  assert.equal(nl.validateNewsletterInput(valid({ sections: 'x' })).ok, false)
})

test('section shape: id length, kind, types', () => {
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ id: 'i'.repeat(64) })] })).ok, true)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ id: 'i'.repeat(65) })] })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ id: '' })] })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ kind: 'video' })] })).ok, false)
  for (const kind of ['theme', 'sessions', 'skills', 'text'])
    assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ kind })] })).ok, true)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [null] })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ heading: 3 })] })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ body: null })] })).ok, false)
})

test('dates and class on the newsletter', () => {
  assert.equal(nl.validateNewsletterInput(valid({ date_to: '2026-11-15' })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ date_from: 'x' })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ date_from: '2026-01-01', date_to: '2026-04-04' })).ok, true)
  assert.equal(nl.validateNewsletterInput(valid({ date_from: '2026-01-01', date_to: '2026-04-05' })).ok, false)
  assert.equal(nl.validateNewsletterInput(valid({ class_id: C1 })).value.class_id, C1)
  assert.equal(nl.validateNewsletterInput(valid({ class_id: '' })).value.class_id, null)
  assert.equal(nl.validateNewsletterInput(valid({ class_id: 'nope' })).ok, false)
  assert.equal(nl.validateNewsletterInput(null).ok, false)
  assert.equal(nl.validateNewsletterInput([]).ok, false)
})

// ---- draft building -------------------------------------------------------------------------
const sessions = [
  { date: '2026-11-17', className: 'Oaks', title: 'Build a circuit' },
  { date: '2026-11-16', className: 'Oaks', title: 'Read aloud' },
  { date: '2026-11-16', className: 'Birch', title: 'Fractions with Lego' },
]
const skills = [
  { name: 'Fractions', count: 3 },
  { name: 'Reading fluency', count: 5 },
]

test('full draft: theme, sessions, skills, teacher; deterministic ids and order', () => {
  const d = nl.buildNewsletterDraft({ range, theme: theme(), sessions, skills, schoolName: 'Everroot' })
  assert.deepEqual(d.sections.map((s) => s.kind), ['theme', 'sessions', 'skills', 'text'])
  assert.deepEqual(d.sections.map((s) => s.id), ['theme-1', 'sessions', 'skills', 'teacher'])
  assert.equal(d.title, 'Everroot: Nov 16 – 22, 2026')
  assert.deepEqual(d.notes, [])
  const [t, s, k, teacher] = d.sections
  assert.equal(t.heading, 'Our weekly theme')
  assert.match(t.body, /^How does energy shape power\?/)
  assert.match(t.body, /We explored power in many forms\./)
  assert.match(t.body, /- Science: Circuits/)
  assert.match(t.body, /- History$/m)
  assert.equal(s.heading, 'What we worked on')
  assert.equal(k.heading, 'Skills we practised')
  assert.equal(teacher.body, '')
  assert.equal(teacher.heading, 'From the teacher')
  assert.deepEqual(nl.buildNewsletterDraft({ range, theme: theme(), sessions, skills, schoolName: 'Everroot' }), d)
  assert.deepEqual(nl.buildNewsletterDraft({ range, theme: theme(), sessions: [...sessions].reverse(), skills: [...skills].reverse(), schoolName: 'Everroot' }), d)
})

test('draft passes its own validation', () => {
  const d = nl.buildNewsletterDraft({ range, theme: theme(), sessions, skills, schoolName: 'Everroot' })
  const v = nl.validateNewsletterInput({ title: d.title, date_from: range.from, date_to: range.to, sections: d.sections })
  assert.equal(v.ok, true)
})

test('sessions grouped by class when several, ordered by class then date', () => {
  const body = nl.buildNewsletterDraft({ range, sessions }).sections.find((s) => s.kind === 'sessions').body
  assert.equal(body, ['Birch', '- Nov 16: Fractions with Lego', '', 'Oaks', '- Nov 16: Read aloud', '- Nov 17: Build a circuit'].join('\n'))
})

test('sessions from one class have no group header', () => {
  const body = nl.buildNewsletterDraft({ range, sessions: sessions.filter((s) => s.className === 'Oaks') }).sections[0].body
  assert.equal(body, ['- Nov 16: Read aloud', '- Nov 17: Build a circuit'].join('\n'))
})

test('sessions are de-duplicated (case and spacing) and capped at 20 lines with a note', () => {
  const dup = [
    { date: '2026-11-16', className: 'Oaks', title: 'Read aloud' },
    { date: '2026-11-16', className: 'oaks', title: '  read   ALOUD ' },
  ]
  const one = nl.buildNewsletterDraft({ range, sessions: dup }).sections[0]
  assert.equal(one.body, '- Nov 16: Read aloud')
  const lots = Array.from({ length: 25 }, (_, i) => ({ date: '2026-11-17', className: 'Oaks', title: `Activity ${String(i).padStart(2, '0')}` }))
  const body = nl.buildNewsletterDraft({ range, sessions: lots }).sections[0].body
  assert.equal(body.split('\n').filter((l) => l.startsWith('- ')).length, 20)
  assert.match(body, /And 5 more activities\./)
  const exactly = nl.buildNewsletterDraft({ range, sessions: lots.slice(0, 20) }).sections[0].body
  assert.doesNotMatch(exactly, /more/)
  const oneMore = nl.buildNewsletterDraft({ range, sessions: lots.slice(0, 21) }).sections[0].body
  assert.match(oneMore, /And 1 more activity\./)
})

test('skills merged, counted, sorted by count then name, capped at 12', () => {
  const body = nl.buildNewsletterDraft({
    range,
    skills: [{ name: 'Fractions', count: 2 }, { name: ' fractions ', count: 1 }, { name: 'Adding', count: 3 }, { name: 'Zebra', count: 1 }, { name: 'Once', count: 1 }],
  }).sections.find((s) => s.kind === 'skills').body
  assert.equal(body, ['- Adding (3 times)', '- Fractions (3 times)', '- Once (1 time)', '- Zebra (1 time)'].join('\n'))
  const many = Array.from({ length: 15 }, (_, i) => ({ name: `Skill ${String(i).padStart(2, '0')}`, count: 1 }))
  const capped = nl.buildNewsletterDraft({ range, skills: many }).sections.find((s) => s.kind === 'skills').body
  assert.equal(capped.split('\n').length, 12)
})

test('bad skill and session entries are skipped', () => {
  const d = nl.buildNewsletterDraft({
    range,
    sessions: [null, {}, { date: 'x', title: 'T' }, { date: '2026-11-16', title: '   ' }, { date: '2026-11-16', title: 5 }],
    skills: [null, { name: '', count: 1 }, { name: 'A', count: 0 }, { name: 'B', count: -1 }, { name: 'C', count: NaN }, { name: 'D', count: '4' }],
  })
  assert.deepEqual(d.sections.map((s) => s.kind), ['text'])
})

test('no theme, sessions or skills: only the teacher section plus notes', () => {
  const d = nl.buildNewsletterDraft({ range })
  assert.deepEqual(d.sections.map((s) => s.id), ['teacher'])
  assert.equal(d.notes.length, 3)
  assert.equal(d.title, 'Family newsletter: Nov 16 – 22, 2026')
  const empty = nl.buildNewsletterDraft({ range, theme: null, sessions: [], skills: [], schoolName: '   ' })
  assert.equal(empty.sections.length, 1)
})

test('missing pieces are omitted one at a time', () => {
  assert.deepEqual(nl.buildNewsletterDraft({ range, sessions }).sections.map((s) => s.kind), ['sessions', 'text'])
  assert.deepEqual(nl.buildNewsletterDraft({ range, skills }).sections.map((s) => s.kind), ['skills', 'text'])
  assert.deepEqual(nl.buildNewsletterDraft({ range, theme: theme() }).sections.map((s) => s.kind), ['theme', 'text'])
})

test('several themes: one section per week in date order, class beats school-wide', () => {
  const themes = [
    theme({ week_start: '2026-11-23', question: 'Q3' }),
    theme({ week_start: '2026-11-09', question: 'Q1' }),
    theme({ week_start: '2026-11-16', question: 'Q2 school' }),
    theme({ week_start: '2026-11-16', question: 'Q2 class', class_id: C1 }),
  ]
  const d = nl.buildNewsletterDraft({ range: { from: '2026-11-09', to: '2026-11-29' }, theme: themes, classId: C1 })
  const t = d.sections.filter((s) => s.kind === 'theme')
  assert.deepEqual(t.map((s) => s.body.split('\n')[0]), ['Q1', 'Q2 class', 'Q3'])
  assert.deepEqual(t.map((s) => s.heading), ['Weekly theme: week of Nov 9', 'Weekly theme: week of Nov 16', 'Weekly theme: week of Nov 23'])
  assert.deepEqual(t.map((s) => s.id), ['theme-1', 'theme-2', 'theme-3'])
})

test('all-families audience ignores class themes; other class themes never leak', () => {
  const themes = [theme({ question: 'Only Oaks', class_id: C1 })]
  assert.equal(nl.buildNewsletterDraft({ range, theme: themes }).sections.some((s) => s.kind === 'theme'), false)
  assert.equal(nl.buildNewsletterDraft({ range, theme: themes, classId: C2 }).sections.some((s) => s.kind === 'theme'), false)
  assert.equal(nl.buildNewsletterDraft({ range, theme: themes, classId: C1 }).sections.some((s) => s.kind === 'theme'), true)
})

test('themes outside the range are skipped; a week overlapping the range counts', () => {
  const r = { from: '2026-11-18', to: '2026-11-19' } // Wed-Thu, inside the week of Nov 16
  assert.equal(nl.pickThemes([theme()], r).length, 1)
  assert.equal(nl.pickThemes([theme({ week_start: '2026-11-23' })], r).length, 0)
  assert.equal(nl.pickThemes([theme({ week_start: '2026-11-09' })], r).length, 0)
  assert.equal(nl.pickThemes([theme({ week_start: 'bad' })], r).length, 0)
  assert.equal(nl.pickThemes([theme()], { from: 'x', to: 'y' }).length, 0)
  assert.equal(nl.pickThemes(null, r).length, 0)
})

test('single theme can be passed without an array; huge theme text is clamped to 5000', () => {
  assert.equal(nl.buildNewsletterDraft({ range, theme: theme() }).sections[0].kind, 'theme')
  const huge = theme({ summary: 'x'.repeat(9000) })
  assert.ok(nl.buildNewsletterDraft({ range, theme: huge }).sections[0].body.length <= 5000)
})

test('range spanning months and years', () => {
  const d = nl.buildNewsletterDraft({
    range: { from: '2026-12-28', to: '2027-01-03' },
    sessions: [{ date: '2027-01-02', className: 'Oaks', title: 'Winter walk' }, { date: '2026-12-29', className: 'Oaks', title: 'Snow maths' }],
    theme: [theme({ week_start: '2026-12-28', question: 'Q' })],
  })
  assert.equal(d.title, 'Family newsletter: Dec 28, 2026 – Jan 3, 2027')
  assert.equal(d.sections.find((s) => s.kind === 'sessions').body, '- Dec 29: Snow maths\n- Jan 2: Winter walk')
  assert.equal(d.sections[0].kind, 'theme')
})

test('invalid or too long ranges never throw and fill nothing', () => {
  for (const r of [{ from: 'x', to: 'y' }, { from: '2026-11-22', to: '2026-11-16' }, { from: '2026-01-01', to: '2026-12-31' }, null, undefined]) {
    const d = nl.buildNewsletterDraft({ range: r, theme: theme(), sessions, skills })
    assert.deepEqual(d.sections.map((s) => s.id), ['teacher'])
    assert.equal(d.title, 'Family newsletter')
    assert.equal(d.notes.length, 1)
  }
})

test('long school name keeps the title within 160', () => {
  assert.ok(nl.buildNewsletterDraft({ range, schoolName: 'S'.repeat(400) }).title.length <= 160)
})

// ---- privacy --------------------------------------------------------------------------------
test('PRIVACY: hostile extra fields on inputs never reach the draft', () => {
  const hostile = {
    range,
    theme: theme({ private_notes: 'SECRET-THEME-NOTE', student_names: ['Zainab Rahman'] }),
    sessions: [
      {
        date: '2026-11-16',
        className: 'Oaks',
        title: 'Build a circuit',
        studentName: 'Zainab Rahman',
        student_ids: ['stu-1'],
        private_notes: 'PRIVATE-NOTE: struggled today',
        privateNote: 'PRIVATE-NOTE 2',
        attendance: 'absent',
        family_update: 'FAMILY-UPDATE-TEXT',
        adaptations: { 'stu-1': 'ADAPTATION' },
      },
    ],
    skills: [{ name: 'Fractions', count: 2, student_id: 'stu-1', studentName: 'Zainab Rahman', attendance: 'late', private_note: 'PN' }],
    schoolName: 'Everroot',
  }
  const d = nl.buildNewsletterDraft(hostile)
  const all = JSON.stringify(d) + nl.renderNewsletterText({ ...d, date_from: range.from, date_to: range.to })
  for (const leak of ['Zainab', 'Rahman', 'stu-1', 'PRIVATE-NOTE', 'SECRET', 'struggled', 'absent', 'late', 'FAMILY-UPDATE', 'ADAPTATION', 'attendance', 'PN'])
    assert.ok(!all.includes(leak), `leaked: ${leak}`)
})

test('PRIVACY: the builder output contains only whitelisted facts (class names, dates, titles, counts)', () => {
  const d = nl.buildNewsletterDraft({
    range,
    sessions: [{ date: '2026-11-16', className: 'Oaks', title: 'Circuits', studentName: 'Ali Khan', attendance: 'present' }],
    skills: [{ name: 'Fractions', count: 2, studentName: 'Ali Khan' }],
  })
  assert.equal(d.sections[0].body, '- Nov 16: Circuits')
  assert.equal(d.sections[1].body, '- Fractions (2 times)')
  assert.deepEqual(Object.keys(d).sort(), ['notes', 'sections', 'title'])
  for (const s of d.sections) assert.deepEqual(Object.keys(s).sort(), ['body', 'heading', 'id', 'kind'])
})

// ---- rendering ------------------------------------------------------------------------------
test('renderNewsletterText: title, range, upper-case headings, skips empty sections', () => {
  const text = nl.renderNewsletterText({
    title: ' Week 12 ',
    date_from: '2026-11-16',
    date_to: '2026-11-22',
    sections: [section({ heading: 'Our week', body: 'Fun' }), section({ id: 'e', heading: '', body: '' }), section({ id: 'h', heading: 'Only heading', body: '' }), section({ id: 'b', heading: '', body: 'Only body' })],
  })
  assert.equal(text, ['Week 12', 'Nov 16 – 22, 2026', '', 'OUR WEEK', 'Fun', '', 'ONLY HEADING', '', 'Only body', ''].join('\n'))
})

test('renderNewsletterText works without dates, with invalid dates and with no sections', () => {
  assert.equal(nl.renderNewsletterText({ title: 'T', sections: [] }), 'T\n')
  assert.equal(nl.renderNewsletterText({ title: 'T', date_from: 'x', date_to: 'y', sections: [] }), 'T\n')
})

// ---- section ops ----------------------------------------------------------------------------
const abc = () => [section({ id: 'a' }), section({ id: 'b' }), section({ id: 'c' })]
const ids = (l) => l.map((s) => s.id).join('')

test('moveSection up, down and at the edges; never mutates', () => {
  const orig = abc()
  const snapshot = JSON.stringify(orig)
  assert.equal(ids(nl.moveSection(orig, 'b', -1)), 'bac')
  assert.equal(ids(nl.moveSection(orig, 'b', 1)), 'acb')
  assert.equal(ids(nl.moveSection(orig, 'a', -1)), 'abc')
  assert.equal(ids(nl.moveSection(orig, 'c', 1)), 'abc')
  assert.equal(ids(nl.moveSection(orig, 'zzz', 1)), 'abc')
  assert.equal(JSON.stringify(orig), snapshot)
  const out = nl.moveSection(orig, 'b', 1)
  assert.notEqual(out, orig)
  assert.notEqual(out[0], orig[0])
})

test('removeSection, addTextSection, updateSection are immutable', () => {
  const orig = abc()
  const snapshot = JSON.stringify(orig)
  assert.equal(ids(nl.removeSection(orig, 'b')), 'ac')
  assert.equal(ids(nl.removeSection(orig, 'zzz')), 'abc')
  const added = nl.addTextSection(orig, 'Note')
  assert.equal(added.length, 4)
  assert.deepEqual(added[3], { id: 'text-1', kind: 'text', heading: 'Note', body: '' })
  assert.equal(nl.addTextSection(added)[4].id, 'text-2')
  assert.equal(nl.addTextSection([section({ id: 'text-1' }), section({ id: 'text-3' })])[2].id, 'text-2')
  const updated = nl.updateSection(orig, 'b', { heading: 'New', body: 'Words' })
  assert.equal(updated[1].heading, 'New')
  assert.equal(updated[1].body, 'Words')
  assert.equal(updated[1].kind, 'text')
  assert.equal(nl.updateSection(orig, 'b', { heading: 'Only' })[1].body, 'Body')
  assert.equal(nl.updateSection(orig, 'b', { body: 5 })[1].body, 'Body')
  assert.equal(nl.updateSection(orig, 'zzz', { heading: 'x' }).length, 3)
  assert.equal(JSON.stringify(orig), snapshot)
  assert.notEqual(updated[0], orig[0])
})

test('addTextSection stops at 12 sections', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => section({ id: `s${i}` }))
  assert.equal(nl.addTextSection(twelve).length, 12)
  assert.equal(nl.addTextSection(twelve.slice(0, 11)).length, 12)
})

test('sectionOps object and named exports are the same functions', () => {
  assert.equal(nl.sectionOps.moveSection, nl.moveSection)
  assert.equal(nl.sectionOps.removeSection, nl.removeSection)
  assert.equal(nl.sectionOps.addTextSection, nl.addTextSection)
  assert.equal(nl.sectionOps.updateSection, nl.updateSection)
})

// ---- access matrix --------------------------------------------------------------------------
const on = { communication: true }
const ctx = (role, moduleVisibility = on) => ({ role, moduleVisibility, classes: [{ id: C1 }] })

test('access matrix: operator yes; teacher, student, parent, admin no; module off no', () => {
  assert.deepEqual(access.authorizeNewsletterAccess(ctx('operator')), { ok: true })
  for (const role of ['teacher_guide', 'student', 'parent', 'admin', 'super_admin', '', undefined]) {
    const r = access.authorizeNewsletterAccess(ctx(role))
    assert.equal(r.ok, false, String(role))
    assert.equal(r.status, 403)
  }
  const off = access.authorizeNewsletterAccess(ctx('operator', { communication: false }))
  assert.equal(off.ok, false)
  assert.equal(off.status, 403)
  assert.equal(access.authorizeNewsletterAccess(ctx('operator', null)).ok, false)
  assert.equal(access.authorizeNewsletterAccess(ctx('teacher_guide', { communication: false })).status, 403)
})

test('audience: no class = all families; own class ok; foreign class 404; garbage 400; non-operator 403', () => {
  assert.deepEqual(access.authorizeNewsletterAudience(ctx('operator'), undefined), { ok: true, classId: null })
  assert.deepEqual(access.authorizeNewsletterAudience(ctx('operator'), ''), { ok: true, classId: null })
  assert.deepEqual(access.authorizeNewsletterAudience(ctx('operator'), C1), { ok: true, classId: C1 })
  assert.equal(access.authorizeNewsletterAudience(ctx('operator'), C2).status, 404)
  assert.equal(access.authorizeNewsletterAudience(ctx('operator'), 'nope').status, 400)
  assert.equal(access.authorizeNewsletterAudience(ctx('teacher_guide'), C1).status, 403)
  assert.equal(access.authorizeNewsletterAudience(ctx('parent'), undefined).status, 403)
})

test('parseDraftRequest', () => {
  assert.deepEqual(access.parseDraftRequest({ from: '2026-11-16', to: '2026-11-22' }), { ok: true, value: { from: '2026-11-16', to: '2026-11-22', classId: null } })
  assert.equal(access.parseDraftRequest({ from: '2026-11-16', to: '2026-11-22', classId: C1 }).value.classId, C1)
  assert.equal(access.parseDraftRequest({ from: '2026-11-16', to: '2026-11-22', classId: 'x' }).status, 400)
  assert.equal(access.parseDraftRequest({ from: '2026-11-22', to: '2026-11-16' }).status, 400)
  assert.equal(access.parseDraftRequest({}).status, 400)
  assert.equal(access.parseDraftRequest(null).status, 400)
  assert.equal(access.parseDraftRequest({ from: '2026-01-01', to: '2026-12-31' }).status, 400)
  const withSchool = access.parseDraftRequest({ from: '2026-11-16', to: '2026-11-22', school_id: 'other', schoolId: 'other' })
  assert.deepEqual(Object.keys(withSchool.value).sort(), ['classId', 'from', 'to'])
})

test('parseSaveRequest: create, update, version rules, validation, school_id ignored', () => {
  const body = { title: 'T', dateFrom: '2026-11-16', dateTo: '2026-11-22', sections: [section()] }
  const created = access.parseSaveRequest(body)
  assert.equal(created.ok, true)
  assert.equal(created.value.id, null)
  assert.equal(created.value.version, 0)
  const ID = '33333333-3333-4333-8333-333333333333'
  const updated = access.parseSaveRequest({ ...body, id: ID, version: 4, classId: C1 })
  assert.equal(updated.value.id, ID)
  assert.equal(updated.value.version, 4)
  assert.equal(updated.value.input.class_id, C1)
  assert.equal(access.parseSaveRequest({ ...body, id: ID }).status, 409) // update needs a version
  assert.equal(access.parseSaveRequest({ ...body, id: ID, version: 0 }).status, 409)
  assert.equal(access.parseSaveRequest({ ...body, version: 2 }).status, 409) // create must be version 0
  assert.equal(access.parseSaveRequest({ ...body, id: ID, version: 1.5 }).status, 409)
  assert.equal(access.parseSaveRequest({ ...body, id: ID, version: '1' }).status, 409)
  assert.equal(access.parseSaveRequest({ ...body, id: 'bad', version: 1 }).status, 400)
  assert.equal(access.parseSaveRequest({ ...body, title: '' }).status, 422)
  assert.equal(access.parseSaveRequest({ ...body, dateTo: '2026-01-01' }).status, 422)
  assert.equal(access.parseSaveRequest(null).status, 422)
  const smuggled = access.parseSaveRequest({ ...body, school_id: 'evil', schoolId: 'evil' })
  assert.equal(JSON.stringify(smuggled).includes('evil'), false)
})

test('isNewsletterId', () => {
  assert.equal(access.isNewsletterId(C1), true)
  assert.equal(access.isNewsletterId('x'), false)
  assert.equal(access.isNewsletterId(5), false)
})

test('section settings default to everything on with the original title', () => {
  const d = nl.buildNewsletterDraft({ range, theme: theme(), sessions, skills })
  assert.deepEqual(d.sections.map((s) => s.kind), ['theme', 'sessions', 'skills', 'text'])
  assert.equal(d.sections[0].heading, 'Our weekly theme')
  assert.deepEqual(settings.parseNewsletterSettings(undefined), { weeklyThemeEnabled: true, skillsEnabled: true, weeklyThemeLabel: 'Our weekly theme' })
  assert.equal(settings.serializeNewsletterSettings(settings.parseNewsletterSettings({})), undefined)
})

test('turning sections off removes them and their empty-state notes', () => {
  const off = { weeklyThemeEnabled: false, skillsEnabled: false }
  const d = nl.buildNewsletterDraft({ range, theme: theme(), sessions, skills, settings: off })
  assert.deepEqual(d.sections.map((s) => s.kind), ['sessions', 'text'])
  const empty = nl.buildNewsletterDraft({ range, settings: off })
  assert.deepEqual(empty.notes, ['No sessions were recorded for these dates.'])
})

test('custom weekly theme label is the heading of new drafts', () => {
  const settingsIn = { weeklyThemeLabel: 'Cooking' }
  assert.equal(nl.buildNewsletterDraft({ range, theme: theme(), settings: settingsIn }).sections[0].heading, 'Cooking')
  const two = [theme(), theme({ week_start: '2026-11-23', question: 'Q2' })]
  const d = nl.buildNewsletterDraft({ range: { from: '2026-11-16', to: '2026-11-29' }, theme: two, settings: settingsIn })
  assert.equal(d.sections[0].heading, 'Cooking: week of Nov 16')
})

test('settings request validation', () => {
  assert.equal(settings.parseSettingsRequest(null).ok, false)
  assert.equal(settings.parseSettingsRequest({ weeklyThemeEnabled: 'no', skillsEnabled: true }).ok, false)
  assert.equal(settings.parseSettingsRequest({ weeklyThemeEnabled: true, skillsEnabled: true, weeklyThemeLabel: 'x'.repeat(61) }).ok, false)
  const blank = settings.parseSettingsRequest({ weeklyThemeEnabled: false, skillsEnabled: true, weeklyThemeLabel: '   ' })
  assert.deepEqual(blank.value, { weeklyThemeEnabled: false, skillsEnabled: true, weeklyThemeLabel: 'Our weekly theme' })
  const custom = settings.parseSettingsRequest({ weeklyThemeEnabled: true, skillsEnabled: false, weeklyThemeLabel: '  Field   trip ' })
  assert.deepEqual(settings.serializeNewsletterSettings(custom.value), { skills_enabled: false, weekly_theme_label: 'Field trip' })
  assert.deepEqual(settings.parseNewsletterSettings({ skills_enabled: false, weekly_theme_label: 'Field trip' }), { weeklyThemeEnabled: true, skillsEnabled: false, weeklyThemeLabel: 'Field trip' })
})
