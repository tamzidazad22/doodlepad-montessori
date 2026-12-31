import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const webRoot = path.resolve(here, '..')

const { parseExternalAudienceCsv } = loadTypescript(
  path.join(webRoot, 'src/lib/external-audience.ts'),
)

const panelSource = fs.readFileSync(
  path.join(webRoot, 'src/app/(dashboard)/newsletters/SubscribersAndSegmentsPanel.tsx'),
  'utf8',
)

// Fictional contacts only (reserved example domains).
test('external audience CSV parser handles donors, volunteers, alumni, and community members', () => {
  const sampleCsv = `
name,email,tag
"Maple Grove Parents Association",donors@example.org,grant_donor
Riverbend Family Foundation,grants@example.org,grant_donor
Sam Rivera,sam@example.org,community
Jo Park,jo@example.net,volunteer
Ari Cohen,ari@example.com,alumni
Invalid Person,bad-email,community
,no-name@example.com,community
Custom Tag Person,custom@example.com,supporter
  `.trim()

  const { contacts, errors } = parseExternalAudienceCsv(sampleCsv)

  assert.equal(contacts.length, 7)
  assert.equal(contacts[0].name, 'Maple Grove Parents Association')
  assert.equal(contacts[0].email, 'donors@example.org')
  assert.equal(contacts[0].tag, 'grant_donor')

  assert.equal(contacts[1].name, 'Riverbend Family Foundation')
  assert.equal(contacts[1].tag, 'grant_donor')

  assert.equal(contacts[2].name, 'Sam Rivera')
  assert.equal(contacts[2].tag, 'community')

  assert.equal(contacts[3].name, 'Jo Park')
  assert.equal(contacts[3].tag, 'volunteer')

  assert.equal(contacts[4].name, 'Ari Cohen')
  assert.equal(contacts[4].tag, 'alumni')

  // A missing name falls back to the email's local part
  assert.equal(contacts[5].name, 'no-name')
  assert.equal(contacts[5].email, 'no-name@example.com')

  // Unrecognized tags fall back to community
  assert.equal(contacts[6].name, 'Custom Tag Person')
  assert.equal(contacts[6].tag, 'community')

  // Only the invalid email is an error
  assert.equal(errors.length, 1)
  assert.match(errors[0], /Invalid email/)
})

test('newsletter subscribers panel imports contacts from CSV and labels their segments', () => {
  assert.match(panelSource, /parseExternalAudienceCsv\(csvText\)/)
  assert.match(panelSource, /AUDIENCE_TAG_LABELS\[/)
  assert.match(panelSource, /Import contacts CSV/)
  assert.match(panelSource, /onBulkImport\(/)
})
