import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const templates = loadTypescript(file('src/lib/email-templates.ts'))
const reminders = loadTypescript(file('src/lib/invoice-reminders.ts'))
const badges = loadTypescript(file('src/lib/badges.ts'))

const base = {
  schoolName: 'XYZ Kindergarten',
  title: 'Tuition for December 2026',
  amount: 900.2,
  currency: 'USD',
  dueDate: '2026-12-01',
  url: 'https://app.test/parents/billing',
}

test('the new invoice email names the school, amount, due date and links to billing', () => {
  const m = templates.invoiceEmail({ kind: 'new', ...base })
  assert.equal(m.subject, 'XYZ Kindergarten: new invoice, Tuition for December 2026')
  for (const part of ['$900.20', 'December 1, 2026', 'https://app.test/parents/billing'])
    assert.ok(m.text.includes(part) && m.html.includes(part), part)
})

test('reminder subjects say what is wrong, and invoice text is escaped', () => {
  assert.match(templates.invoiceEmail({ kind: 'due_soon', ...base }).subject, /due soon/)
  assert.match(templates.invoiceEmail({ kind: 'overdue', ...base }).subject, /overdue/)
  const m = templates.invoiceEmail({ kind: 'new', ...base, title: '<b>Fees</b>', dueDate: null })
  assert.ok(!m.html.includes('<b>Fees</b>'))
  assert.ok(!m.text.includes('Due:'))
})

const inv = (o) => ({ due_date: '2026-12-01', sent_at: '2026-11-20T00:00:00Z', due_reminder_at: null, overdue_reminder_at: null, ...o })
const now = new Date('2026-11-30T12:00:00Z')

