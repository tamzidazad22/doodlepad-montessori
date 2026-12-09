import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

test('admin page replaced emoji role pill tabs with a role dropdown selector', () => {
  const content = readSource('src/app/admin/page.tsx')
  assert.equal(content.includes('👑 Platform Admins'), false, 'No emoji pill for platform admins')
  assert.equal(content.includes('🏫 School Admins'), false, 'No emoji pill for school admins')
  assert.equal(content.includes('🎓 Teachers'), false, 'No emoji pill for teachers')
  assert.equal(content.includes('👨‍👩‍👧 Parents'), false, 'No emoji pill for parents')
  assert.equal(content.includes('🎒 Students'), false, 'No emoji pill for students')

  assert.ok(content.includes('value={selectedRoleTab}'), 'Must have role select bound to selectedRoleTab')
  assert.ok(content.includes('onChange={(e) => setSelectedRoleTab(e.target.value as RoleFilterTab)}'), 'Must update selectedRoleTab on change')
})

test('attendance timeclock replaced quick filter pill buttons with status dropdown', () => {
  const content = readSource('src/app/(dashboard)/attendance/AttendanceTimeclockClient.tsx')
  assert.equal(content.includes('Door-Tablet Quick Filter Tabs'), false, 'Door quick filter pill tabs removed')
  assert.ok(content.includes('value={rosterFilter}'), 'Must have select bound to rosterFilter')
  assert.ok(content.includes('onChange={(e) => setRosterFilter(e.target.value as AttendanceRosterFilter)}'), 'Must update rosterFilter on change')
})

test('class workspace replaced role pills with role dropdown', () => {
  const content = readSource('src/app/(dashboard)/classes/ClassWorkspace.tsx')
  assert.ok(content.includes('value={roleFilter}'), 'Must have select bound to roleFilter')
  assert.ok(content.includes('onChange={(e) => setRoleFilter(e.target.value as'), 'Must update roleFilter on change')
})

test('operator billing replaced status pill buttons with invoice status dropdown', () => {
  const content = readSource('src/app/(dashboard)/billing/OperatorBilling.tsx')
  assert.ok(content.includes('value={filter}'), 'Must have select bound to filter')
  assert.ok(content.includes('onChange={(e) => setFilter(e.target.value as BillingFilter)}'), 'Must update billing filter on change')
})

test('enrolment replaced review pill buttons with status dropdown', () => {
  const content = readSource('src/app/(dashboard)/enrolment/EnrolmentClient.tsx')
  assert.ok(content.includes('value={tab}'), 'Must have select bound to tab')
  assert.match(content, /onChange=\{\(e\) => setTab\(e\.target\.value\b/, 'Must update tab on change')
  assert.match(content, /<option value="inquiries">Inquiries/, 'Must include inquiries in the status dropdown')
})

test('parent portal ChildFilter replaced chip links with dropdown select', () => {
  const content = readSource('src/components/portal/ChildFilter.tsx')
  assert.ok(content.includes('<select'), 'ChildFilter must use a select dropdown')
})

test('learner artifacts gallery replaced pill buttons with type dropdown', () => {
  const content = readSource('src/components/LearnerArtifactsGallery.tsx')
  assert.ok(content.includes('value={filter}'), 'Must have select bound to filter')
  assert.ok(content.includes('onChange={(e) => setFilter(e.target.value as'), 'Must update filter on change')
})
