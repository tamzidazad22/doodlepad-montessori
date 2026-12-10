import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const routePath = path.join(root, 'src/app/api/tuition-plans/route.ts')
const libPath = path.join(root, 'src/lib/tuition-plans.ts')

const tpLib = loadTypescript(libPath)

function createTestRoute(mockOverrides = {}) {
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
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          getUser: async () => ({
            data: { user: { id: 'op-123' } },
          }),
        },
      }),
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => mockOverrides.admin || {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { id: 'sch-1' } }),
            }),
          }),
        }),
      },
    },
    '@/lib/auth/roles': {
      getUserRole: () => 'operator',
    },
    '@/lib/admission-access': {
      isMissingColumn: () => false,
    },
    '@/lib/tuition-plans': tpLib,
  })
}

function makeRequest(url, options = {}) {
  const parsedUrl = new URL(url, 'http://localhost')
  return {
    nextUrl: parsedUrl,
    json: async () => options.body || {},
  }
}

test('DELETE /api/tuition-plans returns 400 when plan ID is missing', async () => {
  const route = createTestRoute()
  const req = makeRequest('/api/tuition-plans')
  const res = await route.DELETE(req)
  assert.equal(res.status, 400)
  assert.match(res.data.error, /Plan ID is required/)
})

test('DELETE /api/tuition-plans returns 409 when students are assigned to the plan in database', async () => {
  const mockAdmin = {
    from: (table) => {
      if (table === 'schools') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { id: 'sch-1' } }),
            }),
          }),
        }
      }
      if (table === 'students') {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ count: 2, error: null }),
            }),
          }),
        }
      }
      return {}
    },
  }

  const route = createTestRoute({ admin: mockAdmin })
  const req = makeRequest('/api/tuition-plans?id=plan-active-1')
  const res = await route.DELETE(req)
  assert.equal(res.status, 409)
  assert.match(res.data.error, /Cannot delete plan: active students are enrolled/)
})

test('DELETE /api/tuition-plans returns 409 when students are enrolled in in-memory fallback', async () => {
  tpLib.saveInMemoryTuitionPlan({
    id: 'mem-plan-enrolled',
    name: 'Enrolled Mem Plan',
    amount: 1000,
    schedule_days: 5,
  })
  tpLib.updateInMemoryStudentTuition('student-abc', {
    tuition_plan_id: 'mem-plan-enrolled',
  })

  const route = createTestRoute()
  const req = makeRequest('/api/tuition-plans?id=mem-plan-enrolled')
  const res = await route.DELETE(req)
  assert.equal(res.status, 409)
  assert.match(res.data.error, /Cannot delete plan: active students are enrolled/)
})

test('DELETE /api/tuition-plans deletes plan and returns success when no students enrolled', async () => {
  tpLib.saveInMemoryTuitionPlan({
    id: 'mem-plan-empty',
    name: 'Empty Plan to Delete',
    amount: 750,
    schedule_days: 3,
  })

  let deleted = false
  const mockAdmin = {
    from: (table) => {
      if (table === 'schools') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { id: 'sch-1' } }),
            }),
          }),
        }
      }
      if (table === 'students') {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ count: 0, error: null }),
            }),
          }),
        }
      }
      if (table === 'tuition_plans') {
        return {
          delete: () => ({
            eq: () => ({
              eq: async () => {
                deleted = true
                return { error: null }
              },
            }),
          }),
        }
      }
      return {}
    },
  }

  const route = createTestRoute({ admin: mockAdmin })
  const req = makeRequest('/api/tuition-plans?id=mem-plan-empty')
  const res = await route.DELETE(req)
  assert.equal(res.status, 200)
  assert.equal(res.data.success, true)
  assert.equal(res.data.deleted_id, 'mem-plan-empty')
  assert.equal(deleted, true)

  const plans = tpLib.getInMemoryTuitionPlans()
  assert.equal(plans.some((p) => p.id === 'mem-plan-empty'), false)
})

test('DELETE /api/tuition-plans extracts plan ID from JSON body', async () => {
  tpLib.saveInMemoryTuitionPlan({
    id: 'mem-plan-body',
    name: 'Plan in Body',
    amount: 300,
    schedule_days: 1,
  })

  const route = createTestRoute()
  const req = makeRequest('/api/tuition-plans', { body: { id: 'mem-plan-body' } })
  const res = await route.DELETE(req)
  assert.equal(res.status, 200)
  assert.equal(res.data.success, true)
  assert.equal(res.data.deleted_id, 'mem-plan-body')
})

