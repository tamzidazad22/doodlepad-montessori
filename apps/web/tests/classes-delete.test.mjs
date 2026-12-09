import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const routePath = path.join(root, 'src/app/api/classes/route.ts')

function createTestRoute(contextOverride) {
  const mergedContext =
    contextOverride && 'error' in contextOverride
      ? contextOverride
      : {
          isOperator: true,
          isSuperAdmin: false,
          ...contextOverride,
        }
  return loadTypescript(routePath, {
    'next/server': {
      NextResponse: {
        json: (data, init) => ({
          status: init?.status ?? 200,
          data,
          ...data,
          json: async () => data,
        }),
      },
    },
    '@/lib/classes-server': {
      getClassesContext: async () => mergedContext,
    },
  })
}

function makeRequest(url, body) {
  const parsedUrl = new URL(url, 'http://localhost')
  return {
    nextUrl: parsedUrl,
    json: async () => body,
  }
}

test('DELETE rejects unauthenticated or unauthorized users', async () => {
  const { DELETE } = createTestRoute({
    error: 'Only school operators can manage classes.',
    status: 403,
  })

  const req = makeRequest('/api/classes?id=77777777-7777-4777-8777-777777777777')
  const res = await DELETE(req)
  assert.equal(res.status, 403)
  assert.equal(res.error, 'Only school operators can manage classes.')
})

test('DELETE rejects non-operator and non-super-admin with 403', async () => {
  const { DELETE } = createTestRoute({
    schoolId: 'school-1',
    isOperator: false,
    isSuperAdmin: false,
    admin: {},
  })

  const req = makeRequest('/api/classes?id=77777777-7777-4777-8777-777777777777')
  const res = await DELETE(req)
  assert.equal(res.status, 403)
  assert.equal(res.error, 'Only school operators can delete classes.')
})

test('DELETE rejects invalid or missing UUID with 400', async () => {
  const { DELETE } = createTestRoute({
    schoolId: 'school-1',
    admin: {},
  })

  // Missing id
  const req1 = makeRequest('/api/classes')
  const res1 = await DELETE(req1)
  assert.equal(res1.status, 400)
  assert.match(res1.error, /valid/i)

  // Non-uuid
  const req2 = makeRequest('/api/classes?id=not-a-uuid')
  const res2 = await DELETE(req2)
  assert.equal(res2.status, 400)
  assert.match(res2.error, /valid/i)
})

test('DELETE returns 404 when target class is not found', async () => {
  const classId = '77777777-7777-4777-8777-777777777777'
  const mockAdmin = {
    from: (table) => {
      assert.equal(table, 'school_classes')
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: null, error: null }),
      }
      return query
    },
  }

  const { DELETE } = createTestRoute({
    schoolId: 'school-1',
    admin: mockAdmin,
  })

  const req = makeRequest(`/api/classes?id=${classId}`)
  const res = await DELETE(req)
  assert.equal(res.status, 404)
  assert.equal(res.error, 'Class not found')
})

test('DELETE cleans up dependent rows and deletes school_classes', async () => {
  const schoolId = '11111111-1111-4111-8111-111111111111'
  const classId = '22222222-2222-4222-8222-222222222222'
  const sessionIds = ['sess-1', 'sess-2']

  const deletedOperations = []
  const updatedOperations = []

  const mockAdmin = {
    from: (table) => {
      let currentOp = 'select'
      let currentPatch = null
      const q = {
        select: (cols) => {
          currentOp = 'select'
          return q
        },
        eq: (col, val) => {
          if (currentOp === 'delete') {
            deletedOperations.push({ table, op: 'eq', col, val })
          } else if (currentOp === 'update') {
            updatedOperations.push({ table, patch: currentPatch, col, val })
          }
          return q
        },
        in: (col, vals) => {
          if (currentOp === 'delete') {
            deletedOperations.push({ table, op: 'in', col, vals })
          }
          return q
        },
        delete: () => {
          currentOp = 'delete'
          return q
        },
        update: (patch) => {
          currentOp = 'update'
          currentPatch = patch
          return q
        },
        maybeSingle: async () => {
          if (table === 'school_classes') {
            return { data: { id: classId, name: 'Grade 1 - Section A' }, error: null }
          }
          return { data: null, error: null }
        },
        then: (resolve) => {
          if (table === 'learning_sessions' && currentOp === 'select') {
            return Promise.resolve(resolve({
              data: sessionIds.map((id) => ({ id })),
              error: null,
            }))
          }
          return Promise.resolve(resolve({ data: [], error: null }))
        },
      }
      return q
    },
  }

  const { DELETE } = createTestRoute({
    schoolId,
    admin: mockAdmin,
  })

  const req = makeRequest(`/api/classes?id=${classId}`)
  const res = await DELETE(req)

  assert.equal(res.status, 200)
  assert.equal(res.success, true)
  assert.equal(res.deletedId, classId)

  // Verify learning_sessions dependent cleanup
  const sessionDependentTables = [
    'learning_session_history',
    'learning_work',
    'learning_records',
    'family_learning_updates',
    'learning_files',
    'gradebook_scores',
    'learning_sessions',
  ]
  for (const t of sessionDependentTables) {
    const found = deletedOperations.find((op) => op.table === t && op.op === 'in')
    assert.ok(found, `Expected ${t} to be cleaned up for sessions`)
    assert.deepEqual(found.vals, sessionIds)
  }

  // Verify other dependent tables
  const otherTables = [
    'school_class_history',
    'class_materials',
    'weekly_themes',
    'whiteboard_boards',
    'newsletters',
    'gradebook_skills',
    'announcements',
    'daily_feed',
    'school_classes',
  ]
  for (const t of otherTables) {
    const found = deletedOperations.find((op) => op.table === t && (op.col === 'class_id' || op.col === 'id'))
    assert.ok(found, `Expected ${t} to be deleted`)
    assert.equal(found.val, classId)
  }

  // Verify updates (disassociating class_id)
  const assignmentsUpdate = updatedOperations.find((op) => op.table === 'assignments')
  assert.ok(assignmentsUpdate, 'Expected assignments to have class_id disassociated')
  assert.deepEqual(assignmentsUpdate.patch, { class_id: null })
  assert.equal(assignmentsUpdate.val, classId)

  const messagesUpdate = updatedOperations.find((op) => op.table === 'messages')
  assert.ok(messagesUpdate, 'Expected messages to have class_id disassociated')
  assert.deepEqual(messagesUpdate.patch, { class_id: null })
  assert.equal(messagesUpdate.val, classId)
})

test('DELETE supports reading id from JSON body when query param is absent', async () => {
  const schoolId = '11111111-1111-4111-8111-111111111111'
  const classId = '33333333-3333-4333-8333-333333333333'

  let targetChecked = false
  const mockAdmin = {
    from: (table) => {
      const q = {
        select: () => q,
        eq: (col, val) => {
          if (table === 'school_classes' && col === 'id' && val === classId) {
            targetChecked = true
          }
          return q
        },
        in: () => q,
        delete: () => q,
        update: () => q,
        maybeSingle: async () => ({
          data: { id: classId, name: 'Studio Art' },
          error: null,
        }),
        then: (resolve) => Promise.resolve(resolve({ data: [], error: null })),
      }
      return q
    },
  }

  const { DELETE } = createTestRoute({
    schoolId,
    admin: mockAdmin,
  })

  const req = makeRequest('/api/classes', { id: classId })
  const res = await DELETE(req)
  assert.equal(res.status, 200)
  assert.equal(res.success, true)
  assert.equal(res.deletedId, classId)
  assert.ok(targetChecked, 'Class ID from JSON body was correctly processed')
})
