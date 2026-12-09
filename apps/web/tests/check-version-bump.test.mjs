import { test } from 'node:test'
import assert from 'node:assert/strict'

const { compareSemver, checkVersionBump } = await import(
  new URL('../../../scripts/check-version-bump.mjs', import.meta.url).href
)

test('compareSemver orders numeric parts numerically', () => {
  assert.equal(compareSemver('1.10.0', '1.9.9'), 1)
  assert.equal(compareSemver('1.0.0', '1.0.0'), 0)
  assert.equal(compareSemver('1.0.1', '1.1.0'), -1)
})

test('compareSemver handles prereleases and ignores build metadata', () => {
  assert.equal(compareSemver('1.0.0-rc.1', '1.0.0'), -1)
  assert.equal(compareSemver('1.0.0-alpha', '1.0.0-alpha.1'), -1)
  assert.equal(compareSemver('1.0.0-alpha.2', '1.0.0-alpha.10'), -1)
  assert.equal(compareSemver('1.0.0-1', '1.0.0-a'), -1)
  assert.equal(compareSemver('1.0.0+a', '1.0.0+b'), 0)
})

test('compareSemver rejects invalid versions', () => {
  assert.throws(() => compareSemver('1.0', '1.0.0'))
})

test('checkVersionBump requires a strict increase', () => {
  assert.equal(checkVersionBump({ baseVersion: '1.0.0', headVersion: '1.0.1', lockVersion: '1.0.1' }).ok, true)
  assert.equal(checkVersionBump({ baseVersion: '1.0.0', headVersion: '1.0.0', lockVersion: '1.0.0' }).ok, false)
  assert.equal(checkVersionBump({ baseVersion: '1.1.0', headVersion: '1.0.9', lockVersion: '1.0.9' }).ok, false)
})

test('checkVersionBump requires lock version to match and honours skip', () => {
  assert.equal(checkVersionBump({ baseVersion: '1.0.0', headVersion: '1.0.1', lockVersion: '1.0.0' }).ok, false)
  assert.equal(checkVersionBump({ baseVersion: '1.0.0', headVersion: '1.0.0', skip: true }).ok, true)
})
