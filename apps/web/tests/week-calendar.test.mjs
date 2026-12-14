import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const c = loadTypescript(fileURLToPath(new URL('../src/lib/week-calendar.ts', import.meta.url)))
const TZ = 'America/Toronto'
// Nov 2026: Toronto is on standard time (UTC-5).
const session = (id, startUtc, endUtc, extra = {}) => ({
  id,
  className: 'Explorers',
  title: 'Reading circle',
  teachers: [],
  startsAt: startUtc,
  endsAt: endUtc,
  status: 'planned',
  ...extra,
})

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

test('a week shows Monday to Friday and stretches its hours to fit the sessions', () => {
  const week = c.buildWeek('2026-11-04', [
    session('a', '2026-11-03T14:00:00Z', '2026-11-03T15:00:00Z'), // Tue 9-10
    session('b', '2026-11-05T20:00:00Z', '2026-11-05T22:30:00Z'), // Thu 3:00-5:30 pm
  ], TZ)
  assert.equal(week.start, '2026-11-02')
  assert.equal(week.days.length, 5)
  assert.deepEqual(week.days.map((d) => d.weekday), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
  assert.equal(week.days[1].events[0].startMin, 9 * 60)
  assert.equal(week.startHour, 8)
  assert.equal(week.endHour, 18)
})

test('an empty week keeps the default hours', () => {
  const week = c.buildWeek('2026-11-02', [], TZ)
  assert.equal(week.days.length, 5)
  assert.equal(week.startHour, 8)
  assert.equal(week.endHour, 18)
})

test('weekends appear only when a session falls on them', () => {
  const sat = c.buildWeek('2026-11-02', [session('s', '2026-11-07T15:00:00Z', '2026-11-07T16:00:00Z')], TZ)
  assert.equal(sat.days.length, 6)
  assert.equal(sat.days[5].weekday, 'Sat')
  const sun = c.buildWeek('2026-11-02', [session('u', '2026-11-08T15:00:00Z', '2026-11-08T16:00:00Z')], TZ)
  assert.equal(sun.days.length, 7)
  assert.equal(sun.end, '2026-11-08')
})

test('sessions outside the week are ignored', () => {
  const week = c.buildWeek('2026-11-02', [session('x', '2026-11-10T15:00:00Z', '2026-11-10T16:00:00Z')], TZ)
  assert.equal(week.days.flatMap((d) => d.events).length, 0)
})

test('overlapping sessions share the row side by side; later ones reuse the full width', () => {
  const events = [
    { ...session('a', 'x', 'y'), startMin: 540, endMin: 600 },
    { ...session('b', 'x', 'y'), startMin: 570, endMin: 630 },
    { ...session('c', 'x', 'y'), startMin: 720, endMin: 780 },
  ]
  const placed = Object.fromEntries(c.layoutDay(events).map((e) => [e.id, e]))
  assert.deepEqual([placed.a.lane, placed.a.lanes], [0, 2])
  assert.deepEqual([placed.b.lane, placed.b.lanes], [1, 2])
  assert.deepEqual([placed.c.lane, placed.c.lanes], [0, 1])
})

test('a session running past midnight is cut at the end of its day and tiny sessions stay visible', () => {
  const week = c.buildWeek('2026-11-02', [
    session('late', '2026-11-03T02:00:00Z', '2026-11-03T14:00:00Z'), // Mon 9 pm -> Tue 9 am
    session('zero', '2026-11-04T15:00:00Z', '2026-11-04T15:00:00Z'),
  ], TZ)
  assert.equal(week.days[0].events[0].endMin, 1440)
  assert.equal(week.days[2].events[0].endMin - week.days[2].events[0].startMin, 15)
})

test('labels', () => {
  assert.equal(c.formatRange('2026-11-02', '2026-11-06'), 'Nov 2 – 6, 2026')
  assert.equal(c.formatRange('2026-10-26', '2026-11-01'), 'Oct 26 – Nov 1, 2026')
  assert.equal(c.formatRange('2026-12-28', '2027-01-01'), 'Dec 28, 2026 – Jan 1, 2027')
  assert.equal(c.hourLabel(0), '12 am')
  assert.equal(c.hourLabel(12), '12 pm')
  assert.equal(c.hourLabel(15), '3 pm')
  assert.equal(c.clockLabel(9 * 60 + 5), '9:05')
  assert.equal(c.clockLabel(13 * 60), '1:00')
  assert.equal(c.compactTimeLabel(9 * 60), '9a')
  assert.equal(c.compactTimeLabel(9 * 60 + 30), '9:30a')
  assert.equal(c.compactTimeLabel(12 * 60), '12p')
  assert.equal(c.compactTimeLabel(14 * 60 + 15), '2:15p')
})

test('addMonths navigates calendar months and years', () => {
  assert.equal(c.addMonths('2026-11', 1), '2026-12')
  assert.equal(c.addMonths('2026-12', 1), '2027-01')
  assert.equal(c.addMonths('2026-01', -1), '2025-12')
  assert.equal(c.addMonths('2026-06', 0), '2026-06')
})

test('buildMonth generates complete grid with sessions assigned to correct days', () => {
  // December 2026: Dec 1 is Tuesday, Dec 31 is Thursday.
  // The grid starts on Monday Nov 30 and ends on Sunday Jan 3 (5 weeks * 7 = 35 days).
  const month = c.buildMonth('2026-12-15', [
    session('m1', '2026-12-01T14:30:00Z', '2026-12-01T15:30:00Z'), // Dec 1: 9:30 am in Toronto
    session('m2', '2026-12-15T15:00:00Z', '2026-12-15T16:00:00Z'), // Dec 15: 10:00 am
    session('outside', '2027-01-20T15:00:00Z', '2027-01-20T16:00:00Z'),
  ], TZ, '2026-12-15')

  assert.equal(month.monthKey, '2026-12')
  assert.equal(month.title, 'December 2026')
  assert.equal(month.days.length % 7, 0)
  assert.equal(month.days[0].date, '2026-11-30')
  assert.equal(month.days[0].isCurrentMonth, false)

  const dec1 = month.days.find((d) => d.date === '2026-12-01')
  assert.ok(dec1)
  assert.equal(dec1.isCurrentMonth, true)
  assert.equal(dec1.day, '1')
  assert.equal(dec1.sessions.length, 1)
  assert.equal(dec1.sessions[0].id, 'm1')
  assert.equal(dec1.sessions[0].startMin, 9 * 60 + 30)

  const dec15 = month.days.find((d) => d.date === '2026-12-15')
  assert.ok(dec15)
  assert.equal(dec15.isToday, true)
  assert.equal(dec15.sessions.length, 1)
  assert.equal(dec15.sessions[0].id, 'm2')
})
