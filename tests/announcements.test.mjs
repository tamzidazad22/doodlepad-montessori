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
