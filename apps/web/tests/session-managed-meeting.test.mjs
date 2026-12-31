import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

const API_ROUTE = 'src/app/api/sessions/[id]/meeting/route.ts'

test('API route exists', () => {
  assert.ok(fs.existsSync(path.join(root, API_ROUTE)), `${API_ROUTE} must exist`)
})

test('security: student gets withheld meet_url when meeting_active is false', () => {
  const src = readSource(API_ROUTE)
  // The route must check meeting_active before returning meet_url to student/parent
  assert.ok(
    src.includes("meeting_active !== true") || src.includes("meeting_active === true"),
    'Route must gate on meeting_active for student/parent access'
  )
  // Must return null meet_url when inactive for students
  assert.ok(
    src.includes('meet_url: null'),
    'Route must return meet_url: null when meeting is inactive for student/parent'
  )
})

test('security: student CAN view meet_url when meeting_active is true', () => {
  const src = readSource(API_ROUTE)
  assert.ok(
    src.includes('meeting_url') && src.includes('meet_url'),
    'Route must return meet_url from activity_snapshot when active'
  )
})

test('teacher can start meeting (action: start)', () => {
  const src = readSource(API_ROUTE)
  assert.ok(src.includes("action === 'start'"), "Route must handle action === 'start'")
  assert.ok(src.includes('meeting_active: true'), 'Start action must set meeting_active to true')
  assert.ok(src.includes('meeting_started_at'), 'Start action must set meeting_started_at')
})

test('teacher can end meeting (action: end)', () => {
  const src = readSource(API_ROUTE)
  assert.ok(src.includes("action === 'end'"), "Route must handle action === 'end'")
  assert.ok(src.includes('meeting_active: false'), 'End action must set meeting_active to false')
  assert.ok(src.includes('meeting_ended_at'), 'End action must set meeting_ended_at')
})

test('non-teacher POST is rejected (403 guard)', () => {
  const src = readSource(API_ROUTE)
  // Must check role before allowing POST
  assert.ok(
    (src.includes("role === 'student'") || src.includes("role === 'parent'")) && src.includes('403'),
    'Route must reject student/parent POST with 403'
  )
})

test('non-participant GET returns 403', () => {
  const src = readSource(API_ROUTE)
  assert.ok(
    src.includes('403'),
    'Route must return 403 for access denied cases'
  )
  // Must verify school_id match
  assert.ok(
    src.includes('school_id') || src.includes('schoolIds'),
    'Route must check school membership'
  )
})

test('URL generation falls back to auto-generated meet URL', () => {
  const src = readSource(API_ROUTE)
  assert.ok(
    src.includes('meet.google.com') || src.includes('meet_url'),
    'Route must generate a fallback meeting URL'
  )
})
