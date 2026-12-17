import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const webRoot = path.resolve(here, '..')

const { parseExternalAudienceCsv, AUDIENCE_TAG_LABELS, VALID_AUDIENCE_TAGS } = loadTypescript(
  path.join(webRoot, 'src/lib/external-audience.ts'),
)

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

test('external audience CSV parser handles donors, volunteers, alumni, and community members', () => {
  const sampleCsv = `
name,email,tag
"Arthur Jordan Foundation",grants@arthurjordan.org,grant_donor
DEKKO Foundation Liaison,dekko@dekkofoundation.org,grant_donor
Sarah Jenkins,sjenkins@noblecountygardens.org,community
Mark Henderson,mark@volunteers.org,volunteer
Amanda Rivera,amanda@alumni.org,alumni
Invalid Person,bad-email,community
,empty-name@example.com,community
Custom Tag Person,custom@example.com,supporter
  `.trim()

  const { contacts, errors } = parseExternalAudienceCsv(sampleCsv)

  assert.equal(contacts.length, 6)
  assert.equal(contacts[0].name, 'Arthur Jordan Foundation')
  assert.equal(contacts[0].email, 'grants@arthurjordan.org')
  assert.equal(contacts[0].tag, 'grant_donor')

  assert.equal(contacts[1].name, 'DEKKO Foundation Liaison')
  assert.equal(contacts[1].tag, 'grant_donor')

  assert.equal(contacts[2].name, 'Sarah Jenkins')
  assert.equal(contacts[2].tag, 'community')

  assert.equal(contacts[3].name, 'Mark Henderson')
  assert.equal(contacts[3].tag, 'volunteer')

  assert.equal(contacts[4].name, 'Amanda Rivera')
  assert.equal(contacts[4].tag, 'alumni')

  // Unrecognized tags fall back to community
  assert.equal(contacts[5].name, 'Custom Tag Person')
  assert.equal(contacts[5].tag, 'community')

  // Errors for invalid email and missing name
  assert.equal(errors.length, 2)
  assert.match(errors[0], /Invalid email/)
  assert.match(errors[1], /Missing contact name/)
})

test('broadcast UI includes external audience CSV import drawer and targeting options', () => {
  assert.match(clientSource, /Import External Audience \(CSV\)/)
  assert.match(clientSource, /parseExternalAudienceCsv/)
  assert.match(clientSource, /externalContacts\.length/)
  assert.match(clientSource, /Also deliver to External Audience/)
  assert.doesNotMatch(clientSource, /all programs|entire campus|school-wide/i)
})
