import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

// Schedule-send tests. Pure functions and source-text checks only: nothing here sends email or
// touches a network or a database.

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const src = (p) => readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')

const calendar = loadTypescript(file('src/lib/week-calendar.ts'))
const s = loadTypescript(file('src/lib/newsletter-schedule.ts'), { '@/lib/week-calendar': calendar })

const TORONTO = 'America/Toronto'
const ID = '11111111-1111-4111-8111-111111111111'

function withEnv(values, run) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]))
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  return Promise.resolve()
    .then(run)
    .finally(() => {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
      }
    })
}

function request(url, { method = 'GET', headers = {} } = {}) {
  const req = new Request(url, { method, headers })
  Object.defineProperty(req, 'nextUrl', { value: new URL(url) })
  return req
}

test('zonedTimeToUtc converts school-local time, winter and summer', () => {
  assert.equal(s.zonedTimeToUtc('2026-12-07', '08:00', TORONTO).toISOString(), '2026-12-07T13:00:00.000Z')
  assert.equal(s.zonedTimeToUtc('2026-07-06', '08:00', TORONTO).toISOString(), '2026-07-06T12:00:00.000Z')
  assert.equal(s.zonedTimeToUtc('2026-12-07', '12:00', 'Asia/Dhaka').toISOString(), '2026-12-07T06:00:00.000Z')
  assert.equal(s.zonedTimeToUtc('2026-12-07', '12:00', 'UTC').toISOString(), '2026-12-07T12:00:00.000Z')
})

test('zonedTimeToUtc handles daylight saving changes', () => {
  // Spring forward 2026-03-08 in Toronto: 02:30 does not exist.
  assert.equal(s.zonedTimeToUtc('2026-03-08', '02:30', TORONTO), null)
  assert.equal(s.zonedTimeToUtc('2026-03-08', '03:30', TORONTO).toISOString(), '2026-03-08T07:30:00.000Z')
  // Fall back 2026-11-01: 01:30 happens twice; either instant is acceptable, and it round-trips.
  const d = s.zonedTimeToUtc('2026-11-01', '01:30', TORONTO)
  assert.ok(['2026-11-01T05:30:00.000Z', '2026-11-01T06:30:00.000Z'].includes(d.toISOString()))
  assert.equal(s.zonedTimeToUtc('2026-11-01', '08:00', TORONTO).toISOString(), '2026-11-01T13:00:00.000Z')
})

test('zonedTimeToUtc rejects malformed input', () => {
  assert.equal(s.zonedTimeToUtc('2026-13-40', '08:00', TORONTO), null)
  assert.equal(s.zonedTimeToUtc('2026-12-07', '8am', TORONTO), null)
  assert.equal(s.zonedTimeToUtc('2026-12-07', '24:00', TORONTO), null)
})

const NOW = new Date('2026-12-04T23:00:00Z') // Friday 6:00 PM in Toronto

test('validateSchedule: future, not too far, real time', () => {
  const ok = s.validateSchedule({ date: '2026-12-07', time: '08:00', timeZone: TORONTO }, NOW)
  assert.deepEqual(ok, { ok: true, scheduledFor: '2026-12-07T13:00:00.000Z' })
  assert.match(s.validateSchedule({ date: '2026-12-04', time: '17:00', timeZone: TORONTO }, NOW).error, /future/)
  assert.match(s.validateSchedule({ date: '2026-12-04', time: '18:01', timeZone: TORONTO }, NOW).error, /future/) // inside the lead time
  assert.equal(s.validateSchedule({ date: '2026-12-04', time: '18:05', timeZone: TORONTO }, NOW).ok, true)
  assert.match(s.validateSchedule({ date: '2027-03-30', time: '08:00', timeZone: TORONTO }, NOW).error, /90 days/)
  assert.equal(s.validateSchedule({ date: '2027-03-01', time: '08:00', timeZone: TORONTO }, NOW).ok, true)
  assert.match(s.validateSchedule({ date: '', time: '', timeZone: TORONTO }, NOW).error, /date and a time/)
  assert.match(s.validateSchedule({ date: 5, time: null, timeZone: TORONTO }, NOW).error, /date and a time/)
  assert.match(s.validateSchedule({ date: '2027-03-14', time: '02:30', timeZone: TORONTO }, NOW).error, /clocks change/)
})

