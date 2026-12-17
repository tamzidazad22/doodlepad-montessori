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

const newslettersSource = fs.readFileSync(
  path.join(webRoot, 'src/app/(dashboard)/newsletters/NewslettersClient.tsx'),
  'utf8',
)

test('the retired Program Broadcasts page redirects to Newsletters', () => {
  const urls = []
  const { default: redirectPage } = loadTypescript(
    path.join(webRoot, 'src/app/(dashboard)/programs/broadcast/page.tsx'),
    { 'next/navigation': { redirect: (url) => urls.push(url) } },
  )
  redirectPage()
  assert.deepEqual(urls, ['/newsletters'])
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

test('newsletter setup shows imported contact counts beside the family audience', () => {
  assert.match(newslettersSource, /Import Donor &amp; Community CSV/)
  assert.match(newslettersSource, /parseExternalAudienceCsv\(csvText\)/)
  assert.match(newslettersSource, /AUDIENCE_TAG_LABELS\[tag\]/)
  assert.match(newslettersSource, /importedContactCount\(externalContacts\.length\).*This newsletter goes to the families selected above\./)
})
