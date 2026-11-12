import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const payments = loadTypescript(file('src/lib/payments.ts'))
const billing = loadTypescript(file('src/lib/recurring-billing.ts'))
const s = loadTypescript(file('src/lib/school-settings.ts'), {
  '@/lib/payments': payments,
  '@/lib/recurring-billing': billing,
})

const good = { name: '  XYZ Kindergarten ', time_zone: 'Asia/Dhaka', currency: 'GBP', payment_instructions: ' Bank transfer\nRef: family name ' }

test('valid settings are trimmed and only known fields are kept', () => {
  const r = s.parseSchoolSettings({ ...good, operator_id: 'evil', id: 'x' })
  assert.equal(r.ok, true)
  assert.deepEqual(r.value, {
    name: 'XYZ Kindergarten',
    time_zone: 'Asia/Dhaka',
    currency: 'GBP',
    payment_instructions: 'Bank transfer\nRef: family name',
    monthly_fee: null,
    invoice_reminders: true,
    invoice_generation_day: 25,
    contact_email: null,
    phone: null,
    address: null,
    website: null,
  })
})

test('empty payment instructions are stored as nothing', () => {
  assert.equal(s.parseSchoolSettings({ ...good, payment_instructions: '   ' }).value.payment_instructions, null)
  assert.equal(s.parseSchoolSettings({ ...good, payment_instructions: undefined }).value.payment_instructions, null)
})

test('bad names, time zones, currencies and long instructions are refused', () => {
  const bad = [
    null,
    { ...good, name: '   ' },
    { ...good, name: 'x'.repeat(s.NAME_MAX + 1) },
    { ...good, time_zone: 'Mars/Olympus' },
    { ...good, time_zone: '' },
    { ...good, time_zone: 42 },
    { ...good, currency: 'JPY' },
    { ...good, currency: undefined },
    { ...good, payment_instructions: 'x'.repeat(s.INSTRUCTIONS_MAX + 1) },
  ]
  for (const input of bad) assert.equal(s.parseSchoolSettings(input).ok, false, JSON.stringify(input))
})

test('time zone and currency checks', () => {
  for (const zone of ['America/Toronto', 'Europe/London', 'UTC', 'Asia/Dhaka']) assert.equal(s.isValidTimeZone(zone), true, zone)
  for (const zone of ['Nope/Zone', '', null, undefined]) assert.equal(s.isValidTimeZone(zone), false, String(zone))
  assert.equal(s.isSupportedCurrency('CAD'), true)
  assert.equal(s.isSupportedCurrency('cad'), false)
})

test('contact details are trimmed, validated and optional', () => {
  const r = s.parseSchoolSettings({ ...good, contact_email: ' Office@School.ORG ', phone: ' 555 0100 ', address: ' 1 Main St\nTown ', website: 'school.org' })
  assert.equal(r.ok, true)
  assert.deepEqual(
    [r.value.contact_email, r.value.phone, r.value.address, r.value.website],
    ['office@school.org', '555 0100', '1 Main St\nTown', 'https://school.org'],
  )
  const empty = s.parseSchoolSettings(good).value
  assert.deepEqual([empty.contact_email, empty.phone, empty.address, empty.website], [null, null, null, null])
  for (const bad of [
    { contact_email: 'not an email' },
    { phone: '1'.repeat(s.PHONE_MAX + 1) },
    { address: 'x'.repeat(s.ADDRESS_MAX + 1) },
    { website: 'javascript:alert(1)' },
    { website: 'localhost' },
    { website: 'ht!tp://x' },
  ])
    assert.equal(s.parseSchoolSettings({ ...good, ...bad }).ok, false, JSON.stringify(bad))
})

