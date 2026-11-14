import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

test('admin main page provides sign out and switch account action in denied state', () => {
  const content = readSource('src/app/admin/page.tsx')
  assert.ok(content.includes("Sign out & switch account") || content.includes("Sign out &amp; switch account"), 'Must have switch account button label')
  assert.ok(content.includes('onClick={handleSignOut}'), 'Must bind switch account button to handleSignOut')
  assert.ok(content.includes('href="/dashboard"'), 'Must link back to dashboard')
})

test('admin schools page provides sign out and switch account action in denied state', () => {
  const content = readSource('src/app/admin/schools/page.tsx')
  assert.ok(content.includes("Sign out & switch account") || content.includes("Sign out &amp; switch account"), 'Must have switch account button label')
  assert.ok(content.includes('onClick={handleSignOut}'), 'Must bind switch account button to handleSignOut')
  assert.ok(content.includes('href="/dashboard"'), 'Must link back to dashboard')
})

test('admin pilot-requests page provides sign out and switch account action in denied state', () => {
  const content = readSource('src/app/admin/pilot-requests/page.tsx')
  assert.ok(content.includes("Sign out & switch account") || content.includes("Sign out &amp; switch account"), 'Must have switch account button label')
  assert.ok(content.includes('onClick={handleSignOut}'), 'Must bind switch account button to handleSignOut')
  assert.ok(content.includes('href="/dashboard"'), 'Must link back to dashboard')
})

test('handleSignOut in all admin pages signs out of Supabase and resets access state to signin', () => {
  const pages = [
    'src/app/admin/page.tsx',
    'src/app/admin/schools/page.tsx',
    'src/app/admin/pilot-requests/page.tsx',
  ]

  for (const page of pages) {
    const src = readSource(page)
    assert.ok(src.includes('supabase.auth.signOut()'), `${page} must call supabase.auth.signOut()`)
    assert.ok(src.includes("setAccess('signin')"), `${page} must transition to signin state`)
  }
})
