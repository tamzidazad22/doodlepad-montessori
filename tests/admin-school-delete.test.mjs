import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

const routePath = path.join(root, 'src/app/api/admin/schools/route.ts')

// Helper to create route with custom mocks
function createRouteModule({
  platformAdminResult = { user: { id: 'admin-1', email: 'super@doodlepad.com' }, isSuperAdmin: true, role: 'super_admin' },
  schoolRecord = { id: 'c3d9b1a0-4b2a-4a6c-9a4f-5f0e1c2d3e4f', name: 'Oak Grove Academy', operator_id: 'op-1' },
  usersList = [
    {
      id: 'op-1',
      email: 'operator@oakgrove.com',
      app_metadata: { role: 'school_admin', school_id: 'c3d9b1a0-4b2a-4a6c-9a4f-5f0e1c2d3e4f' },
      user_metadata: { full_name: 'Jane Operator' },
    },
    {
      id: 'teacher-1',
      email: 'teacher@oakgrove.com',
      app_metadata: { role: 'teacher', school_id: 'c3d9b1a0-4b2a-4a6c-9a4f-5f0e1c2d3e4f' },
    },
    {
      id: 'other-user',
      email: 'other@other.com',
      app_metadata: { role: 'school_admin', school_id: '00000000-0000-0000-0000-000000000000' },
    },
  ],
  deleteError = null,
  userDeleteError = null,
} = {}) {
  const deletedFromTables = []
  const updatedUsers = []
  const deletedUsers = []

  const mockAdminClient = {
    from: (table) => {
      let filterEq = {}
      const query = {
        select: () => query,
        eq: (col, val) => {
          filterEq[col] = val
          return query
        },
        maybeSingle: async () => {
          if (table === 'schools') {
            if (schoolRecord && filterEq['id'] === schoolRecord.id) {
              return { data: schoolRecord, error: null }
            }
            return { data: null, error: null }
          }
          return { data: null, error: null }
        },
        delete: () => {
          return {
            eq: async (col, val) => {
              deletedFromTables.push({ table, col, val })
              if (table === 'schools' && deleteError) {
                return { error: deleteError }
              }
              return { error: null }
            },
          }
        },
      }
      return query
    },
    auth: {
      admin: {
        listUsers: async () => ({
          data: { users: usersList },
          error: null,
        }),
        deleteUser: async (userId) => {
          deletedUsers.push(userId)
          const err = typeof userDeleteError === 'function' ? userDeleteError(userId) : userDeleteError
          if (err) {
            return { data: null, error: err }
          }
          return { data: { user: null }, error: null }
        },
        updateUserById: async (userId, payload) => {
          updatedUsers.push({ userId, payload })
          return { error: null }
        },
      },
    },
  }

  const mod = loadTypescript(routePath, {
    'next/server': {
      NextResponse: {
        json: (body, init = {}) => ({
          status: init.status ?? 200,
          body,
          json: async () => body,
        }),
      },
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => mockAdminClient,
    },
    '@/lib/admin-access': {
      requirePlatformAdmin: async () => platformAdminResult,
    },
    '@/lib/email': {
      emailConfigured: () => false,
      sendEmail: async () => ({ sent: false }),
    },
    '@/lib/email-templates': {
      operatorWelcomeEmail: () => ({ subject: '', html: '', text: '' }),
    },
    '@/lib/site-origin': {
      siteOrigin: () => 'http://localhost:3000',
    },
    '@/lib/admin-school-health': {
      calculateSchoolMrr: () => ({ mrr: '$0', mrrAmount: 0 }),
      calculateOverdueInvoices: () => 0,
      calculateLastActivityAt: () => null,
    },
  })

  return {
    handlers: mod,
    deletedFromTables,
    updatedUsers,
    deletedUsers,
  }
}

// =========================================================================
// Backend API Route Tests: DELETE /api/admin/schools
// =========================================================================

test('DELETE returns 401 when user is not signed in / unauthorized', async () => {
  const { handlers } = createRouteModule({
    platformAdminResult: { error: 'Sign in to continue.', status: 401 },
  })

  const req = {
    url: 'http://localhost:3000/api/admin/schools?id=c3d9b1a0-4b2a-4a6c-9a4f-5f0e1c2d3e4f',
    json: async () => ({}),
  }

  const res = await handlers.DELETE(req)
  assert.equal(res.status, 401)
  assert.equal(res.body.error, 'Sign in to continue.')
})

