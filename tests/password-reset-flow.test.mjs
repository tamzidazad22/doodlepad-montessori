import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const safe = loadTypescript(fileURLToPath(new URL('../src/lib/auth/safe-redirect.ts', import.meta.url)))

test('safeNextPath keeps a plain root-relative destination', () => {
  assert.equal(safe.safeNextPath('/reset-password'), '/reset-password')
  assert.equal(safe.safeNextPath('/getting-started'), '/getting-started')
})

test('safeNextPath rejects open-redirect payloads', () => {
  for (const bad of [
    null,
    undefined,
    '',
    'reset-password',
    'https://evil.com',
    'http://evil.com',
    '//evil.com',
    '/\\evil.com',
    '/\\/evil.com',
    '\\\\evil.com',
  ]) {
    assert.equal(safe.safeNextPath(bad), null, JSON.stringify(bad))
  }
})

test('auth/callback honours a safe next param and blocks unsafe ones', () => {
  const src = read('../src/app/auth/callback/route.ts')
  assert.match(src, /safeNextPath\(req\.nextUrl\.searchParams\.get\('next'\)\)/)
  assert.match(src, /new URL\(next, req\.url\)/)
})

test('forgot-password routes the reset link through the server PKCE handler', () => {
  const src = read('../src/app/(auth)/forgot-password/page.tsx')
  assert.match(src, /\/auth\/callback\?next=\/reset-password/)
  assert.doesNotMatch(src, /redirectTo: `\$\{window\.location\.origin\}\/reset-password`/)
})

test('reset-password exchanges a raw PKCE code as a fallback', () => {
  const src = read('../src/app/reset-password/page.tsx')
  assert.match(src, /exchangeCodeForSession\(code\)/)
  assert.match(src, /window\.location\.search/)
})
