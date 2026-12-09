import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const webDir = path.resolve(fileURLToPath(import.meta.url), '../..')

test('PolicyConsentsClient formats copy link with /login?next=/parents and email', () => {
  const content = readFileSync(
    path.join(webDir, 'src/app/(dashboard)/policy-consents/PolicyConsentsClient.tsx'),
    'utf8',
  )
  assert.match(
    content,
    /const url = `\$\{window\.location\.origin\}\/login\?next=\/parents\$\{family\.email \? `&email=\$\{encodeURIComponent\(family\.email\)\}` : ''\}`/,
    'copyLink must construct the login URL pointing to /parents with optional email param',
  )
  assert.match(
    content,
    /onClick=\{\(\) => copyLink\(f\)\}/,
    'Row action must pass the entire family record to copyLink',
  )
})

test('Login page reads email query param and initiates school lookup', () => {
  const content = readFileSync(path.join(webDir, 'src/app/(auth)/login/page.tsx'), 'utf8')
  assert.match(content, /const emailParam = params\.get\('email'\)\?\.trim\(\) \?\? ''/)
  assert.match(content, /const \[email, setEmail\] = useState\(emailParam \|\| ''\)/)
  assert.match(content, /useEffect\(\(\) => \{\s*if \(emailParam\) \{\s*void findSchools\(emailParam\)/)
})

test('Admin school-parents API queries school_grades and falls back to grade_level', () => {
  const content = readFileSync(
    path.join(webDir, 'src/app/api/admin/school-parents/route.ts'),
    'utf8',
  )
  assert.match(content, /\.from\('school_grades'\)/, 'Must query school_grades table')
  assert.doesNotMatch(content, /\.from\('grades'\)/, 'Must not query grades table')
  assert.match(
    content,
    /\.select\('id, first_name, last_name, grade_id, grade_level, family_id'\)/,
    'Must select grade_level from students',
  )
  assert.match(
    content,
    /grade: s\.grade_id \? \(gradeNameById\.get\(s\.grade_id\) \?\? s\.grade_level \?\? null\) : \(s\.grade_level \?\? null\)/,
    'Must fall back to grade_level if grade_id is absent or unmapped',
  )
})

test('Policy Consents server page queries school_grades and falls back to grade_level', () => {
  const content = readFileSync(
    path.join(webDir, 'src/app/(dashboard)/policy-consents/page.tsx'),
    'utf8',
  )
  assert.match(content, /\.from\('school_grades'\)/, 'Must query school_grades table')
  assert.doesNotMatch(content, /\.from\('grades'\)/, 'Must not query grades table')
  assert.match(
    content,
    /\.select\('id,first_name,last_name,status,family_id,grade_id,grade_level'\)/,
    'Must select grade_level from students',
  )
  assert.match(
    content,
    /grade: s\.grade_id \? \(gradeMap\.get\(s\.grade_id\) \?\? s\.grade_level \?\? null\) : \(s\.grade_level \?\? null\)/,
    'Must fall back to grade_level if grade_id is absent or unmapped',
  )
})