test('DELETE returns 403 when user is a platform admin but not a super admin', async () => {
  const { handlers } = createRouteModule({
    platformAdminResult: {
      user: { id: 'admin-2', email: 'regular-admin@doodlepad.com' },
      isSuperAdmin: false,
      role: 'admin',
    },
  })

  const req = {
    url: 'http://localhost:3000/api/admin/schools?id=c3d9b1a0-4b2a-4a6c-9a4f-5f0e1c2d3e4f',
    json: async () => ({}),
  }

  const res = await handlers.DELETE(req)
  assert.equal(res.status, 403)
  assert.equal(res.body.error, 'Only Super Admins can delete schools.')
})

test('DELETE returns 400 when school ID is missing', async () => {
  const { handlers } = createRouteModule()

  const req = {
    url: 'http://localhost:3000/api/admin/schools',
    json: async () => ({}),
  }

  const res = await handlers.DELETE(req)
  assert.equal(res.status, 400)
  assert.ok(res.body.error.toLowerCase().includes('valid school id'))
})

test('DELETE returns 400 when school ID is not a valid UUID format', async () => {
  const { handlers } = createRouteModule()

  const req = {
    url: 'http://localhost:3000/api/admin/schools?id=not-a-uuid-123',
    json: async () => ({}),
  }

  const res = await handlers.DELETE(req)
  assert.equal(res.status, 400)
  assert.ok(res.body.error.toLowerCase().includes('valid school id'))
})

test('DELETE returns 404 when school record is not found', async () => {
  const { handlers } = createRouteModule({
    schoolRecord: null,
  })

  const req = {
    url: 'http://localhost:3000/api/admin/schools?id=c3d9b1a0-4b2a-4a6c-9a4f-5f0e1c2d3e4f',
    json: async () => ({}),
  }

  const res = await handlers.DELETE(req)
  assert.equal(res.status, 404)
  assert.equal(res.body.error, 'School not found')
})

test('DELETE successfully executes cascading dependent cleanup, deletes school, and permanently purges users via query param', async () => {
  const targetSchoolId = 'c3d9b1a0-4b2a-4a6c-9a4f-5f0e1c2d3e4f'
  const { handlers, deletedFromTables, deletedUsers } = createRouteModule()

  const req = {
    url: `http://localhost:3000/api/admin/schools?id=${targetSchoolId}`,
    json: async () => ({}),
  }

  const res = await handlers.DELETE(req)
  assert.equal(res.status, 200)
  assert.equal(res.body.success, true)
  assert.equal(res.body.deletedSchoolId, targetSchoolId)

  // Verify dependent child tables cleaned before school
  const cleanedTableNames = deletedFromTables.map((d) => d.table)
  assert.ok(cleanedTableNames.includes('school_curriculum_ai_usage'), 'Cleans school_curriculum_ai_usage')
  assert.ok(cleanedTableNames.includes('learning_sessions'), 'Cleans learning_sessions')
  assert.ok(cleanedTableNames.includes('school_classes'), 'Cleans school_classes')
  assert.ok(cleanedTableNames.includes('curriculum_catalog'), 'Cleans curriculum_catalog')
  assert.ok(cleanedTableNames.includes('schools'), 'Deletes from schools table')

  // Verify schools table is deleted last among tables
  const schoolDeleteIndex = cleanedTableNames.indexOf('schools')
  const classDeleteIndex = cleanedTableNames.indexOf('school_classes')
  assert.ok(schoolDeleteIndex > classDeleteIndex, 'School deleted after child tables')

  // Verify user purge: operator and staff members are permanently purged from Supabase Auth
  assert.equal(deletedUsers.length, 2, 'Permanently deletes operator and staff user accounts')
  assert.ok(deletedUsers.includes('op-1'), 'Purges operator account')
  assert.ok(deletedUsers.includes('teacher-1'), 'Purges teacher account')
  assert.ok(!deletedUsers.includes('other-user'), 'Does not purge users from other schools')
})

