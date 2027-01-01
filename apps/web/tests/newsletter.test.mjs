import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const calendar = loadTypescript(file('src/lib/time-zone.ts'))
const nl = loadTypescript(file('src/lib/newsletter.ts'), { '@/lib/time-zone': calendar })
const access = loadTypescript(file('src/lib/newsletter-access.ts'), { '@/lib/newsletter': nl })

const C1 = '22222222-2222-4222-8222-222222222221'
const C2 = '22222222-2222-4222-8222-222222222222'
const range = { from: '2026-11-16', to: '2026-11-22' }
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
// ---- draft building -------------------------------------------------------------------------
// Weekly themes, session scheduling and the gradebook were removed, so a draft is a title for the
// dates and an empty "From the teacher" section.
test('draft: title for the range and an empty teacher section; deterministic', () => {
  const d = nl.buildNewsletterDraft({ range, schoolName: 'Everroot' })
  assert.deepEqual(d.sections.map((s) => s.id), ['teacher'])
  assert.equal(d.sections[0].kind, 'text')
  assert.equal(d.sections[0].heading, 'From the teacher')
  assert.equal(d.sections[0].body, '')
  assert.equal(d.title, 'Everroot: Nov 16 – 22, 2026')
  assert.deepEqual(d.notes, [])
  assert.deepEqual(nl.buildNewsletterDraft({ range, schoolName: 'Everroot' }), d)
  assert.equal(nl.buildNewsletterDraft({ range, schoolName: '   ' }).title, 'Family newsletter: Nov 16 – 22, 2026')
})

test('draft passes its own validation', () => {
  const d = nl.buildNewsletterDraft({ range, schoolName: 'Everroot' })
  const v = nl.validateNewsletterInput({ title: d.title, date_from: range.from, date_to: range.to, sections: d.sections })
  assert.equal(v.ok, true)
})

test('range spanning months and years', () => {
  const d = nl.buildNewsletterDraft({ range: { from: '2026-12-28', to: '2027-01-03' } })
  assert.equal(d.title, 'Family newsletter: Dec 28, 2026 – Jan 3, 2027')
})

test('invalid or too long ranges never throw and fill nothing', () => {
  for (const r of [{ from: 'x', to: 'y' }, { from: '2026-11-22', to: '2026-11-16' }, { from: '2026-01-01', to: '2026-12-31' }, null, undefined]) {
    const d = nl.buildNewsletterDraft({ range: r })
    assert.deepEqual(d.sections.map((s) => s.id), ['teacher'])
    assert.equal(d.title, 'Family newsletter')
    assert.equal(d.notes.length, 1)
  }
})

test('long school name keeps the title within 160', () => {
  assert.ok(nl.buildNewsletterDraft({ range, schoolName: 'S'.repeat(400) }).title.length <= 160)
})

test('PRIVACY: hostile extra fields on the input never reach the draft', () => {
  const hostile = {
    range,
    schoolName: 'Everroot',
    sessions: [{ date: '2026-11-16', title: 'Build a circuit', studentName: 'Zainab Rahman', private_notes: 'PRIVATE-NOTE' }],
    skills: [{ name: 'Fractions', count: 2, student_id: 'stu-1' }],
  }
  const d = nl.buildNewsletterDraft(hostile)
  const all = JSON.stringify(d) + nl.renderNewsletterText({ ...d, date_from: range.from, date_to: range.to })
  for (const leak of ['Zainab', 'Rahman', 'stu-1', 'PRIVATE-NOTE', 'Fractions', 'circuit'])
    assert.ok(!all.includes(leak), `leaked: ${leak}`)
  assert.deepEqual(Object.keys(d).sort(), ['notes', 'sections', 'title'])
})

test('saved theme, sessions and skills sections from older newsletters still validate', () => {
  for (const kind of ['theme', 'sessions', 'skills']) {
    assert.equal(nl.validateNewsletterInput(valid({ sections: [section({ id: kind, kind })] })).ok, true, kind)
  }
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