test('presets: next Monday 8:00 AM and next Wednesday 12:00 PM in the school zone', () => {
  const p = s.schedulePresets(TORONTO, NOW)
  assert.deepEqual(p.map((x) => [x.id, x.date, x.time, x.label]), [
    ['monday-morning', '2026-12-07', '08:00', 'Next Monday at 8:00 AM'],
    ['wednesday-noon', '2026-12-09', '12:00', 'Next Wednesday at 12:00 PM'],
  ])
  // Monday 9:00 AM local: today's 8:00 has passed, so it rolls to the following Monday.
  const monday9 = new Date('2026-12-07T14:00:00Z')
  assert.equal(s.schedulePresets(TORONTO, monday9)[0].date, '2026-12-14')
  // The same instant is already Tuesday in Dhaka, so "next Monday" is a week later there.
  assert.equal(s.schedulePresets('Asia/Dhaka', NOW)[0].date, '2026-12-07')
  // Every preset validates.
  for (const x of s.schedulePresets(TORONTO, NOW)) assert.equal(s.validateSchedule({ ...x, timeZone: TORONTO }, NOW).ok, true)
})

test('formatting and prefill use the school zone', () => {
  assert.equal(s.formatScheduledFor('2026-12-07T13:00:00.000Z', TORONTO), 'Mon, Dec 7 at 8:00 AM EST')
  assert.deepEqual(s.toDateAndTime('2026-12-07T13:00:00.000Z', TORONTO), { date: '2026-12-07', time: '08:00' })
  assert.equal(s.toDateAndTime('nope', TORONTO), null)
  assert.match(s.zoneLabel(TORONTO, NOW), /Eastern Standard Time \(America\/Toronto\)/)
})

test('selectDue: only scheduled rows whose time has come, oldest first, limited', () => {
  const now = new Date('2026-12-07T13:00:00Z')
  const rows = [
    { id: 'a', status: 'scheduled', scheduled_for: '2026-12-07T13:00:00Z' },
    { id: 'b', status: 'scheduled', scheduled_for: '2026-12-07T12:00:00Z' },
    { id: 'c', status: 'scheduled', scheduled_for: '2026-12-07T13:00:01Z' },
    { id: 'd', status: 'sent', scheduled_for: '2026-12-01T13:00:00Z' },
    { id: 'e', status: 'failed', scheduled_for: '2026-12-01T13:00:00Z' },
    { id: 'f', status: 'sending', scheduled_for: '2026-12-01T13:00:00Z' },
    { id: 'g', status: 'draft', scheduled_for: null },
    { id: 'h', status: 'scheduled', scheduled_for: '2026-12-06T13:00:00Z' },
  ]
  assert.deepEqual(s.selectDue(rows, now).map((r) => r.id), ['h', 'b', 'a'])
  assert.deepEqual(s.selectDue(rows, now, 2).map((r) => r.id), ['h', 'b'])
  assert.deepEqual(s.selectDue(rows, now, 0), [])
})

test('stale sending claims and retry policy', () => {
  const now = new Date('2026-12-07T13:30:00Z')
  assert.equal(s.isStaleSending({ status: 'sending', send_claimed_at: '2026-12-07T13:05:00Z' }, now), true)
  assert.equal(s.isStaleSending({ status: 'sending', send_claimed_at: '2026-12-07T13:25:00Z' }, now), false)
  assert.equal(s.isStaleSending({ status: 'sending', send_claimed_at: null }, now), true)
  assert.equal(s.isStaleSending({ status: 'scheduled', send_claimed_at: null }, now), false)
  assert.equal(s.afterFailure(1, true), 'scheduled')
  assert.equal(s.afterFailure(s.MAX_SEND_ATTEMPTS, true), 'failed')
  assert.equal(s.afterFailure(1, false), 'failed')
})

test('request parsing ignores tenancy fields and demands id and version', () => {
  const ok = s.parseScheduleRequest({ id: ID, version: 2, date: '2026-12-07', time: '08:00', schoolId: 'x', timeZone: 'UTC' })
  assert.deepEqual(ok, { ok: true, value: { id: ID, version: 2, date: '2026-12-07', time: '08:00' } })
  assert.equal(s.parseScheduleRequest({ id: 'nope', version: 1, date: 'a', time: 'b' }).status, 400)
  assert.equal(s.parseScheduleRequest({ id: ID, version: 0, date: 'a', time: 'b' }).status, 409)
  assert.equal(s.parseScheduleRequest({ id: ID, version: 1 }).status, 422)
  assert.deepEqual(s.parseCancelRequest({ id: ID, version: 3 }), { ok: true, value: { id: ID, version: 3 } })
  assert.equal(s.parseCancelRequest(null).ok, false)
})

