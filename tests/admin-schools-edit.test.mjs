import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

test('admin schools page has unified Create School button and eliminated duplicate triggers', () => {
  const content = readSource('src/app/admin/schools/page.tsx')

  // Check no old terminology
  assert.equal(
    content.toLowerCase().includes('create client profile'),
    false,
    'Must not contain legacy phrase "create client profile"',
  )
  assert.equal(
    content.toLowerCase().includes('provision a new school profile'),
    false,
    'Must not contain duplicate action "provision a new school profile"',
  )
  assert.equal(
    content.toLowerCase().includes('client profile created!'),
    false,
    'Must not contain legacy banner "Client Profile Created!"',
  )

  // Verify header has single primary creation button labeled Create School
  const headerCreateMatches = content.match(/<button[\s\S]*?onClick=\{openCreateModal\}[\s\S]*?>[\s\S]*?Create School[\s\S]*?<\/button>/g)
  assert.ok(headerCreateMatches, 'Header must contain Create School button')
  assert.equal(
    headerCreateMatches.length,
    1,
    'Must have exactly one trigger button bound to openCreateModal with label Create School',
  )

  // Modal banner & button
  assert.ok(content.includes('School Created!'), 'Success state must show "School Created!"')
  assert.ok(content.includes('Copy School Login & Invite Details'), 'Copy button must use school terminology')
})

test('admin schools page contains Edit School and Manage Users deep links and eliminates legacy single-operator modal', () => {
  const content = readSource('src/app/admin/schools/page.tsx')

  // Edit School link to /admin/schools/${s.id}/config?tab=modules
  assert.ok(
    content.includes('/admin/schools/${s.id}/config?tab=modules'),
    'Each school row must link to module configuration (/admin/schools/${s.id}/config?tab=modules)',
  )
  assert.ok(
    content.includes('Edit School'),
    'Must have link labeled Edit School',
  )

  // Manage Users link to /admin/schools/${s.id}/config?tab=users
  assert.ok(
    content.includes('/admin/schools/${s.id}/config?tab=users'),
    'Each school row must link to user management (/admin/schools/${s.id}/config?tab=users)',
  )
  assert.ok(
    content.includes('Manage Users'),
    'Must have link labeled Manage Users',
  )

  // View as Operator button
  assert.ok(
    content.includes('View as Operator'),
    'Must have button labeled View as Operator',
  )
  assert.ok(
    content.includes('handleViewAsOperator(s)'),
    'Must trigger handleViewAsOperator for support impersonation',
  )

  // Verify legacy single-operator modal trigger and handlers are removed
  assert.equal(
    content.includes('openEditModal'),
    false,
    'Must not contain legacy openEditModal trigger',
  )
  assert.equal(
    content.includes('isEditModalOpen'),
    false,
    'Must not contain legacy isEditModalOpen state',
  )
  assert.equal(
    content.includes('<span>Operator</span>'),
    false,
    'Must not contain obsolete standalone Operator button',
  )
  assert.equal(
    content.includes('Reassign Operator:'),
    false,
    'Must not contain legacy Reassign Operator modal',
  )
})

test('admin schools API route exports PATCH handler supporting school edits and operator reassignments', () => {
  const content = readSource('src/app/api/admin/schools/route.ts')

  assert.ok(
    content.includes('export async function PATCH'),
    'route.ts must export a PATCH handler',
  )
  assert.ok(
    content.includes('requirePlatformAdmin()'),
    'PATCH handler must enforce platform admin authentication',
  )
  assert.ok(
    content.includes('schoolId'),
    'PATCH handler must validate schoolId',
  )
  assert.ok(
    content.includes('updates.name ='),
    'PATCH handler must handle updating school name',
  )
  assert.ok(
    content.includes('updates.philosophy ='),
    'PATCH handler must handle updating school philosophy',
  )
  assert.ok(
    content.includes('updates.operator_id ='),
    'PATCH handler must handle operator assignment and reassignment',
  )
  assert.ok(
    content.includes('operatorEmail'),
    'PATCH handler must support assigning or creating operator by email',
  )
  assert.ok(
    content.includes("from('schools')") && content.includes('.update('),
    'PATCH handler must execute update on schools table',
  )
})
