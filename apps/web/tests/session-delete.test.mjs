import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

const routeSrc = readSource('src/app/api/learning-workspace/route.ts')
const workspaceSrc = readSource('src/components/LearningWorkspace.tsx')
const studentWorkspaceServerSrc = readSource('src/lib/student-workspace-server.ts')

test('API route handles delete_session action with ownership verification and cascade deletions', () => {
  // Action check
  assert.match(routeSrc, /b\.action === 'delete_session'/)

  // Input validation
  assert.match(routeSrc, /!b\.id\s*\|\|\s*typeof b\.id !== 'string'/)

  // Ownership verification against learning_sessions and school_id
  assert.match(routeSrc, /\.from\('learning_sessions'\)/)
  assert.match(routeSrc, /\.eq\('school_id',\s*context\.schoolId\)/)

  // Unlink foreign keys before deletion
  assert.match(
    routeSrc,
    /\.from\('gradebook_scores'\)\s*\.update\(\{\s*session_id:\s*null\s*\}\)\s*\.eq\('session_id',\s*b\.id\)/,
  )
  assert.match(
    routeSrc,
    /\.from\('assignments'\)\s*\.update\(\{\s*session_id:\s*null\s*\}\)\s*\.eq\('session_id',\s*b\.id\)/,
  )

  // Cascade deletion of child records and session
  assert.match(routeSrc, /\.from\('learning_session_history'\)\s*\.delete\(\)\s*\.eq\('session_id',\s*b\.id\)/)
  assert.match(routeSrc, /\.from\('learning_work'\)\s*\.delete\(\)\s*\.eq\('session_id',\s*b\.id\)/)
  assert.match(routeSrc, /\.from\('learning_records'\)\s*\.delete\(\)\s*\.eq\('session_id',\s*b\.id\)/)
  assert.match(routeSrc, /\.from\('family_learning_updates'\)\s*\.delete\(\)\s*\.eq\('session_id',\s*b\.id\)/)
  assert.match(routeSrc, /\.from\('learning_files'\)\s*\.delete\(\)\s*\.eq\('session_id',\s*b\.id\)/)
  assert.match(
    routeSrc,
    /\.from\('learning_sessions'\)\s*\.delete\(\)\s*\.eq\('id',\s*b\.id\)\s*\.eq\('school_id',\s*context\.schoolId\)/,
  )

  // Error handling on deletion failure
  assert.match(routeSrc, /if\s*\(delErr\)/)
  assert.match(routeSrc, /return\s+NextResponse\.json\(\{\s*error:\s*delErr\.message\s*\|\|\s*'Could not delete session\.'\s*\},/s)

  // Success response
  assert.match(routeSrc, /NextResponse\.json\(\{\s*ok:\s*true,\s*deleted_id:\s*b\.id\s*\}\)/)
})

test('student workspace server filters out cancelled sessions', () => {
  assert.match(
    studentWorkspaceServerSrc,
    /\.from\('learning_sessions'\)[\s\S]*?\.neq\('status',\s*'cancelled'\)/,
  )
})

test('LearningWorkspace provides handleDeleteSession with confirmation and UI delete buttons', () => {
  // handleDeleteSession definition
  assert.match(workspaceSrc, /handleDeleteSession/)

  // Confirmation dialog with destructive variant
  assert.match(workspaceSrc, /confirm\(\{[\s\S]*title:\s*'Delete this session\?'/)
  assert.match(workspaceSrc, /variant:\s*'destructive'/)

  // API invocation with delete_session action
  assert.match(workspaceSrc, /action:\s*'delete_session'/)

  // Delete button in Session Modal footer
  assert.match(
    workspaceSrc,
    /<Button\s+type="button"\s+variant="destructive"\s+onClick=\{\(\)\s*=>\s*handleDeleteSession\(session\.id\)\}>\s*Delete Session\s*<\/Button>/,
  )

  // Delete button in expanded session card header (icon button with Trash2)
  assert.match(workspaceSrc, /<Trash2\s+className="h-3\.5\s+w-3\.5"\s*\/>/)
  assert.match(
    workspaceSrc,
    /<Button[\s\S]*?title="Delete session"[\s\S]*?handleDeleteSession\(s\.id\)[\s\S]*?<Trash2/,
  )

  // Card DOM id and auto-scroll on openId
  assert.match(workspaceSrc, /id=\{`session-card-\$\{s\.id\}`\}/)
  assert.match(workspaceSrc, /scroll-mt-24/)
  assert.match(workspaceSrc, /document\.getElementById\(`session-card-\$\{openId\}`\)/)
  assert.match(workspaceSrc, /\.scrollIntoView\(\{\s*behavior:\s*'smooth',\s*block:\s*'start'\s*\}\)/)
})
