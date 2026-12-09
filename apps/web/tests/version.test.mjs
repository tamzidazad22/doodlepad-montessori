import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(fileURLToPath(import.meta.url), '../../../../')
const webDir = path.join(root, 'apps/web')

const rootPkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const webPkg = JSON.parse(readFileSync(path.join(webDir, 'package.json'), 'utf8'))

const SEMVER_RE = /^\d+\.\d+\.\d+$/

test('root package.json has valid semver version', () => {
  assert.match(rootPkg.version, SEMVER_RE)
})

test('apps/web/package.json version matches root package.json version', () => {
  assert.equal(webPkg.version, rootPkg.version)
})

test('APP_VERSION in apps/web/src/lib/version.ts matches package.json version', () => {
  const src = readFileSync(path.join(webDir, 'src/lib/version.ts'), 'utf8')
  const match = src.match(/APP_VERSION\s*=\s*["']([^"']+)["']/)
  assert.ok(match, 'APP_VERSION not found in version.ts')
  assert.equal(match[1], rootPkg.version)
})
