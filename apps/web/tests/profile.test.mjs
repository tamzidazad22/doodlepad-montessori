import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const n = loadTypescript(fileURLToPath(new URL('../src/lib/navigation.ts', import.meta.url)))

test('primaryNavigation includes Profile under Overview', () => {
  const groups = n.primaryNavigation('operator')
  const overview = groups.find((g) => g.groupTitle === 'Overview')
  assert.ok(overview, 'Overview group should exist')
  const labels = overview.links.map((l) => l.label)
  assert.ok(labels.includes('Profile'), `Expected Profile in Overview links, got: ${labels.join(', ')}`)
  const profileLink = overview.links.find((l) => l.label === 'Profile')
  assert.equal(profileLink.href, '/profile')
  assert.equal(profileLink.section, 'profile')
  const dashIdx = labels.indexOf('Dashboard')
  const profileIdx = labels.indexOf('Profile')
  assert.ok(dashIdx !== -1, 'Dashboard should be in Overview')
  assert.ok(profileIdx === dashIdx + 1, 'Profile should immediately follow Dashboard')
})

test('navigationSection correctly identifies /profile as profile', () => {
  assert.equal(n.navigationSection('operator', '/profile'), 'profile')
  assert.equal(n.navigationSection('operator', '/profile/edit'), 'profile')
})

test('ProfileClient imports AccountSettings for credential updates', () => {
  const src = readFileSync(
    fileURLToPath(new URL('../src/app/(dashboard)/profile/ProfileClient.tsx', import.meta.url)),
    'utf8',
  )
  assert.ok(
    src.includes("import AccountSettings from '@/components/AccountSettings'"),
    'ProfileClient should import AccountSettings',
  )
  assert.ok(src.includes('<AccountSettings'), 'ProfileClient should render AccountSettings')
})

test('SettingsClient does not contain policy-consents duplication', () => {
  const src = readFileSync(
    fileURLToPath(new URL('../src/app/(dashboard)/settings/SettingsClient.tsx', import.meta.url)),
    'utf8',
  )
  const matches = [...src.matchAll(/policy-consents/gi)]
  assert.ok(
    matches.length <= 1,
    `SettingsClient should not duplicate policy-consents references (found ${matches.length})`,
  )
})
