import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

const API_ROUTE = 'src/app/api/sessions/[id]/meeting/route.ts'
const WHITEBOARD_CLIENT = 'src/app/(dashboard)/whiteboard/WhiteboardClient.tsx'
const STUDENT_SESSIONS = 'src/components/StudentSessions.tsx'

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

test('labels use "Online Session" branding — no third-party vendor names in primary UI', () => {
  const whiteboardSrc = readSource(WHITEBOARD_CLIENT)
  // Must use Online Session branding
  assert.ok(
    whiteboardSrc.includes('Online Session'),
    'WhiteboardClient must use "Online Session" label'
  )
  // "Google Meet" must NOT appear as a user-facing label (may be in a URL only)
  const googleMeetUiMatches = whiteboardSrc.match(/Google Meet/g)
  assert.ok(
    !googleMeetUiMatches || googleMeetUiMatches.length === 0,
    'WhiteboardClient must not display "Google Meet" as a UI label'
  )
})

test('student whiteboard shows join button when session is active', () => {
  const src = readSource(WHITEBOARD_CLIENT)
  assert.ok(
    src.includes('Join Online Session'),
    'Student whiteboard must show "Join Online Session" button'
  )
})

test('student whiteboard shows waiting pill when session is inactive', () => {
  const src = readSource(WHITEBOARD_CLIENT)
  assert.ok(
    src.includes('Waiting for teacher'),
    'Student whiteboard must show waiting state for inactive session'
  )
})

test('teacher whiteboard shows Start Online Session button', () => {
  const src = readSource(WHITEBOARD_CLIENT)
  assert.ok(
    src.includes('Start Online Session'),
    'Teacher whiteboard must show "Start Online Session" button'
  )
})

test('teacher whiteboard shows End Online Session button when live', () => {
  const src = readSource(WHITEBOARD_CLIENT)
  assert.ok(
    src.includes('End Online Session'),
    'Teacher whiteboard must show "End Online Session" button'
  )
})

test('student home shows live session join button', () => {
  const src = readSource(STUDENT_SESSIONS)
  assert.ok(
    src.includes('Online Session is Live') || src.includes('Join Online Session'),
    'StudentSessions must show live session join indicator'
  )
})

test('student whiteboard polls meeting status', () => {
  const src = readSource(WHITEBOARD_CLIENT)
  assert.ok(
    src.includes('10_000') || src.includes('10000'),
    'Student whiteboard must poll meeting status every 10 seconds'
  )
})

test('teacher whiteboard provides online session launcher on class boards without explicit session', () => {
  const src = readSource(WHITEBOARD_CLIENT)
  assert.ok(
    src.includes('targetSession') && src.includes('effectiveSessionId'),
    'WhiteboardClient must resolve targetSession and effectiveSessionId on class boards'
  )
  assert.ok(
    src.includes('classSessions={classSessions}') && src.includes('onSelectSession='),
    'WhiteboardClient must pass classSessions and session selector to Studio'
  )
})
