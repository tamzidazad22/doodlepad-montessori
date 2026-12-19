import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const ts = loadTypescript(file('src/lib/timesheets.ts'))
const at = loadTypescript(file('src/lib/attendance-timeclock.ts'))

test('TimeCategory includes non-instructional categories in TIME_CATEGORY_LABELS', () => {
  const labels = ts.TIME_CATEGORY_LABELS
  assert.equal(labels.admin, 'Admin')
  assert.equal(labels.farm, 'Farm')
  assert.equal(labels.media, 'Media')
  assert.equal(labels.substitute, 'Substitutes')
  assert.equal(labels.professional_development, 'Professional Development')
  assert.equal(labels.teaching, 'Teaching')
  assert.equal(labels.prep, 'Prep')
  assert.equal(labels.meeting, 'Meeting')
  assert.equal(labels.field_trip, 'Field Trip')
})

test('NON_INSTRUCTIONAL_CATEGORIES exports the five non-instructional types', () => {
  const cats = ts.NON_INSTRUCTIONAL_CATEGORIES
  assert.ok(Array.isArray(cats))
  assert.equal(cats.length, 5)
  assert.ok(cats.includes('admin'))
  assert.ok(cats.includes('farm'))
  assert.ok(cats.includes('media'))
  assert.ok(cats.includes('substitute'))
  assert.ok(cats.includes('professional_development'))
})

test('aggregateTimesheet tracks non-instructional category hours separately', () => {
  const entries = [
    { id: 'ni-1', staffId: 'staff-a', date: '2026-12-01', category: 'admin', hours: 2 },
    { id: 'ni-2', staffId: 'staff-a', date: '2026-12-01', category: 'farm', hours: 3 },
    { id: 'ni-3', staffId: 'staff-a', date: '2026-12-02', category: 'media', hours: 1.5 },
    { id: 'ni-4', staffId: 'staff-a', date: '2026-12-02', category: 'substitute', hours: 4 },
    { id: 'ni-5', staffId: 'staff-a', date: '2026-12-03', category: 'professional_development', hours: 2.5 },
    { id: 'ni-6', staffId: 'staff-a', date: '2026-12-03', category: 'teaching', hours: 5 },
  ]

  const timesheet = ts.aggregateTimesheet(entries, {
    staffId: 'staff-a',
    staffName: 'Garden Guide',
    payPeriodStart: '2026-11-30',
    payPeriodEnd: '2026-12-06',
    hourlyRate: 25,
  })

  assert.equal(timesheet.adminHours, 2)
  assert.equal(timesheet.farmHours, 3)
  assert.equal(timesheet.mediaHours, 1.5)
  assert.equal(timesheet.substituteHours, 4)
  assert.equal(timesheet.professionalDevelopmentHours, 2.5)
  assert.equal(timesheet.teachingHours, 5)
  assert.equal(timesheet.totalHours, 18)
  assert.equal(timesheet.regularHours, 18)
  assert.equal(timesheet.overtimeHours, 0)
  assert.equal(timesheet.grossPay, 18 * 25)
})

test('aggregateTimesheet includes non-instructional hours in overtime calculation', () => {
  const entries = [
    { id: 'ot-a1', staffId: 'staff-b', date: '2026-12-01', category: 'teaching', hours: 30 },
    { id: 'ot-a2', staffId: 'staff-b', date: '2026-12-02', category: 'admin', hours: 8 },
    { id: 'ot-a3', staffId: 'staff-b', date: '2026-12-03', category: 'farm', hours: 5 },
  ]

  const timesheet = ts.aggregateTimesheet(entries, {
    staffId: 'staff-b',
    staffName: 'Farm Guide',
    payPeriodStart: '2026-11-30',
    payPeriodEnd: '2026-12-06',
    hourlyRate: 30,
  })

  assert.equal(timesheet.totalHours, 43)
  assert.equal(timesheet.regularHours, 40)
  assert.equal(timesheet.overtimeHours, 3)
  assert.equal(timesheet.grossPay, 40 * 30 + 3 * 45)
})

test('formatEntryCategory extracts category from note prefix', () => {
  assert.equal(at.formatEntryCategory('[Category:admin] Morning admin work'), 'admin')
  assert.equal(at.formatEntryCategory('[Category:farm]'), 'farm')
  assert.equal(at.formatEntryCategory('[Category:professional_development] Training'), 'professional_development')
  assert.equal(at.formatEntryCategory('Regular note without category'), null)
  assert.equal(at.formatEntryCategory(null), null)
  assert.equal(at.formatEntryCategory(undefined), null)
  assert.equal(at.formatEntryCategory(''), null)
})

test('parseEntryCategory prefers explicit category field over note-encoded', () => {
  const withField = { category: 'media', note: '[Category:admin] note', school_id: 's', staff_member_id: 'm', clock_in_at: '' }
  assert.equal(at.parseEntryCategory(withField), 'media')

  const noteOnly = { category: null, note: '[Category:farm] fieldwork', school_id: 's', staff_member_id: 'm', clock_in_at: '' }
  assert.equal(at.parseEntryCategory(noteOnly), 'farm')

  const neither = { note: 'plain note', school_id: 's', staff_member_id: 'm', clock_in_at: '' }
  assert.equal(at.parseEntryCategory(neither), null)
})

test('getCategoryBadgeColor returns appropriate badge class for each category', () => {
  assert.match(at.getCategoryBadgeColor('admin'), /bg-blue/)
  assert.match(at.getCategoryBadgeColor('farm'), /bg-lime/)
  assert.match(at.getCategoryBadgeColor('media'), /bg-purple/)
  assert.match(at.getCategoryBadgeColor('substitute'), /bg-orange/)
  assert.match(at.getCategoryBadgeColor('professional_development'), /bg-indigo/)
  assert.match(at.getCategoryBadgeColor('teaching'), /bg-emerald/)
  assert.match(at.getCategoryBadgeColor(null), /bg-slate/)
  assert.match(at.getCategoryBadgeColor(undefined), /bg-slate/)
  assert.match(at.getCategoryBadgeColor('unknown_cat'), /bg-slate/)
})

test('getCategoryLabel returns human-readable label for each category', () => {
  assert.equal(at.getCategoryLabel('admin'), 'Admin')
  assert.equal(at.getCategoryLabel('farm'), 'Farm')
  assert.equal(at.getCategoryLabel('media'), 'Media')
  assert.equal(at.getCategoryLabel('substitute'), 'Substitutes')
  assert.equal(at.getCategoryLabel('professional_development'), 'Professional Development')
  assert.equal(at.getCategoryLabel(null), 'Standard')
  assert.equal(at.getCategoryLabel(undefined), 'Standard')
  assert.equal(at.getCategoryLabel('custom_thing'), 'custom_thing')
})
