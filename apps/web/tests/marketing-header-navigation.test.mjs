import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const cssPath = path.resolve('src/components/marketing/marketing.module.css')
const css = fs.readFileSync(cssPath, 'utf8')

test('marketing header CSS hides quoteLink on mobile (max-width: 640px and 520px)', () => {
  // Check max-width: 640px query
  const query640 = css.match(/@media\s*\(max-width:\s*640px\)[\s\S]*?\{([\s\S]*?)\n\}/)
  assert.ok(query640, '@media (max-width: 640px) query should exist')
  assert.match(query640[1], /\.navigation\s+\.quoteLink\s*\{\s*display:\s*none;?\s*\}/)

  // Check max-width: 520px query
  const query520 = css.match(/@media\s*\(max-width:\s*520px\)[\s\S]*?\{([\s\S]*?)\n\}/)
  assert.ok(query520, '@media (max-width: 520px) query should exist')
  assert.match(query520[1], /\.navigation\s+\.quoteLink\s*\{\s*display:\s*none;?\s*\}/)
})

test('marketing header CSS restores signIn primary button styling on mobile viewports', () => {
  const query640 = css.match(/@media\s*\(max-width:\s*640px\)[\s\S]*?\{([\s\S]*?)\n\}/)
  assert.ok(query640)
  assert.match(query640[1], /background:\s*#0f172a/)
  assert.match(query640[1], /color:\s*#ffffff\s*!important/)
  assert.match(query640[1], /white-space:\s*nowrap/)
  assert.match(query640[1], /display:\s*inline-flex/)
  assert.match(query640[1], /padding:\s*7px\s+14px/)
  assert.match(query640[1], /gap:\s*5px/)

  // Ensure svg icon is NOT hidden
  assert.ok(!query640[1].includes('.navigation .signIn svg { display: none; }'))
  const query520 = css.match(/@media\s*\(max-width:\s*520px\)[\s\S]*?\{([\s\S]*?)\n\}/)
  assert.ok(query520)
  assert.ok(!query520[1].includes('.navigation .signIn svg { display: none; }'))
})

test('marketing header retains desktop primary styling for signIn button', () => {
  assert.match(css, /\.navigation\s+\.signIn\s*\{[\s\S]*?background:\s*#0f172a;/)
  assert.match(css, /\.navigation\s+\.signIn\s*\{[\s\S]*?color:\s*#ffffff\s*!important;/)
})