test('website addresses get a scheme, and the logo address points at the public bucket', () => {
  assert.equal(s.normalizeWebsite('school.org/'), 'https://school.org')
  assert.equal(s.normalizeWebsite('http://school.org/about'), 'http://school.org/about')
  assert.equal(s.normalizeWebsite('  '), '')
  assert.equal(s.schoolLogoUrl('abc/logo.png', 'https://x.supabase.co/'), 'https://x.supabase.co/storage/v1/object/public/school-logos/abc/logo.png')
  assert.equal(s.schoolLogoUrl(null, 'https://x.supabase.co'), null)
  assert.equal(s.schoolLogoUrl('abc/logo.png', undefined), null)
})

const kind = loadTypescript(file('src/lib/image-kind.ts'))
test('images are recognised by their contents, not their names', () => {
  const bytes = (...b) => new Uint8Array([...b, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  assert.equal(kind.imageKind(bytes(0x89, 0x50, 0x4e, 0x47)).ext, 'png')
  assert.equal(kind.imageKind(bytes(0xff, 0xd8, 0xff, 0xe0)).type, 'image/jpeg')
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20])
  assert.equal(kind.imageKind(webp).ext, 'webp')
  assert.equal(kind.imageKind(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null)
  assert.equal(kind.imageKind(new TextEncoder().encode('GIF89a......')), null)
  assert.equal(kind.imageKind(new Uint8Array([])), null)
})

const templates = loadTypescript(file('src/lib/email-templates.ts'))
test('emails show the school logo only when there is one', () => {
  const base = { schoolName: 'XYZ', title: 'Hi', body: 'b', url: 'https://x.test' }
  assert.ok(!templates.announcementEmail(base).html.includes('<img'))
  const withLogo = templates.announcementEmail({ ...base, logoUrl: 'https://cdn.test/a"b.png' }).html
  assert.ok(withLogo.includes('<img src="https://cdn.test/a&quot;b.png"'))
  const invite = templates.invitationEmail({ schoolName: 'XYZ', role: 'parent', url: 'https://x.test', email: 'p@x.test', days: 14, logoUrl: 'https://cdn.test/l.png' })
  assert.ok(invite.html.includes('https://cdn.test/l.png'))
})

test('the monthly fee is optional and must be a positive amount with at most two decimals', () => {
  const fee = (monthly_fee) => s.parseSchoolSettings({ ...good, monthly_fee })
  assert.equal(fee(undefined).value.monthly_fee, null)
  assert.equal(fee('').value.monthly_fee, null)
  assert.equal(fee('450').value.monthly_fee, 450)
  assert.equal(fee(450.5).value.monthly_fee, 450.5)
  for (const bad of ['0', '-5', '12.345', 'abc', '1000000']) assert.equal(fee(bad).ok, false, bad)
})

test('invoice reminders are on unless switched off', () => {
  assert.equal(s.parseSchoolSettings(good).value.invoice_reminders, true)
  assert.equal(s.parseSchoolSettings({ ...good, invoice_reminders: false }).value.invoice_reminders, false)
})

test('the day invoices are prepared defaults to the 25th and must be a day from 1 to 28', () => {
  const day = (invoice_generation_day) => s.parseSchoolSettings({ ...good, invoice_generation_day })
  assert.equal(day(undefined).value.invoice_generation_day, 25)
  assert.equal(day('').value.invoice_generation_day, 25)
  assert.equal(day('10').value.invoice_generation_day, 10)
  assert.equal(day(1).value.invoice_generation_day, 1)
  assert.equal(day(28).value.invoice_generation_day, 28)
  for (const bad of [0, 29, 31, -3, 12.5, 'soon'])
    assert.equal(day(bad).ok, false, String(bad))
})

test('the recurring tuition switch is kept only when the form sends it', () => {
  assert.equal('recurring_enabled' in s.parseSchoolSettings(good).value, false)
  assert.equal(s.parseSchoolSettings({ ...good, recurring_enabled: true }).value.recurring_enabled, true)
  assert.equal(s.parseSchoolSettings({ ...good, recurring_enabled: false }).value.recurring_enabled, false)
  assert.equal('recurring_enabled' in s.parseSchoolSettings({ ...good, recurring_enabled: 'yes' }).value, false)
})
