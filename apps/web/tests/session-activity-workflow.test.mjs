import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

const workspaceSrc = readSource('src/components/LearningWorkspace.tsx')

// ── 1. No invasive activities-setup banner on /sessions ─────────────────────

test('sessions mode does NOT render the activities setup helper banner', () => {
  assert.ok(
    !workspaceSrc.includes('aria-label="Activities setup helper"'),
    'The activities setup helper banner must not exist in sessions mode',
  )
  assert.ok(
    !workspaceSrc.includes('Activities define WHAT is taught'),
    'Educational copy from the removed banner must not appear on /sessions',
  )
})

// ── 2. Empty sessions state allows scheduling when classes exist ─────────────

test('empty sessions state does not gate session scheduling behind activity creation', () => {
  assert.ok(
    !workspaceSrc.includes('Create an activity first'),
    '"Create an activity first" CTA must be removed from empty sessions state',
  )
  assert.ok(
    !workspaceSrc.includes("data.activities.length === 0 ? ("),
    'Empty sessions state must not branch on activities.length === 0',
  )
})

test('empty sessions state shows Schedule a session when classes exist', () => {
  // The pattern: classes exist → show Schedule a session button (no activities check)
  const emptyStateSection = workspaceSrc.slice(
    workspaceSrc.indexOf('!listed.length &&'),
    workspaceSrc.indexOf('!listed.length &&') + 2000,
  )
  assert.ok(
    emptyStateSection.includes('Schedule a session'),
    'Schedule a session button must appear in empty sessions state',
  )
  assert.ok(
    !emptyStateSection.includes('data.activities.length === 0'),
    'Empty sessions state must not check activities.length',
  )
})

// ── 3. Session form supports adding activities during scheduling ─────────────

test('session form activity picker shows Add Starter Activity Pack inline when library is empty', () => {
  assert.ok(
    workspaceSrc.includes('Add Starter Activity Pack (4)'),
    'Starter activity pack button must be present in session form picker',
  )
  // Confirm it appears inside the filtered-activities empty state (inside the form, not outside)
  const anchor = 'No curriculum activities in library yet'
  const pickerEmptyState = workspaceSrc.slice(
    workspaceSrc.indexOf(anchor),
    workspaceSrc.indexOf(anchor) + 1500,
  )
  assert.ok(
    pickerEmptyState.includes('handleGenerateStarterActivities'),
    'Starter pack handler must be wired inside the picker empty state',
  )
  assert.ok(
    pickerEmptyState.includes('Create new activity'),
    '"Create new activity" button must appear in picker empty state',
  )
  assert.ok(
    pickerEmptyState.includes('editActivity()'),
    'Create new activity must call editActivity()',
  )
})

// ── 4. Scheduled sessions without activity show Attach Activity CTA ──────────

test('session cards with null activity_id display the Attach Activity button in materials toolbar', () => {
  // The Attach Activity button must be in the Session Materials section, guarded by !s.activity_id
  const materialsAnchor = 'Session Materials & Whiteboard Snapshots'
  const idx = workspaceSrc.indexOf(materialsAnchor)
  assert.ok(idx !== -1, 'Session Materials & Whiteboard Snapshots section must exist')
  const materialsBlock = workspaceSrc.slice(idx, idx + 3000)
  assert.ok(
    materialsBlock.includes('!s.activity_id'),
    'Attach Activity guard (!s.activity_id) must be inside the Session Materials section',
  )
  assert.ok(
    materialsBlock.includes('Attach Activity'),
    'Attach Activity button must be inside the Session Materials section',
  )
})

test('Attach Activity button opens session form with activity picker', () => {
  // The Attach Activity button in the materials toolbar must call editSession with openPicker=true
  const materialsAnchor = 'Session Materials & Whiteboard Snapshots'
  const idx = workspaceSrc.indexOf(materialsAnchor)
  const materialsBlock = workspaceSrc.slice(idx, idx + 3000)
  assert.ok(
    materialsBlock.includes('editSession(s, undefined, true)'),
    'Attach Activity must call editSession with openPicker=true',
  )
})

// ── 5. batch_sessions success notice reminds about activities ────────────────

test('batch_sessions success notice reminds user about attaching activities later', () => {
  assert.ok(
    workspaceSrc.includes('attach or customize activities for individual sessions anytime'),
    'Batch sessions success message must remind user about attaching activities later',
  )
})

// ── 6. Standalone sessions are valid without activity_id ────────────────────

test('sessions do not require activity_id — batch and standalone are valid without one', () => {
  const curriculum = loadTypescript(path.join(root, 'src/lib/curriculum.ts'))
  const workflow = loadTypescript(path.join(root, 'src/lib/learning-workflow.ts'), {
    './curriculum': curriculum,
  })

  const id = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`
  const cls = {
    id: id(100),
    name: 'Morning Cohort',
    student_ids: [id(1)],
    guide_ids: [id(10)],
    custom_subjects: [
      {
        id: 'sub-math',
        name: 'Mathematics',
        session_cadence: 'once_weekly',
        sessions_per_week: 1,
        preferred_days: ['monday'],
        default_time: '09:00',
        duration_minutes: 45,
        guide_id: null,
      },
    ],
  }

  const drafts = workflow.generateClassScheduleDrafts({
    cls,
    schoolId: id(999),
    weekDate: '2026-11-16',
    timeZone: 'America/Toronto',
    existingSessions: [],
  })

  assert.ok(drafts.length > 0, 'Should produce at least one draft session')
  drafts.forEach((d) => {
    assert.equal(d.activity_id, null, `Draft session activity_id must be null — got ${d.activity_id}`)
  })
})

// ── 7. editSession accepts openPicker flag ───────────────────────────────────

test('editSession function signature accepts openPicker parameter', () => {
  assert.ok(
    workspaceSrc.includes('function editSession(s?: LearningSession, prefilledActivityId?: string, openPicker?: boolean)'),
    'editSession must have openPicker as third parameter',
  )
  assert.ok(
    workspaceSrc.includes('setShowSwapActivityPicker(openPicker === true)'),
    'editSession must set showSwapActivityPicker from openPicker flag',
  )
})

// ── 8. Consolidated Attendance Dropdown Popover ─────────────────────────────

test('LearningWorkspace renders consolidated Record Attendance popover dropdown button instead of raw pills', () => {
  assert.ok(
    workspaceSrc.includes('Record Attendance ('),
    'Consolidated Record Attendance button must be present in LearningWorkspace toolbar',
  )
  assert.ok(
    workspaceSrc.includes('recorded)'),
    'Record Attendance button must display recorded/total counts',
  )
  assert.ok(
    workspaceSrc.includes('setAttendancePopoverSessionId'),
    'Popover toggle state handler must be present',
  )
  assert.ok(
    workspaceSrc.includes('blankRecord(s.id, id)'),
    'Student selection in popover must open record modal with blankRecord fallback',
  )
})
