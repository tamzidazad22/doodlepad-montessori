import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const webDir = path.resolve(fileURLToPath(import.meta.url), '../..')

test('PolicyConsentsClient renders 3 clean columns and contains no copy link action or action header', () => {
  const content = readFileSync(
    path.join(webDir, 'src/app/(dashboard)/policy-consents/PolicyConsentsClient.tsx'),
    'utf8',
  )
  assert.match(content, />\s*Family\s*<\/th>/, 'Must render Family column header')
  assert.match(content, />\s*Enrolled Students\s*<\/th>/, 'Must render Enrolled Students column header')
  assert.match(content, />\s*Consent Status\s*<\/th>/, 'Must render Consent Status column header')

  assert.doesNotMatch(content, />\s*Action\s*<\/th>/i, 'Must not contain Action / ACTION column header')
  assert.doesNotMatch(content, /Copy Link/i, 'Must not contain Copy Link button')
  assert.doesNotMatch(content, /copyLink/, 'Must not contain copyLink function')
  assert.doesNotMatch(content, /copiedId/, 'Must not contain copiedId state')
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

test('PolicyConsentsClient contains View Consent Agreement button and renders modal', () => {
  const content = readFileSync(
    path.join(webDir, 'src/app/(dashboard)/policy-consents/PolicyConsentsClient.tsx'),
    'utf8',
  )
  assert.match(content, /View Consent Agreement/, 'Must contain View Consent Agreement button')
  assert.match(content, /<ConsentAgreementModal\s+open=\{showAgreement\}/, 'Must render ConsentAgreementModal')
})

test('SchoolParentsTab contains View Consent Agreement button and renders modal', () => {
  const content = readFileSync(
    path.join(webDir, 'src/app/admin/schools/[id]/config/SchoolParentsTab.tsx'),
    'utf8',
  )
  assert.match(content, /View Consent Agreement/, 'Must contain View Consent Agreement button')
  assert.match(content, /<ConsentAgreementModal\s+open=\{showAgreement\}/, 'Must render ConsentAgreementModal')
})

test('SettingsClient contains View Consent Agreement button and renders modal', () => {
  const content = readFileSync(
    path.join(webDir, 'src/app/(dashboard)/settings/SettingsClient.tsx'),
    'utf8',
  )
  assert.match(content, /View Consent Agreement/, 'Must contain View Consent Agreement button')
  assert.match(content, /<ConsentAgreementModal\s+open=\{showAgreement\}/, 'Must render ConsentAgreementModal')
})

test('ConsentAgreementModal exists and renders platform standard read-only notice and title', () => {
  const content = readFileSync(
    path.join(webDir, 'src/components/compliance/ConsentAgreementModal.tsx'),
    'utf8',
  )
  assert.match(content, /Platform Standard Policy · Read-Only Reference/, 'Must include read-only pill badge')
  assert.match(content, /Doodlepad Student Privacy &amp; Educational Safety Notice/, 'Must contain agreement title')
  assert.match(
    content,
    /This standard institutional agreement is managed at the platform level and cannot be modified by school operators\./,
    'Must contain footer explanation',
  )
  assert.match(content, /Purpose-Limited Educational Use/, 'Must include section 1')
  assert.match(content, /Children(&apos;|')s Privacy Standards/, 'Must include section 2')
  assert.match(content, /Interactive Whiteboards, Video Sessions &amp; Media Consent/, 'Must include section 3')
  assert.match(content, /Student Code of Conduct &amp; Collaborative Etiquette/, 'Must include section 4')
  assert.match(content, /Account Security &amp; Guardian Responsibilities/, 'Must include section 5')
  assert.match(content, /Parental Rights, Inspection &amp; Revocation/, 'Must include section 6')
})
