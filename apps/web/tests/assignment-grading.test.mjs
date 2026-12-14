import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const grading = loadTypescript(file('src/lib/assignment-grading.ts'))
const version = loadTypescript(file('src/lib/version.ts'))

test('MASTERY_LEVELS contains 0-4 scoring levels with cues', () => {
  assert.equal(grading.MASTERY_LEVELS.length, 5)
  assert.equal(grading.MASTERY_LEVELS[0].score, 0)
  assert.equal(grading.MASTERY_LEVELS[4].score, 4)
  assert.equal(grading.MASTERY_LEVELS[3].label, 'Meets')
})

test('assignmentWorkStatus properly identifies submitted, reviewed, revision_requested, and drafts', () => {
  assert.equal(grading.assignmentWorkStatus(null), 'not_submitted')
  assert.equal(grading.assignmentWorkStatus({ status: 'draft', submission_type: 'text_journal' }), 'not_submitted')
  assert.equal(grading.assignmentWorkStatus({ status: 'submitted', submission_type: 'draft' }), 'not_submitted')
  assert.equal(grading.assignmentWorkStatus({ status: 'submitted', submission_type: 'text_journal' }), 'submitted')
  assert.equal(grading.assignmentWorkStatus({ status: 'reviewed', submission_type: 'whiteboard_drawing' }), 'reviewed')
  assert.equal(grading.assignmentWorkStatus({ status: 'revision_requested', submission_type: 'voice_memo' }), 'revision_requested')
})

test('countAssignmentWork correctly computes approvedCount, needsReviewCount, and submittedCount', () => {
  const submissions = [
    { status: 'reviewed', submission_type: 'text_journal' },
    { status: 'reviewed', submission_type: 'whiteboard_drawing' },
    { status: 'submitted', submission_type: 'voice_memo' },
    { status: 'revision_requested', submission_type: 'text_journal' },
    { status: 'draft', submission_type: 'text_journal' },
    { status: 'submitted', submission_type: 'draft' },
  ]
  const counts = grading.countAssignmentWork(submissions)
  assert.equal(counts.submittedCount, 4)
  assert.equal(counts.needsReviewCount, 1)
  assert.equal(counts.approvedCount, 2)
  assert.equal(counts.revisionCount, 1)
})

test('getGradeLabel returns formatted Level or pts string', () => {
  assert.equal(grading.getGradeLabel({ mastery_rating: 3 }), 'Level 3')
  assert.equal(grading.getGradeLabel({ score: 95 }), '95 pts')
  assert.equal(grading.getGradeLabel({ mastery_rating: 4, score: 100 }), 'Level 4')
  assert.equal(grading.getGradeLabel({ mastery_rating: null, score: null }), null)
  assert.equal(grading.getGradeLabel(null), null)
})

test('getAssignmentFeedback extracts feedback, notes, or empty string', () => {
  assert.equal(grading.getAssignmentFeedback({ feedback: 'Great job!' }), 'Great job!')
  assert.equal(grading.getAssignmentFeedback({ notes: 'Needs improvement.' }), 'Needs improvement.')
  assert.equal(grading.getAssignmentFeedback({ feedback: ' ', notes: 'Fallback note' }), 'Fallback note')
  assert.equal(grading.getAssignmentFeedback({}), '')
})

test('APP_VERSION is updated to 1.9.1', () => {
  assert.equal(version.APP_VERSION, '1.9.1')
})