test('addDays crosses month and year ends', () => {
  assert.equal(reminders.addDays('2026-11-30', 1), '2026-12-01')
  assert.equal(reminders.addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(reminders.addDays('2026-03-01', -1), '2026-02-28')
})

test('a due-soon reminder goes out in the last three days, once', () => {
  assert.equal(reminders.reminderDue(inv({}), '2026-11-28', now), 'due_soon')
  assert.equal(reminders.reminderDue(inv({}), '2026-12-01', now), 'due_soon')
  assert.equal(reminders.reminderDue(inv({}), '2026-11-27', now), null)
  assert.equal(reminders.reminderDue(inv({ due_reminder_at: '2026-11-28T00:00:00Z' }), '2026-11-29', now), null)
})

test('an overdue reminder goes out three days after the due date, once, even if a day was missed', () => {
  assert.equal(reminders.reminderDue(inv({}), '2026-12-03', now), null)
  assert.equal(reminders.reminderDue(inv({}), '2026-12-04', now), 'overdue')
  assert.equal(reminders.reminderDue(inv({}), '2026-12-20', now), 'overdue')
  assert.equal(reminders.reminderDue(inv({ overdue_reminder_at: '2026-12-04T00:00:00Z' }), '2026-12-10', now), null)
})

test('no reminder without a due date or for an invoice sent in the last day', () => {
  assert.equal(reminders.reminderDue(inv({ due_date: null }), '2026-12-04', now), null)
  assert.equal(reminders.reminderDue(inv({ sent_at: '2026-11-30T06:00:00Z' }), '2026-11-30', now), null)
})

test('badge text caps at 9+ and only known areas are accepted', () => {
  assert.equal(badges.badgeText(3), '3')
  assert.equal(badges.badgeText(10), '9+')
  assert.equal(badges.isSeenArea('billing'), true)
  assert.equal(badges.isSeenArea('settings'), false)
})

// emailInvoices with a fake database and a fake mailer.
function mailer(sendResults) {
  const sent = []
  return {
    sent,
    mod: loadTypescript(file('src/lib/invoice-mail-server.ts'), {
      'server-only': {},
      '@/lib/invoice-coverage': loadTypescript(file('src/lib/invoice-coverage.ts')),
      '@/lib/payments': loadTypescript(file('src/lib/payments.ts')),
      '@/lib/email': {
        emailConfigured: () => true,
        sendEmail: async (m) => (sent.push(m), sendResults.shift() ?? { sent: true, id: 'x' }),
      },
      '@/lib/email-templates': templates,
      '@/lib/school-profile': {
        getSchoolProfile: async () => ({ name: 'XYZ', logoUrl: null, contactEmail: 'office@xyz.test' }),
      },
    }),
  }
}
function db(rows, updates) {
  return {
    from: () => {
      let filtered = rows
      const q = {
        select: () => q,
        eq: (k, v) => ((filtered = filtered.filter((r) => r[k] === v)), q),
        in: (k, v) => ((filtered = filtered.filter((r) => v.includes(r[k]))), q),
        update: (patch) => ({ eq: async (_k, id) => (updates.push({ id, patch }), {}) }),
        then: (resolve) => resolve({ data: filtered }),
      }
      return q
    },
  }
}
const rowsOf = () => [
  { id: 'a', school_id: 's', status: 'sent', title: 'T', amount: 100, currency: 'USD', due_date: '2026-12-01', parent_email: 'P@x.test' },
  { id: 'b', school_id: 's', status: 'paid', title: 'T', amount: 100, currency: 'USD', due_date: null, parent_email: 'q@x.test' },
  { id: 'c', school_id: 'other', status: 'sent', title: 'T', amount: 100, currency: 'USD', due_date: null, parent_email: 'r@x.test' },
]

test('only open invoices of this school are emailed, replies go to the school, and each is marked', async () => {
  const { mod, sent } = mailer([])
  const updates = []
  const r = await mod.emailInvoices(db(rowsOf(), updates), 's', ['a', 'b', 'c'], 'new', 'https://app.test')
  assert.deepEqual(r, { sent: 1, failed: 0 })
  assert.equal(sent[0].to, 'p@x.test')
  assert.equal(sent[0].replyTo, 'office@xyz.test')
  assert.ok(sent[0].text.includes('https://app.test/parents/billing'))
  assert.equal(updates.length, 1)
  assert.deepEqual(Object.keys(updates[0].patch), ['emailed_at'])
})

test('a failed send is not marked, so it is tried again next time', async () => {
  const { mod } = mailer([{ sent: false, reason: 'rejected', message: 'no' }])
  const updates = []
  const r = await mod.emailInvoices(db(rowsOf(), updates), 's', ['a'], 'overdue', 'https://app.test')
  assert.deepEqual(r, { sent: 0, failed: 1 })
  assert.equal(updates.length, 0)
})

test('a reminder also stamps the last-reminder time that limits manual reminders', async () => {
  const { mod } = mailer([])
  const updates = []
  await mod.emailInvoices(db(rowsOf(), updates), 's', ['a'], 'due_soon', 'https://app.test')
  assert.deepEqual(Object.keys(updates[0].patch).sort(), ['due_reminder_at', 'last_reminder_at'])
})

test('a class announcement email names the class, and a school one does not', () => {
  const input = { schoolName: 'XYZ', title: 'Trip', body: 'Pack lunch', url: 'https://app.test/parents' }
  const forClass = templates.announcementEmail({ ...input, className: 'Explorers <3' })
  assert.ok(forClass.text.includes('for Explorers <3'))
  assert.ok(forClass.html.includes('Explorers &lt;3'))
  assert.ok(!templates.announcementEmail(input).text.includes(' for '))
})

test('new invoices covered by family credit still email the coverage dates and credit applied', async () => {
  const { mod, sent } = mailer([])
  const rows = [
    {
      id: 'covered', school_id: 's', status: 'paid', payment_method: 'family_credit',
      title: 'Tuition', amount: 0, credit_applied_amount: 950, currency: 'USD',
      period_start: '2026-12-01', period_end: '2026-12-31', parent_email: 'p@example.test',
    },
  ]
  assert.deepEqual(await mod.emailInvoices(db(rows, []), 's', ['covered'], 'new', 'https://app.test'), {
    sent: 1, failed: 0,
  })
  assert.match(sent[0].text, /Coverage Period: Dec 1, 2026 – Dec 31, 2026/)
  assert.match(sent[0].text, /Family credit applied: \$950\.00/)
  assert.doesNotMatch(sent[0].text, /View and pay/)
})
