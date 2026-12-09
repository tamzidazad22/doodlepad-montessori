import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const fs1 = loadTypescript(fileURLToPath(new URL('../src/lib/first-submission.ts', import.meta.url)))
const at = loadTypescript(fileURLToPath(new URL('../src/lib/assignment-tracking.ts', import.meta.url)))
const read = (p) => fs.readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')

const END = '2026-11-10T10:00:00Z'
const S = '11111111-1111-4111-8111-111111111111'
const session = { id: 'a', status: 'completed', ends_at: END, student_ids: [S] }
const row = (submitted_at, history) => ({ session_id: 'a', student_id: S, submitted_at, revision_history: history })
const NOW = Date.parse('2026-11-20T00:00:00Z')

// Simulates the overwrite: RPC rewrites submitted_at to the edit time; the route preserves history.
const edit = (existing, history, editAt) =>
  row(editAt, fs1.preserveFirstSubmission(existing, history))

test('first submit on time, edit after ends_at stays on_time', () => {
  const original = { version: 1, response: 'x', resources: [], submitted_at: '2026-11-10T09:00:00Z' }
  const after = edit(original, [], '2026-11-12T09:00:00Z')
  assert.equal(at.classifyWork(session, after, NOW), 'on_time')
  assert.equal(after.revision_history[0].submitted_at, original.submitted_at)
})

test('first submit late stays late', () => {
  const original = { version: 1, submitted_at: '2026-11-11T09:00:00Z' }
  assert.equal(at.classifyWork(session, edit(original, [], '2026-11-12T09:00:00Z'), NOW), 'late')
})

test('exactly at ends_at then later edit is on_time; one second late stays late', () => {
  assert.equal(at.classifyWork(session, edit({ submitted_at: END }, [], '2026-11-15T00:00:00Z'), NOW), 'on_time')
  assert.equal(at.classifyWork(session, edit({ submitted_at: '2026-11-10T10:00:01Z' }, [], '2026-11-15T00:00:00Z'), NOW), 'late')
})

test('existing history with a readable time is left untouched (revision keeps first time)', () => {
  const history = [{ version: 1, response: 'a', resources: [], submitted_at: '2026-11-10T08:00:00Z' }]
  const out = fs1.preserveFirstSubmission({ submitted_at: '2026-11-11T08:00:00Z' }, history)
  assert.equal(out, history)
  assert.equal(at.classifyWork(session, row('2026-11-13T00:00:00Z', out), NOW), 'on_time')
})

test('legacy row with no submitted_at or no existing row is unchanged', () => {
  assert.deepEqual(fs1.preserveFirstSubmission(null, undefined), [])
  assert.deepEqual(fs1.preserveFirstSubmission({ response: 'x' }, []), [])
  assert.deepEqual(fs1.preserveFirstSubmission({ submitted_at: 'nope' }, null), [])
  assert.deepEqual(fs1.preserveFirstSubmission({ submitted_at: '' }, []), [])
})

test('history with only invalid timestamps is seeded; seed comes first', () => {
  const out = fs1.preserveFirstSubmission(
    { version: 2, response: 'r', resources: [{ a: 1 }], submitted_at: '2026-11-10T09:00:00Z' },
    [{ submitted_at: 'bad' }],
  )
  assert.equal(out.length, 2)
  assert.equal(out[0].submitted_at, '2026-11-10T09:00:00Z')
  assert.equal(out[0].version, 2)
  assert.equal(out[1].submitted_at, 'bad')
})

test('route preserves the first submission on the non-revision overwrite path', () => {
  const src = read('src/app/api/student/work/route.ts')
  assert.match(src, /import \{ preserveFirstSubmission \} from '@\/lib\/first-submission'/)
  assert.match(src, /nextStatus = 'submitted'\n[\s\S]*?preserveFirstSubmission\(existingWork, existingHistory\)/)
  assert.match(src, /nextStatus = 'resubmitted'/)
})

test('no migration is added for first-submission preservation', () => {
  const files = fs.readdirSync(fileURLToPath(new URL('../../../supabase/migrations', import.meta.url)))
  assert.equal(files.some((f) => /first_submitted/.test(f)), false)
})
