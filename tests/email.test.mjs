import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const templates = loadTypescript(path('src/lib/email-templates.ts'))
const mail = loadTypescript(path('src/lib/email.ts'), { 'server-only': {} })

const withEnv = async (env, fn) => {
  const saved = {}
  for (const k of Object.keys(env)) saved[k] = process.env[k]
  Object.assign(process.env, env)
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete process.env[k]
  try {
    return await fn()
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
}
const message = { to: 'a@example.test', subject: 'S', html: '<p>H</p>', text: 'T' }

test('without a key nothing is sent and the result says why', async () => {
  await withEnv({ RESEND_API_KEY: undefined, EMAIL_FROM: undefined }, async () => {
    assert.equal(mail.emailConfigured(), false)
    const r = await mail.sendEmail(message)
    assert.equal(r.sent, false)
    assert.equal(r.reason, 'not_configured')
  })
})

test('a configured send posts to Resend with the key, sender and only the given recipient', async () => {
  const realFetch = globalThis.fetch
  let call
  globalThis.fetch = async (url, init) => {
    call = { url, init }
    return new Response(JSON.stringify({ id: 'email_1' }), { status: 200 })
  }
  try {
    await withEnv({ RESEND_API_KEY: 're_test', EMAIL_FROM: 'Doodlepad <invites@mail.example.test>', EMAIL_REPLY_TO: 'help@example.test' }, async () => {
      assert.equal(mail.emailConfigured(), true)
      const r = await mail.sendEmail(message)
      assert.deepEqual(r, { sent: true, id: 'email_1' })
      assert.equal(call.url, 'https://api.resend.com/emails')
      assert.equal(call.init.headers.Authorization, 'Bearer re_test')
      const body = JSON.parse(call.init.body)
      assert.deepEqual(body.to, ['a@example.test'])
      assert.equal(body.from, 'Doodlepad <invites@mail.example.test>')
      assert.equal(body.reply_to, 'help@example.test')
    })
  } finally {
    globalThis.fetch = realFetch
  }
})

test('a rejection or an unreachable service is reported without leaking the key', async () => {
  const realFetch = globalThis.fetch
  const realError = console.error
  const logged = []
  console.error = (...a) => logged.push(a.join(' '))
  try {
    await withEnv({ RESEND_API_KEY: 're_secret', EMAIL_FROM: 'x@example.test' }, async () => {
      globalThis.fetch = async () => new Response(JSON.stringify({ name: 'validation_error', message: 'bad from' }), { status: 422 })
      const rejected = await mail.sendEmail(message)
      assert.equal(rejected.sent, false)
      assert.equal(rejected.reason, 'rejected')
      globalThis.fetch = async () => {
        throw new Error('network down')
      }
      const down = await mail.sendEmail(message)
      assert.equal(down.reason, 'unreachable')
      assert.equal(JSON.stringify([rejected, down, logged]).includes('re_secret'), false)
    })
  } finally {
    globalThis.fetch = realFetch
    console.error = realError
  }
})

test('invitation email names the school and role, links once, and escapes school names', () => {
  const m = templates.invitationEmail({
    schoolName: 'Sunny <b>Days</b> & "Co"',
    role: 'parent',
    url: 'https://app.example.test/join?token=abc_-123',
    email: 'p@example.test',
    days: 14,
  })
  assert.match(m.subject, /invited you to Doodlepad/)
  assert.equal(m.html.includes('<b>Days</b>'), false)
  assert.ok(m.html.includes('Sunny &lt;b&gt;Days&lt;/b&gt; &amp; &quot;Co&quot;'))
  assert.ok(m.html.includes('href="https://app.example.test/join?token=abc_-123"'))
  assert.ok(m.text.includes('https://app.example.test/join?token=abc_-123'))
  assert.ok(m.text.includes('a parent'))
  assert.ok(m.text.includes('14 days'))
  const teacher = templates.invitationEmail({ schoolName: '', role: 'teacher_guide', url: 'u', email: 'g@example.test', days: 14 })
  assert.ok(teacher.subject.startsWith('Your school invited'))
  assert.ok(teacher.text.includes('a teacher'))
})

test('operator welcome email includes portal link, school name, and temporary password', () => {
  const m = templates.operatorWelcomeEmail({
    schoolName: 'Oak Tree Microschool',
    contactName: 'Sarah Connor',
    email: 'sarah@oaktree.org',
    temporaryPassword: 'Doodlepad-xyz123!',
    loginUrl: 'https://school.doodlepad.ai/login',
  })
  assert.match(m.subject, /Oak Tree Microschool portal is ready/)
  assert.ok(m.text.includes('Sarah Connor'))
  assert.ok(m.text.includes('Doodlepad-xyz123!'))
  assert.ok(m.text.includes('https://school.doodlepad.ai/login'))
  assert.ok(m.html.includes('Oak Tree Microschool'))
  assert.ok(m.html.includes('Doodlepad-xyz123!'))
})
