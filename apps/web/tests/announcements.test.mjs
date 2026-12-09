import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const a = loadTypescript(fileURLToPath(new URL('../src/lib/announcements.ts', import.meta.url)))
const now = new Date('2026-06-01T12:00:00Z')

test('a new announcement keeps only the allowed fields and trims text', () => {
  const r = a.parseAnnouncement(
    { title: '  Field trip ', body: ' Bring lunch ', school_id: 'other', id: 'x', created_at: 'y' },
    { now },
  )
  assert.equal(r.ok, true)
  assert.deepEqual(r.value, { title: 'Field trip', body: 'Bring lunch', audience: 'all' })
})

test('missing, empty or oversized text and unknown audiences are refused', () => {
  const bad = [
    {},
    { title: '', body: 'x' },
    { title: 'x', body: '   ' },
    { title: 'x'.repeat(a.TITLE_MAX + 1), body: 'x' },
    { title: 'x', body: 'x'.repeat(a.BODY_MAX + 1) },
    { title: 'x', body: 'x', audience: 'everyone' },
    null,
  ]
  for (const input of bad) assert.equal(a.parseAnnouncement(input, { now }).ok, false, JSON.stringify(input))
})

test('an update may change one field and leaves the rest alone', () => {
  const r = a.parseAnnouncement({ is_pinned: true }, { partial: true, now })
  assert.deepEqual(r, { ok: true, value: { is_pinned: true } })
  assert.equal(a.parseAnnouncement({ is_pinned: 'yes' }, { partial: true, now }).ok, false)
  assert.equal(a.parseAnnouncement({ title: '' }, { partial: true, now }).ok, false)
})

test('end dates must be real and in the future, and can be cleared', () => {
  assert.equal(a.parseAnnouncement({ expires_at: 'soon' }, { partial: true, now }).ok, false)
  assert.equal(a.parseAnnouncement({ expires_at: '2026-05-01T00:00:00Z' }, { partial: true, now }).ok, false)
  assert.equal(a.parseAnnouncement({ expires_at: '2026-07-01T00:00:00Z' }, { partial: true, now }).value.expires_at, '2026-07-01T00:00:00.000Z')
  assert.equal(a.parseAnnouncement({ expires_at: null }, { partial: true, now }).value.expires_at, null)
})

test('announcements stop showing once they have ended', () => {
  assert.equal(a.isExpired({ expires_at: null }, now), false)
  assert.equal(a.isExpired({}, now), false)
  assert.equal(a.isExpired({ expires_at: '2026-05-31T00:00:00Z' }, now), true)
  assert.equal(a.isExpired({ expires_at: '2026-06-02T00:00:00Z' }, now), false)
})

const tpl = loadTypescript(fileURLToPath(new URL('../src/lib/email-templates.ts', import.meta.url)))
const forms = loadTypescript(fileURLToPath(new URL('../src/lib/forms.ts', import.meta.url)))

test('announcement email escapes the title and message and links to the portal', () => {
  const m = tpl.announcementEmail({ schoolName: 'XYZ', title: '<b>Hi</b>', body: 'a & b\nline', url: 'https://x.test/parents' })
  assert.equal(m.subject, 'XYZ: <b>Hi</b>')
  assert.ok(!m.html.includes('<b>Hi</b>'))
  assert.ok(m.html.includes('&lt;b&gt;Hi&lt;/b&gt;') && m.html.includes('a &amp; b'))
  assert.ok(m.text.includes('https://x.test/parents') && m.text.includes('a & b\nline'))
})

test('form responses are named by family and unanswered families are listed', () => {
  const families = [
    { name: 'Sara Khan', email: 'sara@x.test' },
    { name: 'Omar Ali', email: 'Omar@x.test' },
  ]
  const base = { id: 'f', school_id: 's', title: 't', description: null, fields: ['A'], audience: 'parents', created_by: null, created_at: '', updated_at: null }
  const [published, draft] = forms.attachResponders(
    [
      { ...base, status: 'published', form_responses: [{ id: 'r', form_id: 'f', school_id: 's', student_id: null, parent_email: 'SARA@x.test', answers: { A: '1' }, submitted_at: '' }] },
      { ...base, id: 'g', status: 'draft', form_responses: [] },
    ],
    families,
  )
  assert.equal(published.form_responses[0].responder_name, 'Sara Khan')
  assert.deepEqual(published.pending_families, ['Omar Ali'])
  assert.deepEqual(draft.pending_families, [])
})

const classId = '11111111-1111-4111-8111-111111111111'

test('an announcement can be for one class, and then goes to parents', () => {
  const r = a.parseAnnouncement({ title: 'Trip', body: 'Pack lunch', class_id: classId, audience: 'all' }, { now })
  assert.deepEqual(r.value, { title: 'Trip', body: 'Pack lunch', audience: 'parents', class_id: classId })
  assert.equal(a.parseAnnouncement({ title: 'Trip', body: 'x', class_id: '' }, { now }).value.class_id, undefined)
  assert.equal(a.parseAnnouncement({ title: 'Trip', body: 'x', class_id: null }, { now }).value.class_id, undefined)
})

test('a class must be a real id and cannot be for students alone', () => {
  assert.equal(a.parseAnnouncement({ title: 'x', body: 'x', class_id: 'abc' }, { now }).ok, false)
  assert.equal(a.parseAnnouncement({ title: 'x', body: 'x', class_id: 5 }, { now }).ok, false)
  assert.equal(a.parseAnnouncement({ title: 'x', body: 'x', class_id: classId, audience: 'students' }, { now }).ok, false)
})

test('the class of a posted announcement cannot be changed by an update', () => {
  assert.deepEqual(a.parseAnnouncement({ class_id: classId, is_pinned: true }, { partial: true, now }).value, { is_pinned: true })
})

test('families see school-wide announcements and those for their own classes only', () => {
  assert.equal(a.visibleToClasses({ class_id: null }, []), true)
  assert.equal(a.visibleToClasses({}, ['x']), true)
  assert.equal(a.visibleToClasses({ class_id: classId }, [classId]), true)
  assert.equal(a.visibleToClasses({ class_id: classId }, ['other']), false)
  assert.equal(a.visibleToClasses({ class_id: classId }, []), false)
})
