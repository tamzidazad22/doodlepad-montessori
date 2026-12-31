import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const c = loadTypescript(fileURLToPath(new URL('../src/lib/time-zone.ts', import.meta.url)))
const TZ = 'America/Toronto'
// Nov 2026: Toronto is on standard time (UTC-5).

test('weeks start on Monday and date helpers reject impossible dates', () => {
  assert.equal(c.mondayOf('2026-11-04'), '2026-11-02')
  assert.equal(c.mondayOf('2026-11-08'), '2026-11-02')
  assert.equal(c.mondayOf('2026-11-02'), '2026-11-02')
  assert.equal(c.addDays('2026-12-30', 3), '2027-01-02')
  assert.equal(c.isDateString('2026-02-30'), false)
  assert.equal(c.isDateString('2026-11-02'), true)
  assert.equal(c.isDateString('next week'), false)
})

test('instants are placed on the school-timezone day, not the UTC day', () => {
  // 02:00 UTC on Nov 3 is 9:00 pm on Nov 2 in Toronto.
  assert.deepEqual({ ...c.localDateTime('2026-11-03T02:00:00Z', TZ) }, { date: '2026-11-02', minutes: 21 * 60 })
  assert.deepEqual({ ...c.localDateTime('2026-11-03T14:30:00Z', TZ) }, { date: '2026-11-03', minutes: 9 * 60 + 30 })
})

test('date ranges are labelled compactly', () => {
  assert.equal(c.formatRange('2026-11-02', '2026-11-06'), 'Nov 2 – 6, 2026')
  assert.equal(c.formatRange('2026-10-26', '2026-11-01'), 'Oct 26 – Nov 1, 2026')
  assert.equal(c.formatRange('2026-12-28', '2027-01-01'), 'Dec 28, 2026 – Jan 1, 2027')
})

test('addMonths navigates calendar months and years', () => {
  assert.equal(c.addMonths('2026-11', 1), '2026-12')
  assert.equal(c.addMonths('2026-12', 1), '2027-01')
  assert.equal(c.addMonths('2026-01', -1), '2025-12')
  assert.equal(c.addMonths('2026-06', 0), '2026-06')
})

test('zonedIso turns a school-local time into the right instant', () => {
  assert.equal(c.zonedIso('2026-11-03T09:00', TZ), '2026-11-03T14:00:00.000Z')
  assert.equal(c.zonedIso('2026-07-03T09:00', TZ), '2026-07-03T13:00:00.000Z')
  assert.equal(c.normalizeTimeZone('EST'), 'America/New_York')
  assert.equal(c.normalizeTimeZone('not a zone'), 'America/New_York')
})
