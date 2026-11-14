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

test('admin schools page contains Edit School button and modal with user permission management link', () => {
  const content = readSource('src/app/admin/schools/page.tsx')

  // Edit School button in the list
  assert.ok(
    content.includes('openEditModal(s)'),
    'Each school row must have an Edit School button opening edit modal',
  )
  assert.ok(
    content.includes('Edit School'),
    'Must have button labeled Edit School',
  )

  // Edit modal fields
  assert.ok(content.includes('Edit School:'), 'Edit modal must display Edit School title')
  assert.ok(content.includes('editName'), 'Must bind editName input')
  assert.ok(content.includes('editPhilosophy'), 'Must bind editPhilosophy select')
  assert.ok(content.includes('operatorMode'), 'Must provide operator assignment mode')
  assert.ok(content.includes('editOperatorId'), 'Must support assigning existing user ID')
  assert.ok(content.includes('editOperatorEmail'), 'Must support entering new operator email')

  // Deep link to /admin?schoolId=
  assert.ok(
    content.includes('/admin?schoolId='),
    'Must provide deep link to manage users & permissions at /admin?schoolId=',
  )
  assert.ok(
    content.includes('Manage Users'),
    'Must have quick link button to Manage Users',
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