test('migration is additive, idempotent and keeps the table private', () => {
  const sql = src('../../supabase/migrations/20261215_newsletter_schedule_send.sql')
  for (const col of ['scheduled_for timestamptz', 'scheduled_by uuid', 'send_attempts integer NOT NULL DEFAULT 0', 'send_claimed_at timestamptz', 'last_error text'])
    assert.match(sql, new RegExp(`ADD COLUMN IF NOT EXISTS ${col}`))
  assert.match(sql, /DROP CONSTRAINT IF EXISTS newsletters_status_check/)
  assert.match(sql, /CHECK\(status IN \('draft','scheduled','sending','failed','sent'\)\)/)
  assert.match(sql, /CREATE INDEX IF NOT EXISTS newsletters_due/)
  assert.doesNotMatch(sql, /DROP TABLE|DROP COLUMN|CREATE POLICY|GRANT[^;]*\b(anon|authenticated)\b/)
})

test('cron: bearer secret, constant-time compare, guarded claim, invoices untouched, vercel hobby cron check', () => {
  const route = src('src/app/api/cron/newsletters/route.ts')
  assert.match(route, /CRON_SECRET/)
  assert.match(route, /timingSafeEqual/)
  assert.match(route, /status: 401/)
  const server = src('src/lib/newsletter-schedule-server.ts')
  assert.match(server, /\.eq\('status', 'scheduled'\)/)
  assert.match(server, /\.update\(\{\s*status: 'sending'/)
  const vercel = JSON.parse(src('vercel.json'))
  assert.deepEqual(vercel.crons, [{ path: '/api/cron/invoices', schedule: '0 6 * * *' }])
  assert.equal(vercel.crons.find((c) => c.path === '/api/cron/newsletters'), undefined)
})

test('QStash client publishes the delayed newsletter trigger and degrades safely', async () => {
  const publications = []
  const clients = []
  let failPublish = false
  class Client {
    constructor(options) {
      clients.push(options)
    }

    async publish(options) {
      publications.push(options)
      if (failPublish) throw new Error('QStash is unavailable')
      return { messageId: 'message-1' }
    }

    async publishJSON(options) {
      return this.publish(options)
    }
  }

  await withEnv({ QSTASH_TOKEN: 'qstash-token', CRON_SECRET: 'cron-secret' }, async () => {
    const qstash = loadTypescript(file('src/lib/qstash-client.ts'), { '@upstash/qstash': { Client } })
    const scheduledFor = '2026-12-07T13:00:00.999Z'
    await qstash.scheduleNewsletterTrigger({ origin: 'https://montessori.doodlepad.ai', scheduledFor })

    assert.deepEqual(clients, [{ token: 'qstash-token' }])
    assert.equal(publications.length, 1)
    assert.equal(publications[0].url, 'https://montessori.doodlepad.ai/api/cron/newsletters')
    assert.equal(publications[0].notBefore, Math.floor(new Date(scheduledFor).getTime() / 1000))
    assert.equal(publications[0].headers.Authorization, 'Bearer cron-secret')

    failPublish = true
    const originalError = console.error
    const logged = []
    console.error = (...args) => logged.push(args)
    try {
      await assert.doesNotReject(() =>
        qstash.scheduleNewsletterTrigger({ origin: 'https://montessori.doodlepad.ai', scheduledFor }),
      )
    } finally {
      console.error = originalError
    }
    assert.equal(logged.length, 1)
  })
})

test('schedule route publishes only after the newsletter schedule is persisted', async () => {
  const calls = []
  const scheduledFor = '2026-12-07T13:00:00.000Z'
  const newsletter = { id: ID, version: 2, status: 'scheduled', class_id: null }
  const route = loadTypescript(file('src/app/api/newsletters/schedule/route.ts'), {
    'next/server': {
      NextRequest: Request,
      NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200 }) },
    },
    '@/lib/newsletter-access': { authorizeSend: () => ({ ok: true }) },
    '@/lib/newsletter-server': {
      getNewsletter: async () => ({ ok: true, newsletter: { ...newsletter, status: 'draft' } }),
      resolveNewsletterRecipients: async () => ({ ok: true, emails: ['family@example.test'] }),
    },
    '@/lib/newsletter-route': {
      BAD_BODY: { ok: false, status: 400, error: 'Bad body' },
      errorResponse: (result) => result,
      newsletterContext: async () => ({
        ok: true,
        ctx: { schoolId: 'school-1', actorId: 'operator-1', db: {} },
      }),
      readBody: async () => ({ id: ID, version: 2, date: '2026-12-07', time: '08:00' }),
      serverError: (error) => {
        throw error
      },
    },
    '@/lib/newsletter-schedule': {
      parseScheduleRequest: () => ({
        ok: true,
        value: { id: ID, version: 2, date: '2026-12-07', time: '08:00' },
      }),
      validateSchedule: () => ({ ok: true, scheduledFor }),
    },
    '@/lib/newsletter-schedule-server': {
      scheduleNewsletter: async (params) => {
        calls.push(['persist', params])
        return { ok: true, newsletter }
      },
    },
    '@/lib/qstash-client': {
      scheduleNewsletterTrigger: async (params) => calls.push(['publish', params]),
    },
    '@/lib/email': { emailConfigured: () => true },
    '@/lib/school-week': { getSchoolTimeZone: async () => TORONTO },
    '@/lib/site-origin': { siteOrigin: () => 'https://montessori.doodlepad.ai' },
  })

  const response = await route.POST(request('http://localhost:3000/api/newsletters/schedule', { method: 'POST' }))
  assert.equal(response.status, 200)
  assert.deepEqual(calls.map(([name]) => name), ['persist', 'publish'])
  assert.deepEqual(calls[1][1], {
    origin: 'https://montessori.doodlepad.ai',
    scheduledFor,
  })
})

