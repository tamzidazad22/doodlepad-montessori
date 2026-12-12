import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from '../helpers/load-typescript.mjs'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const s: any = loadTypescript(fileURLToPath(new URL('../../src/lib/telemetry/scrub.ts', import.meta.url)))
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const o: any = loadTypescript(fileURLToPath(new URL('../../src/lib/telemetry/sentry-options.ts', import.meta.url)))

const R = s.REDACTED

test('scrubString replaces every email address', () => {
  assert.equal(s.scrubString('Failed for jane.doe+x@school.example.org and a@b.io'), `Failed for ${R} and ${R}`)
  assert.equal(s.scrubString('no personal data here'), 'no personal data here')
})

test('stripQuery drops query strings and fragments', () => {
  assert.equal(s.stripQuery('https://x.supabase.co/rest/v1/users?email=eq.a@b.io&select=*'), 'https://x.supabase.co/rest/v1/users')
  assert.equal(s.stripQuery('/students/42#notes'), '/students/42')
  assert.equal(s.stripQuery('/login'), '/login')
})

test('scrubEvent removes emails from messages, exceptions and extras', () => {
  const out = s.scrubEvent({
    message: 'Invite failed for parent@family.com',
    exception: { values: [{ type: 'Error', value: 'duplicate key for teacher@school.org' }] },
    extra: { note: 'contact parent@family.com', email: 'parent@family.com', nested: { userEmail: 'x@y.com', id: 'abc' } },
    tags: { school_id: 'school-1', user_email: 'x@y.com' },
  })
  assert.equal(out.message, `Invite failed for ${R}`)
  assert.equal(out.exception.values[0].value, `duplicate key for ${R}`)
  assert.equal(out.exception.values[0].type, 'Error')
  assert.deepEqual(out.extra, { note: `contact ${R}`, nested: { id: 'abc' } })
  assert.deepEqual(out.tags, { school_id: 'school-1' })
})

test('scrubEvent strips cookies, auth headers and query strings from request data', () => {
  const out = s.scrubEvent({
    request: {
      method: 'POST',
      url: 'https://app.doodlepad.ai/api/families?email=a@b.io',
      query_string: 'email=a@b.io',
      cookies: { 'sb-auth-token': 'secret' },
      headers: { cookie: 'sb=1', Authorization: 'Bearer abc', 'user-agent': 'UA', 'x-api-key': 'k' },
      data: { email: 'a@b.io', first_name: 'Jane', student_id: 's-1' },
      env: { REMOTE_ADDR: '1.2.3.4' },
    },
  })
  assert.deepEqual(out.request, {
    method: 'POST',
    url: 'https://app.doodlepad.ai/api/families',
    headers: { 'user-agent': 'UA' },
    data: { student_id: 's-1' },
  })
})

test('scrubEvent keeps only the user id', () => {
  const out = s.scrubEvent({ user: { id: 'u-1', email: 'a@b.io', username: 'Jane', ip_address: '1.2.3.4' } })
  assert.deepEqual(out.user, { id: 'u-1' })
  const none = s.scrubEvent({ user: { email: 'a@b.io' } })
  assert.equal('user' in none, false)
})

test('scrubEvent scrubs breadcrumbs and transaction names', () => {
  const out = s.scrubEvent({
    transaction: '/families?search=a@b.io',
    breadcrumbs: [
      { category: 'fetch', data: { url: '/api/x?token=t', method: 'GET', status_code: 200 } },
      { category: 'navigation', data: { from: '/a?q=1', to: '/b#c' } },
      { category: 'console', message: 'saved a@b.io' },
    ],
  })
  assert.equal(out.transaction, '/families')
  assert.deepEqual(out.breadcrumbs[0].data, { url: '/api/x', method: 'GET', status_code: 200 })
  assert.deepEqual(out.breadcrumbs[1].data, { from: '/a', to: '/b' })
  assert.equal(out.breadcrumbs[2].message, `saved ${R}`)
})

test('scrubEvent does not mutate the input and survives cycles', () => {
  const extra: Record<string, unknown> = { note: 'a@b.io' }
  extra.self = extra
  const input = { message: 'a@b.io', extra }
  const out = s.scrubEvent(input)
  assert.equal(input.message, 'a@b.io')
  assert.equal(out.extra.note, R)
  assert.equal(out.extra.self, R)
})

test('spanAttributeRedactions strips URLs and the query attribute', () => {
  assert.deepEqual(
    s.spanAttributeRedactions({
      'http.url': 'https://x.supabase.co/rest/v1/users?email=eq.a@b.io',
      'url.full': 'https://x/y',
      'url.query': 'email=a@b.io',
      'http.method': 'GET',
    }),
    { 'http.url': 'https://x.supabase.co/rest/v1/users', 'url.query': R },
  )
  assert.deepEqual(s.spanAttributeRedactions({ 'http.method': 'GET' }), {})
})

test('shared Sentry options: no default PII, version release, scrubbing hooks', () => {
  const opts = o.sharedSentryOptions('https://public@o0.ingest.sentry.io/0', 'preview')
  assert.equal(opts.sendDefaultPii, false)
  assert.equal(opts.environment, 'preview')
  assert.match(opts.release, /^\d+\.\d+\.\d+$/)
  assert.equal('tracesSampleRate' in opts, false)
  assert.equal(opts.beforeSend({ message: 'a@b.io' }).message, R)
  assert.equal(opts.beforeSendTransaction({ transaction: '/x?y=1' }).transaction, '/x')
  assert.equal(opts.beforeBreadcrumb({ message: 'a@b.io' }).message, R)
  assert.equal(o.resolveEnvironment('production', 'production'), 'production')
  assert.equal(o.resolveEnvironment(undefined, 'test'), 'test')
  assert.equal(o.resolveEnvironment(undefined, undefined), 'development')
})
