import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const webRoot = path.resolve(here, '..')

const pageSource = fs.readFileSync(
  path.join(webRoot, 'src/app/(dashboard)/programs/broadcast/page.tsx'),
  'utf8',
)
const clientSource = fs.readFileSync(
  path.join(webRoot, 'src/app/(dashboard)/programs/broadcast/ProgramsBroadcastClient.tsx'),
  'utf8',
)

test('program broadcasts are operator-only and tenant scoped', () => {
  assert.match(pageSource, /isOperatorRole\(role\)/)
  assert.match(pageSource, /getPrimarySchoolIdForUser\(user, role\)/)
  assert.match(pageSource, /\.eq\('id', schoolId\)/)
  assert.match(pageSource, /multi_program\.programs_catalog/)
  assert.match(pageSource, /getProgramsForSchool\(schoolId\)/)
})

test('composer requires a single program and supports all delivery channels', () => {
  assert.match(clientSource, /Program audience/)
  assert.match(clientSource, /Only families enrolled in/)
  assert.match(clientSource, /\['SMS', 'Email', 'Portal Notice'\]/)
  assert.match(clientSource, /Choose one program before sending/)
  assert.doesNotMatch(clientSource, /all programs|entire campus|school-wide/i)
})

test('dispatch log records the selected program and delivery channels', () => {
  assert.match(clientSource, /programId,/)
  assert.match(clientSource, /channels,/)
  assert.match(clientSource, /Dispatch log/)
  assert.match(clientSource, /program\?\.name/)
})