test('newsletter cron accepts bearer or QStash authentication and exposes POST', async () => {
  const receiverOptions = []
  const verifications = []
  let claims = 0
  class Receiver {
    constructor(options) {
      receiverOptions.push(options)
    }

    async verify(options) {
      verifications.push(options)
      return options.signature === 'valid-qstash-signature'
    }
  }

  await withEnv(
    {
      CRON_SECRET: 'cron-secret',
      QSTASH_CURRENT_SIGNING_KEY: 'current-key',
      QSTASH_NEXT_SIGNING_KEY: 'next-key',
    },
    async () => {
      const route = loadTypescript(file('src/app/api/cron/newsletters/route.ts'), {
        '@upstash/qstash': { Receiver },
        'next/server': {
          NextRequest: Request,
          NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200 }) },
        },
        '@/lib/newsletter-schedule-server': {
          claimDueNewsletters: async () => {
            claims += 1
            return { claimed: [], available: true }
          },
          markClaimFailed: async () => {},
          releaseStaleSending: async () => 0,
        },
        '@/lib/newsletter-delivery-server': {
          prepareClaimedDelivery: async () => {
            throw new Error('No newsletter should be claimed in this test')
          },
        },
        '@/lib/site-origin': { siteOrigin: (origin) => origin },
      })

      assert.equal(typeof route.POST, 'function')

      const bearer = await route.GET(
        request('https://montessori.doodlepad.ai/api/cron/newsletters', {
          headers: { Authorization: 'Bearer cron-secret' },
        }),
      )
      assert.equal(bearer.status, 200)

      const qstash = await route.POST(
        request('https://montessori.doodlepad.ai/api/cron/newsletters', {
          method: 'POST',
          headers: { 'upstash-signature': 'valid-qstash-signature' },
        }),
      )
      assert.equal(qstash.status, 200)

      const denied = await route.POST(
        request('https://montessori.doodlepad.ai/api/cron/newsletters', {
          method: 'POST',
          headers: { 'upstash-signature': 'invalid-qstash-signature' },
        }),
      )
      assert.equal(denied.status, 401)
      assert.equal(claims, 2)
      assert.deepEqual(receiverOptions.at(-1), {
        currentSigningKey: 'current-key',
        nextSigningKey: 'next-key',
      })
      assert.equal(verifications.at(-1).signature, 'invalid-qstash-signature')
    },
  )
})

test('legacy newsletter polling workflow is removed', () => {
  assert.equal(existsSync(file('../../.github/workflows/newsletter-cron.yml')), false)
})

test('schedule routes are operator-only through the shared newsletter context', () => {
  for (const p of ['src/app/api/newsletters/schedule/route.ts', 'src/app/api/newsletters/schedule/cancel/route.ts']) {
    const route = src(p)
    assert.match(route, /newsletterContext\(\)/)
    assert.match(route, /authorizeNewsletterAccess|authorizeSend/)
    assert.doesNotMatch(route, /body\.schoolId|school_id.*body/)
  }
})
