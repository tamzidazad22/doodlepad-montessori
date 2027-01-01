import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const v = loadTypescript(fileURLToPath(new URL('../src/lib/parent-view.ts', import.meta.url)))
const nav = loadTypescript(fileURLToPath(new URL('../src/lib/navigation.ts', import.meta.url)), {})

const now = new Date('2026-11-03T14:00:00Z') // 09:00 in Toronto
test('greeting follows the time of day', () => {
  assert.equal(v.greeting(8), 'Good morning')
  assert.equal(v.greeting(13), 'Good afternoon')
  assert.equal(v.greeting(20), 'Good evening')
})

test('times are written in the session time zone', () => {
  assert.equal(v.whenLabel('2026-11-03T15:00:00Z', 'America/Toronto', now), 'Today, 10:00')
  assert.equal(v.whenLabel('2026-11-04T14:30:00Z', 'America/Toronto', now), 'Tomorrow, 09:30')
  assert.match(v.whenLabel('2026-11-05T14:30:00Z', 'America/Toronto', now), /^Thursday, 09:30$/)
  assert.equal(v.timeRange('2026-11-03T15:00:00Z', '2026-11-03T16:30:00Z', 'America/Toronto'), '10:00–11:30')
})

test('attendance counts only marked days and treats late as attended', () => {
  const rec = (n, attendance, day) => ({ student_id: n, date: `2026-10-${day}`, attendance, starts_at: `2026-10-${day}T10:00:00Z` })
  const records = [
    rec('maya', 'present', '10'),
    rec('maya', 'late', '11'),
    rec('maya', 'absent', '12'),
    rec('maya', 'excused', '13'),
    rec('maya', 'unknown', '14'),
    rec('leo', 'present', '10'),
  ]
  assert.deepEqual(v.attendanceSummary(records, 'maya'), { total: 4, attended: 2, late: 1, absent: 1, excused: 1 })
  assert.equal(v.attendanceSummary(records, 'nobody').total, 0)
  assert.equal(v.attendanceSummary(records, 'maya', 2).total, 2)
})

test('attention lists forms first, then open invoices by due date, and nothing when caught up', () => {
  const invoice = (id, due, status = 'sent') => ({ id, title: `Bill ${id}`, amount: 120, currency: 'GBP', due_date: due, status })
  const items = v.attentionItems({
    unansweredForms: 2,
    today: '2026-11-03',
    invoices: [invoice('b', '2026-11-20'), invoice('a', '2026-11-01'), invoice('paid', '2026-10-01', 'paid'), invoice('c', null)],
  })
  assert.deepEqual(items.map((i) => i.key), ['forms', 'invoice-a', 'invoice-b'])
  assert.equal(items[0].text, '2 forms need your answers')
  assert.match(items[1].note, /^Was due/)
  assert.match(items[2].note, /^Due/)
  assert.ok(items[1].text.includes('£120.00'))
  assert.deepEqual(v.attentionItems({ unansweredForms: 0, invoices: [], today: '2026-11-03' }), [])
  assert.equal(v.attentionItems({ unansweredForms: 1, invoices: [], today: '2026-11-03' })[0].text, '1 form needs your answers')
})

test('parent navigation has a section for each page', () => {
  const groups = nav.primaryNavigation('parent')
  assert.deepEqual(
    groups.map((g) => g.groupTitle),
    ['My Child', 'Family & School'],
  )
  const links = groups.flatMap((g) => g.links)
  assert.deepEqual(links.map((l) => l.label), ['Home', 'Daily Feed', 'Messages', 'Newsletters & Outreach', 'Forms', 'Billing', 'Parent Education', 'My Family'])
  for (const l of links) assert.equal(nav.navigationSection('parent', l.href, ''), l.section, l.href)
})

test('the child filter only accepts a child of this family', () => {
  const kids = [{ id: 'maya' }, { id: 'leo' }]
  assert.equal(v.pickChild('leo', kids), 'leo')
  assert.equal(v.pickChild('someone-elses-child', kids), null)
  assert.equal(v.pickChild(undefined, kids), null)
  assert.equal(v.pickChild('', kids), null)
})
