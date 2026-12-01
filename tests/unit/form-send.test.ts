import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from '../helpers/load-typescript.mjs'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const m: any = loadTypescript(fileURLToPath(new URL('../../src/lib/form-send.ts', import.meta.url)))

const fams = [
  { id: 'a', name: 'Ali', email: 'Ali@x.com' },
  { id: 'b', name: 'Bo', email: '' },
  { id: 'c', name: 'Cy', email: 'cy@x.com' },
  { id: 'd', name: 'Di', email: 'ali@x.com' },
]

test('plan splits emailable, no-email and already-sent; dedupes emails', () => {
  const p = m.planFormSend(fams, 'all', new Set(['c']), false)
  assert.deepEqual(p.emailable.map((f: { id: string }) => f.id), ['a'])
  assert.deepEqual(p.noEmail.map((f: { id: string }) => f.id), ['b'])
  assert.deepEqual(p.skipped.map((f: { id: string }) => f.id), ['c'])
})

test('force resends and selection limits recipients', () => {
  const p = m.planFormSend(fams, ['c'], new Set(['c']), true)
  assert.deepEqual(p.emailable.map((f: { id: string }) => f.id), ['c'])
  assert.equal(p.skipped.length, 0)
})

test('runFormSends continues past failures and reports them (mock mailer, no real email)', async () => {
  const calls: string[] = []
  const r = await m.runFormSends(
    [fams[0], fams[2]],
    async (f: { email: string }) => {
      calls.push(f.email)
      return f.email === 'Ali@x.com' ? { sent: false, message: 'rejected' } : { sent: true }
    },
    10,
    async () => {},
  )
  assert.equal(calls.length, 2)
  assert.equal(r.sent.length, 1)
  assert.deepEqual(r.failures, [{ familyId: 'a', name: 'Ali', reason: 'rejected' }])
})

test('lastSentByFamily keeps the latest time', () => {
  const r = m.lastSentByFamily([
    { family_id: 'a', sent_at: '2026-01-01' },
    { family_id: 'a', sent_at: '2026-02-01' },
    { family_id: null, sent_at: '2026-03-01' },
  ])
  assert.deepEqual(r, { a: '2026-02-01' })
})
