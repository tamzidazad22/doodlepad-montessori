import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

const assignmentsClientSrc = readSource('src/app/(dashboard)/assignments/AssignmentsClient.tsx')
const studentDrawerSrc = readSource('src/components/students/StudentAssignmentDrawer.tsx')
const draftRouteSrc = readSource('src/app/api/assignments/[id]/submissions/draft/route.ts')
const submissionsRouteSrc = readSource('src/app/api/assignments/[id]/submissions/route.ts')

// ─── 1. Simplified 2-Step Assignment Creation Flow ────────────────────────────

test('Assignment Builder is structured as a clean 2-step flow', () => {
  // Verifies state management for 2-step flow
  assert.match(assignmentsClientSrc, /const\s+\[builderStep,\s*setBuilderStep\]\s*=\s*useState<1\s*\|\s*2>\(1\)/)

  // Step 1 and Step 2 tabs
  assert.match(assignmentsClientSrc, /<span>Core Details<\/span>/)
  assert.match(assignmentsClientSrc, /<span>Content & Materials<\/span>/)

  // Next and Back buttons for step navigation
  assert.match(assignmentsClientSrc, /setBuilderStep\(2\)/)
  assert.match(assignmentsClientSrc, /setBuilderStep\(1\)/)
})

test('Assignment Builder Step 1 includes Core Details and strips unneeded clutter', () => {
  // Core fields in Step 1: Title, Assignment Type, Class, Due Date, Grading Style
  assert.match(assignmentsClientSrc, /Assignment Title/)
  assert.match(assignmentsClientSrc, /Assignment Type/)
  assert.match(assignmentsClientSrc, /Standard Assignment/)
  assert.match(assignmentsClientSrc, /Real-Time Collab/)
  assert.match(assignmentsClientSrc, /Class/)
  assert.match(assignmentsClientSrc, /Grading Scale/)

  // Due date uses custom DatePicker without separate due time input
  assert.match(assignmentsClientSrc, /<DatePicker[\s\S]*?builderDueDate/)
  assert.doesNotMatch(assignmentsClientSrc, /type="time"/)
  // Due time defaults to 17:00 / 5:00 PM
  assert.match(assignmentsClientSrc, /T17:00:00/)

  // Objectives tag chips input stripped from builder
  assert.doesNotMatch(assignmentsClientSrc, /placeholder="Add an objective and press Enter"/)
  assert.doesNotMatch(assignmentsClientSrc, /builderObjectiveInput/)
})

test('Assignment Builder Step 2 houses instructions, materials, and real-time collab canvas notice', () => {
  // Step 2 content
  assert.match(assignmentsClientSrc, /Instructions \/ Prompt/)
  assert.match(assignmentsClientSrc, /Worksheet & Template Materials/)
  assert.match(assignmentsClientSrc, /Students draw on this canvas \(or a blank canvas if no worksheet is attached\)\. Progress syncs live\./)
})

// ─── 2. Real-Time Collab Assignment Type & Badges ─────────────────────────────

test('AssignmentsClient supports real_time_collab type with card badges and action buttons', () => {
  // Type definition and state
  assert.match(assignmentsClientSrc, /'real_time_collab'/)
  assert.match(assignmentsClientSrc, /builderAssignmentType === 'real_time_collab'/)

  // Badge on Assignment Cards
  assert.match(assignmentsClientSrc, /Real-Time Collab/)

  // Button to open Live Collab Grid
  assert.match(assignmentsClientSrc, /handleOpenCollabGrid\(assignment\)/)
  assert.match(assignmentsClientSrc, /Live Collab Grid/)
})

// ─── 3. Teacher Live Collab Grid & Inspection Modal ───────────────────────────

