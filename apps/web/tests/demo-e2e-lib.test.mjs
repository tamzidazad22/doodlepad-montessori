import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  askCopilot, containsEmail, containsUuid, createCookieJar, expectedUtc, foldChunks, nextWeekdayDate, parseArgs, parseSseText, redact, signInSession,
} from '../../../scripts/demo-e2e-lib.mjs'

const sse = (o) => `data: ${JSON.stringify(o)}\n\n`

test('SSE parser handles chunk boundaries and CRLF', () => {
  const full = sse({ type: 'start' }) + sse({ type: 'text-delta', delta: 'Hel' }) + sse({ type: 'text-delta', delta: 'lo' }) + 'data: [DONE]\n\n' + sse({ type: 'finish' })
  for (const cut of [1, 7, 20, 41]) {
    const chunks = parseSseText(full.slice(0, cut), full.slice(cut))
    assert.deepEqual(chunks.map((c) => c.type), ['start', 'text-delta', 'text-delta', 'finish'])
  }
  assert.equal(parseSseText(sse({ type: 'finish' }).replace(/\n/g, '\r\n')).length, 1)
  assert.equal(parseSseText('data: {"type":"finish"}').length, 1) // trailing block without blank line
})

test('foldChunks builds the askCopilot result', () => {
  const r = foldChunks([
    { type: 'start' }, { type: 'data-status', data: { label: 'Looking' } }, { type: 'text-delta', delta: 'a' }, { type: 'text-delta', delta: 'b' },
    { type: 'data-reply', data: { text: 'ab.' } }, { type: 'data-actionCard', data: { type: 'x' } }, { type: 'finish' },
  ])
  assert.equal(r.text, 'ab'); assert.equal(r.reply, 'ab.'); assert.equal(r.deltas, 2)
  assert.deepEqual(r.statuses, ['Looking']); assert.equal(r.actionCard.type, 'x'); assert.equal(r.finishCount, 1)
})

test('askCopilot reads a streamed body and sends the cookie', async () => {
  let seen
  const enc = new TextEncoder()
  const body = new ReadableStream({ start(c) { c.enqueue(enc.encode(sse({ type: 'text-delta', delta: 'Hi' }).slice(0, 10))); c.enqueue(enc.encode(sse({ type: 'text-delta', delta: 'Hi' }).slice(10) + sse({ type: 'finish' }))); c.close() } })
  const fetchImpl = async (u, init) => { seen = { u, init }; return { ok: true, status: 200, body } }
  const r = await askCopilot({ base: 'http://x', cookie: 'a=1; b=2' }, 'hello', { fetchImpl })
  assert.equal(seen.u, 'http://x/api/ai/copilot/stream'); assert.equal(seen.init.headers.Cookie, 'a=1; b=2')
  assert.equal(r.text, 'Hi'); assert.equal(r.finished, true)
})

test('cookie jar and sign-in build the Cookie header from setAll', async () => {
  const jar = createCookieJar()
  jar.setAll([{ name: 'sb-p-auth-token.0', value: 'aaa' }, { name: 'sb-p-auth-token.1', value: 'bbb' }, { name: 'gone', value: 'x' }])
  jar.setAll([{ name: 'gone', value: '', options: { maxAge: 0 } }])
  assert.equal(jar.header(), 'sb-p-auth-token.0=aaa; sb-p-auth-token.1=bbb')
  const fake = (_u, _k, o) => ({ auth: { signInWithPassword: async () => { o.cookies.setAll([{ name: 'sb-p-auth-token', value: 'base64-zzz', options: {} }]); return { data: { user: { id: 'u1' } }, error: null } } } })
  const s = await signInSession({ createServerClient: fake, url: 'u', anonKey: 'k', email: 'e', password: 'p', base: 'http://x' })
  assert.equal(s.cookie, 'sb-p-auth-token=base64-zzz'); assert.equal(s.userId, 'u1')
  const bad = () => ({ auth: { signInWithPassword: async () => ({ data: {}, error: { message: 'nope' } }) } })
  await assert.rejects(signInSession({ createServerClient: bad, url: 'u', anonKey: 'k', email: 'e', password: 'p', base: 'b' }), /nope/)
})

test('redact removes secrets, JWTs and cookie values; detectors work', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.abcdEFGH'
  const out = redact(`pw hunter2hunter2 ${jwt} sb-abc-auth-token=base64-secretvalue; x`, ['hunter2hunter2'])
  assert.ok(!out.includes('hunter2') && !out.includes('eyJ') && !out.includes('secretvalue'))
  assert.ok(containsUuid('id 123e4567-e89b-12d3-a456-426614174000') && !containsUuid('no ids'))
  assert.ok(containsEmail('a@b.test') && !containsEmail('none'))
})

test('next Tuesday 10am in America/New_York across DST', () => {
  const tz = 'America/New_York'
  // Thursday 2026-11-19 (EST): next Tuesday is Nov 24, 10:00 EST = 15:00Z
  assert.equal(nextWeekdayDate(new Date('2026-11-19T12:00:00Z'), tz, 2), '2026-11-24')
  assert.equal(expectedUtc('2026-11-24', '10:00', tz), '2026-11-24T15:00:00.000Z')
  // Tuesday itself rolls a full week; Thursday 2026-03-05 -> Tuesday Mar 10 is EDT (after Mar 8 switch): 14:00Z
  assert.equal(nextWeekdayDate(new Date('2026-11-24T12:00:00Z'), tz, 2), '2026-12-01')
  assert.equal(nextWeekdayDate(new Date('2026-03-05T12:00:00Z'), tz, 2), '2026-03-10')
  assert.equal(expectedUtc('2026-03-10', '10:00', tz), '2026-03-10T14:00:00.000Z')
  // Late evening UTC is still the previous local day
  assert.equal(nextWeekdayDate(new Date('2026-11-24T02:00:00Z'), tz, 2), '2026-11-24')
})

test('parseArgs', () => {
  assert.equal(parseArgs([]).base, 'http://localhost:3000')
  const a = parseArgs(['--base=http://h:1/', '--only=Create', '--verbose', '--keep'])
  assert.deepEqual([a.base, a.only, a.verbose, a.keep], ['http://h:1', 'create', true, true])
  assert.ok(parseArgs(['--nope']).error)
})
