import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

const assignmentsClientSrc = readSource('src/app/(dashboard)/assignments/AssignmentsClient.tsx')
const assignmentRouteSrc = readSource('src/app/api/assignments/[id]/route.ts')

// ─── 1. Static Analysis: AssignmentsClient.tsx ────────────────────────────────

test('AssignmentsClient imports RotateCcw from lucide-react', () => {
  assert.match(assignmentsClientSrc, /RotateCcw/)
})

test('AssignmentsClient defines handleUnarchiveAssignment with confirmation dialog and PATCH request', () => {
  // Confirm function signature
  assert.match(assignmentsClientSrc, /const\s+handleUnarchiveAssignment\s*=\s*async\s*\(\s*id:\s*string\s*\)\s*=>/)

  // Confirm dialog prompt with restored active status description
  assert.match(assignmentsClientSrc, /confirmDialog\(\{\s*title:\s*['"]Un-archive this assignment\?['"]/)
  assert.match(assignmentsClientSrc, /description:\s*['"]This assignment will be restored to active status and visible to students\.['"]/)
  assert.match(assignmentsClientSrc, /variant:\s*['"]info['"]/)
  assert.match(assignmentsClientSrc, /confirmLabel:\s*['"]Un-archive['"]/)

  // Confirm PATCH request to update status to published
  assert.match(assignmentsClientSrc, /fetch\(`\/api\/assignments\/\$\{id\}`,\s*\{\s*method:\s*['"]PATCH['"]/)
  assert.match(assignmentsClientSrc, /status:\s*['"]published['"]/)

  // Confirm optimistic state update
  assert.match(assignmentsClientSrc, /setAssignments\(\s*\(prev\)\s*=>\s*prev\.map\(\s*\(a\)\s*=>\s*\(?a\.id\s*===\s*id\s*\?\s*\{\s*\.\.\.a,\s*status:\s*['"]published['"]\s*\}\s*:\s*a\)?\s*\)\s*\)/)
})

test('AssignmentsClient renders un-archive button with RotateCcw icon when assignment is archived', () => {
  // Checks conditional rendering: non-archived shows archive button, archived shows un-archive button
  assert.match(assignmentsClientSrc, /assignment\.status\s*!==\s*['"]archived['"]\s*\?/)
  assert.match(assignmentsClientSrc, /onClick=\{\(\)\s*=>\s*handleArchiveAssignment\(assignment\.id\)\}/)
  assert.match(assignmentsClientSrc, /onClick=\{\(\)\s*=>\s*handleUnarchiveAssignment\(assignment\.id\)\}/)
  assert.match(assignmentsClientSrc, /title=['"]Un-archive assignment['"]/)
  assert.match(assignmentsClientSrc, /<RotateCcw className=['"]h-3\.5 w-3\.5['"]\s*\/>/)
  assert.match(assignmentsClientSrc, /<span>Un-archive<\/span>/)
})

test('AssignmentsClient builder submit button shows "Un-archive & Save" when editing an archived assignment', () => {
  assert.match(assignmentsClientSrc, /editingAssignment\.status\s*===\s*['"]archived['"]\s*\?\s*['"]Un-archive & Save['"]\s*:\s*['"]Save Changes['"]/)
})

// ─── 2. Route Check: API PATCH Endpoint ───────────────────────────────────────

test('API route PATCH /api/assignments/[id] supports status: published and status: archived', () => {
  assert.match(assignmentRouteSrc, /export\s+async\s+function\s+PATCH/)
  assert.match(assignmentRouteSrc, /if\s*\(status\s*===\s*['"]draft['"]\s*\|\|\s*status\s*===\s*['"]published['"]\s*\|\|\s*status\s*===\s*['"]archived['"]\)\s*patch\.status\s*=\s*status/)
})

// ─── 3. State Transition and Filter Logic Simulations ─────────────────────────

test('Tab counts simulation: moving assignment from archived to published updates active, archived, and all counts', () => {
  const initialAssignments = [
    { id: '1', title: 'Math 101', status: 'published' },
    { id: '2', title: 'History Essay', status: 'archived' },
    { id: '3', title: 'Science Lab', status: 'draft' },
  ]
  const submissions = [
    { id: 's1', assignment_id: '1', status: 'submitted' },
    { id: 's2', assignment_id: '2', status: 'reviewed' },
  ]

  const computeTabCounts = (assignmentList, submissionList) => {
    const active = assignmentList.filter((a) => a.status === 'published').length
    const archived = assignmentList.filter((a) => a.status === 'archived').length
    const needsReview = assignmentList.filter((a) => {
      const subs = submissionList.filter((s) => s.assignment_id === a.id)
      return subs.some((s) => s.status === 'submitted')
    }).length
    const all = assignmentList.filter((a) => a.status !== 'archived').length
    return { all, needsReview, active, archived }
  }

  // Pre-unarchive counts
  const beforeCounts = computeTabCounts(initialAssignments, submissions)
  assert.deepEqual(beforeCounts, {
    all: 2,
    needsReview: 1,
    active: 1,
    archived: 1,
  })

  // Simulate unarchiving assignment 2
  const updatedAssignments = initialAssignments.map((a) =>
    a.id === '2' ? { ...a, status: 'published' } : a
  )

  // Post-unarchive counts
  const afterCounts = computeTabCounts(updatedAssignments, submissions)
  assert.deepEqual(afterCounts, {
    all: 3,
    needsReview: 1,
    active: 2,
    archived: 0,
  })
})

test('Tab filter simulation: filters correctly for all, active, archived, and needs_review tabs', () => {
  const assignments = [
    { id: '1', title: 'Active 1', status: 'published', class_id: 'c1', subject: 'Math', objectives: [] },
    { id: '2', title: 'Archived 1', status: 'archived', class_id: 'c1', subject: 'Science', objectives: [] },
    { id: '3', title: 'Active with Review', status: 'published', class_id: 'c1', subject: 'History', objectives: [] },
    { id: '4', title: 'Draft 1', status: 'draft', class_id: 'c1', subject: 'Art', objectives: [] },
  ]
  const submissions = [
    { id: 's1', assignment_id: '3', status: 'submitted' },
    { id: 's2', assignment_id: '1', status: 'reviewed' },
  ]

  const filterByTab = (tab, list, subs) => {
    return list.filter((a) => {
      if (tab === 'needs_review') {
        const itemSubs = subs.filter((s) => s.assignment_id === a.id)
        return itemSubs.some((s) => s.status === 'submitted')
      } else if (tab === 'active') {
        return a.status === 'published'
      } else if (tab === 'archived') {
        return a.status === 'archived'
      } else {
        // 'all' tab hides archived items
        return a.status !== 'archived'
      }
    })
  }

  // Active tab returns only published items
  const activeItems = filterByTab('active', assignments, submissions)
  assert.equal(activeItems.length, 2)
  assert.deepEqual(activeItems.map((a) => a.id), ['1', '3'])

  // Archived tab returns only archived items
  const archivedItems = filterByTab('archived', assignments, submissions)
  assert.equal(archivedItems.length, 1)
  assert.deepEqual(archivedItems.map((a) => a.id), ['2'])

  // All tab returns non-archived items (active + draft)
  const allItems = filterByTab('all', assignments, submissions)
  assert.equal(allItems.length, 3)
  assert.deepEqual(allItems.map((a) => a.id), ['1', '3', '4'])

  // Needs review tab returns assignments with unreviewed submissions
  const reviewItems = filterByTab('needs_review', assignments, submissions)
  assert.equal(reviewItems.length, 1)
  assert.deepEqual(reviewItems.map((a) => a.id), ['3'])

  // When an archived assignment is unarchived, it disappears from archived tab and appears in active and all
  const unarchivedList = assignments.map((a) =>
    a.id === '2' ? { ...a, status: 'published' } : a
  )
  assert.equal(filterByTab('archived', unarchivedList, submissions).length, 0)
  assert.equal(filterByTab('active', unarchivedList, submissions).length, 3)
  assert.equal(filterByTab('all', unarchivedList, submissions).length, 4)
})