test('Teacher Live Collab Grid polls submissions every 2.5s and renders live student slates', () => {
  // 2.5s polling interval
  assert.match(assignmentsClientSrc, /setInterval\(fetchCollabData,\s*2500\)/)
  assert.match(assignmentsClientSrc, /\/api\/assignments\/\$\{collabAssignment\.id\}\/submissions/)

  // Live Collab Grid full-screen view with status beacon
  assert.match(assignmentsClientSrc, /fixed inset-0 z-50 flex flex-col bg-slate-50 overflow-hidden/)
  assert.match(assignmentsClientSrc, /Live Student Screens/)
  assert.match(assignmentsClientSrc, /Auto-syncing live \(2\.5s\)/)

  // Status dropdown filter: All, Active Now, Working, Submitted, Not Started
  assert.match(assignmentsClientSrc, /<select[\s\S]*?value=\{collabFilter\}/)
  assert.match(assignmentsClientSrc, /<option value="all">All Students/)
  assert.match(assignmentsClientSrc, /<option value="active">Active Now/)
  assert.match(assignmentsClientSrc, /<option value="working">Working/)
  assert.match(assignmentsClientSrc, /<option value="submitted">Submitted/)
  assert.match(assignmentsClientSrc, /<option value="not_started">Not Started/)

  // View mode switcher: Grid vs Slide View
  assert.match(assignmentsClientSrc, /setCollabViewMode\('grid'\)/)
  assert.match(assignmentsClientSrc, /setCollabViewMode\('slide'\)/)
  assert.match(assignmentsClientSrc, /LayoutGrid/)
  assert.match(assignmentsClientSrc, /GalleryHorizontal/)

  // Slide View presentation: broader canvas, sequential navigation, student chips
  assert.match(assignmentsClientSrc, /aspect-16\/10/)
  assert.match(assignmentsClientSrc, /Student \{safeSlideIndex \+ 1\} of \{filteredStudents\.length\}/)
  assert.match(assignmentsClientSrc, /setCollabSlideIndex/)

  // Amalgamation with Submissions View (bidirectional mode switcher)
  assert.match(assignmentsClientSrc, /Switch to Live Student Screens/)
  assert.match(assignmentsClientSrc, /Switch to Submissions List/)

  // Student card renders MiniBoard preview from vector strokes
  assert.match(assignmentsClientSrc, /<MiniBoard/)
  assert.match(assignmentsClientSrc, /Inspect & Grade →/)
})

test('Teacher Live Collab Grid includes inspection drawer with 1-click grading', () => {
  // Inspection modal state & triggers
  assert.match(assignmentsClientSrc, /collabInspectStudent/)
  assert.match(assignmentsClientSrc, /handleSelectCollabStudent\(student\)/)

  // 1-Click grading action buttons
  assert.match(assignmentsClientSrc, /1-Click Approve & Mark Reviewed/)
  assert.match(assignmentsClientSrc, /Request Revision/)
  assert.match(assignmentsClientSrc, /handleCollabGrade\('reviewed'\)/)
  assert.match(assignmentsClientSrc, /handleCollabGrade\('revision_requested'\)/)
})

// ─── 4. Student Direct Slate Opening with Auto-Sync ───────────────────────────

test('Student view opens directly into StudentAssignmentSlate for real_time_collab', () => {
  // In AssignmentsClient.tsx student station
  assert.match(assignmentsClientSrc, /assignment\.submission_types\?\.includes\('real_time_collab'\)/)
  assert.match(assignmentsClientSrc, /setSlateOpen\(true\)/)
  assert.match(assignmentsClientSrc, /StudentAssignmentSlate/)

  // In StudentAssignmentDrawer.tsx
  assert.match(studentDrawerSrc, /isRealTimeCollab/)
  assert.match(studentDrawerSrc, /<StudentAssignmentSlate/)

  // Blank canvas fallback when no template material exists
  assert.match(assignmentsClientSrc, /id:\s*'blank'/)
  assert.match(assignmentsClientSrc, /title:\s*'Blank Canvas'/)
  assert.match(assignmentsClientSrc, /isRealTimeCollab && materials\.length === 0/)
  assert.match(assignmentsClientSrc, /🎨 Start Working on My Slate/)
  assert.match(studentDrawerSrc, /id:\s*'blank'/)
  assert.match(studentDrawerSrc, /title:\s*'Blank Canvas'/)
})

// ─── 5. API Draft & Submissions Routes Support Live Collab Grid ────────────────

test('Draft route records _updated_at and submitted_at for live tracking', () => {
  assert.match(draftRouteSrc, /updatedAnswers\._updated_at\s*=\s*new Date\(\)\.toISOString\(\)/)
  assert.match(draftRouteSrc, /submitted_at:\s*new Date\(\)\.toISOString\(\)/)
  // Student lookup uses student_accounts table
  assert.match(draftRouteSrc, /from\('student_accounts'\)/)
  assert.match(draftRouteSrc, /account\?\.student_id/)
})

test('Submissions PATCH route supports studentId fallback for unsubmitted draft grading', () => {
  assert.match(submissionsRouteSrc, /studentId/)
  assert.match(submissionsRouteSrc, /targetSubmissionId/)
  assert.match(submissionsRouteSrc, /submission_type:\s*'real_time_collab'/)
})