test('DELETE continues successfully and handles errors gracefully when individual user purge fails', async () => {
  const targetSchoolId = 'c3d9b1a0-4b2a-4a6c-9a4f-5f0e1c2d3e4f'
  const { handlers, deletedUsers } = createRouteModule({
    userDeleteError: (userId) => (userId === 'op-1' ? { message: 'Auth service timeout' } : null),
  })

  const req = {
    url: `http://localhost:3000/api/admin/schools?id=${targetSchoolId}`,
    json: async () => ({}),
  }

  const res = await handlers.DELETE(req)
  assert.equal(res.status, 200)
  assert.equal(res.body.success, true)
  assert.equal(res.body.deletedSchoolId, targetSchoolId)
  assert.equal(deletedUsers.length, 2, 'Still attempts deletion of all affected users')
})

test('DELETE successfully accepts school ID from JSON body', async () => {
  const targetSchoolId = 'c3d9b1a0-4b2a-4a6c-9a4f-5f0e1c2d3e4f'
  const { handlers, deletedFromTables } = createRouteModule()

  const req = {
    url: 'http://localhost:3000/api/admin/schools',
    json: async () => ({ id: targetSchoolId }),
  }

  const res = await handlers.DELETE(req)
  assert.equal(res.status, 200)
  assert.equal(res.body.success, true)
  assert.equal(res.body.deletedSchoolId, targetSchoolId)

  const schoolDelete = deletedFromTables.find((d) => d.table === 'schools')
  assert.ok(schoolDelete, 'Deletes from schools')
  assert.equal(schoolDelete.val, targetSchoolId)
})

// =========================================================================
// Backend API Route Tests: GET /api/admin/schools returns isSuperAdmin
// =========================================================================

test('GET handler includes isSuperAdmin privilege in response', () => {
  const routeSource = readSource('src/app/api/admin/schools/route.ts')

  assert.ok(
    routeSource.includes('isSuperAdmin: access.isSuperAdmin'),
    'GET handler must return isSuperAdmin: access.isSuperAdmin',
  )
})

// =========================================================================
// Frontend UI Tests: src/app/admin/schools/page.tsx
// =========================================================================

test('Frontend stores isSuperAdmin state from GET /api/admin/schools response', () => {
  const pageSource = readSource('src/app/admin/schools/page.tsx')

  assert.ok(
    pageSource.includes('const [isSuperAdmin, setIsSuperAdmin] = useState(false)'),
    'page.tsx must define isSuperAdmin state initialized to false',
  )
  assert.ok(
    pageSource.includes('setIsSuperAdmin(Boolean(data.isSuperAdmin))'),
    'applySchools must set isSuperAdmin from API response data',
  )
})

test('Frontend renders Delete button with Trash2 icon conditionally for Super Admins only', () => {
  const pageSource = readSource('src/app/admin/schools/page.tsx')

  assert.ok(
    pageSource.includes('Trash2'),
    'page.tsx must import and use Trash2 icon',
  )
  assert.ok(
    pageSource.includes('{isSuperAdmin && ('),
    'Delete button must be guarded by isSuperAdmin',
  )
  assert.ok(
    pageSource.includes('openDeleteModal(s)'),
    'Delete button must call openDeleteModal with the school',
  )
  assert.ok(
    pageSource.includes('>Delete</span>') || pageSource.includes('Delete</button>'),
    'Delete button must have Delete label',
  )
})

test('Frontend implements high-friction Delete School modal with strict confirmation safeguards', () => {
  const pageSource = readSource('src/app/admin/schools/page.tsx')

  // Header
  assert.ok(
    pageSource.includes('Delete School: {deletingSchool.name}'),
    'Modal header must display Delete School with the school name',
  )

  // Warning text
  assert.ok(
    pageSource.includes(
      'This action is permanent and cannot be undone. All classes, student records, invoices, attendance, and school configurations will be permanently removed.',
    ),
    'Modal must display exact required warning message',
  )

  // High-friction name confirmation
  assert.ok(
    pageSource.includes('deleteConfirmInput.trim() !== deletingSchool.name'),
    'Delete Permanently button must be disabled until exact school name is entered',
  )
  assert.ok(
    pageSource.includes('Delete Permanently'),
    'Action button must be labeled Delete Permanently',
  )

  // Loading spinner & immediate local removal
  assert.ok(
    pageSource.includes('animate-spin') || pageSource.includes('deleteLoading'),
    'Modal must show loading spinner state while deleting',
  )
  assert.ok(
    pageSource.includes('setSchools((prev) => prev.filter((s) => s.id !== removedId))'),
    'Local state must be updated immediately upon deletion',
  )
})
