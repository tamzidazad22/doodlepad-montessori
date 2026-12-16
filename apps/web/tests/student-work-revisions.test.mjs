import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const file = (p) => path.join(root, p)

const swr = loadTypescript(file('src/lib/student-work-revisions.ts'))

test('age-based mode inference correctly infers young_learner vs standard', () => {
  const now = new Date('2026-11-26T12:00:00Z')

  // 5-year-old child (born 2021-05-10) -> young_learner (< 7)
  const fiveYearOld = swr.determineInterfaceMode(
    { date_of_birth: '2021-05-10' },
    now,
  )
  assert.equal(fiveYearOld, 'young_learner')

  // 6-year-old child (born 2020-08-15) -> young_learner (< 7)
  const sixYearOld = swr.determineInterfaceMode(
    { date_of_birth: '2020-08-15' },
    now,
  )
  assert.equal(sixYearOld, 'young_learner')

  // Exactly 7-year-old child (born 2019-11-20) -> standard (>= 7)
  const sevenYearOld = swr.determineInterfaceMode(
    { date_of_birth: '2019-11-20' },
    now,
  )
  assert.equal(sevenYearOld, 'standard')

  // 10-year-old child (born 2016-04-01) -> standard (>= 7)
  const tenYearOld = swr.determineInterfaceMode(
    { date_of_birth: '2016-04-01' },
    now,
  )
  assert.equal(tenYearOld, 'standard')

  // No DOB provided -> defaults to standard
  assert.equal(swr.determineInterfaceMode({}), 'standard')
  assert.equal(swr.determineInterfaceMode(null), 'standard')
})

test('explicit interface_mode override is respected over birth date', () => {
  const now = new Date('2026-11-26T12:00:00Z')

  // 5-year-old child explicitly configured for standard
  const overrideStandard = swr.determineInterfaceMode(
    { date_of_birth: '2021-05-10', interface_mode: 'standard' },
    now,
  )
  assert.equal(overrideStandard, 'standard')

  // 11-year-old child explicitly configured for young_learner
  const overrideYoung = swr.determineInterfaceMode(
    { date_of_birth: '2015-01-01', interface_mode: 'young_learner' },
    now,
  )
  assert.equal(overrideYoung, 'young_learner')
})

test('groupStudentWorkWithRevisions isolates revision_requested items into needs_revision', () => {
  const sessions = [
    { id: 's1', status: 'planned', starts_at: '2026-11-26T09:00:00Z', ends_at: '2026-11-26T10:00:00Z' },
    { id: 's2', status: 'planned', starts_at: '2026-11-26T10:00:00Z', ends_at: '2026-11-26T11:00:00Z' },
    { id: 's3', status: 'planned', starts_at: '2026-11-26T11:00:00Z', ends_at: '2026-11-26T12:00:00Z' },
    { id: 's4', status: 'planned', starts_at: '2026-11-26T13:00:00Z', ends_at: '2026-11-26T14:00:00Z' },
    { id: 's5', status: 'cancelled', starts_at: '2026-11-26T14:00:00Z', ends_at: '2026-11-26T15:00:00Z' },
  ]

  const records = [
    { session_id: 's3' }, // s3 is reviewed with teacher record
  ]

  const work = [
    {
      session_id: 's1',
      status: 'revision_requested',
      revision_note: 'Please recheck step 3 and include your drawing.',
    },
    {
      session_id: 's2',
      status: 'submitted',
    },
    // s4 has no work -> todo
  ]

  const groups = swr.groupStudentWorkWithRevisions(sessions, records, work)

  // s1 has revision_requested status -> needs_revision
  assert.equal(groups.needs_revision.length, 1)
  assert.equal(groups.needs_revision[0].id, 's1')

  // s2 is submitted and waiting for teacher
  assert.equal(groups.submitted.length, 1)
  assert.equal(groups.submitted[0].id, 's2')

  // s3 has teacher record -> reviewed
  assert.equal(groups.reviewed.length, 1)
  assert.equal(groups.reviewed[0].id, 's3')

  // s4 has neither work nor record -> todo
  assert.equal(groups.todo.length, 1)
  assert.equal(groups.todo[0].id, 's4')

  // Cancelled session s5 is excluded from all groups
  const allIds = [
    ...groups.todo,
    ...groups.needs_revision,
    ...groups.submitted,
    ...groups.reviewed,
  ].map((s) => s.id)
  assert.equal(allIds.includes('s5'), false)
})

test('archiveRevisionEntry archives current work and teacher note to history array', () => {
  const currentWork = {
    version: 1,
    response: 'My initial attempt at identifying seed parts.',
    resources: [{ title: 'Seed photo', file_id: 'f1' }],
    submitted_at: '2026-11-25T14:00:00Z',
    revision_note: 'Please label the seed coat and embryo.',
  }

  const existingHistory = []
  const updatedHistory = swr.archiveRevisionEntry(currentWork, existingHistory)

  assert.equal(updatedHistory.length, 1)
  assert.equal(updatedHistory[0].version, 1)
  assert.equal(updatedHistory[0].response, 'My initial attempt at identifying seed parts.')
  assert.equal(updatedHistory[0].teacher_note, 'Please label the seed coat and embryo.')
  assert.equal(updatedHistory[0].submitted_at, '2026-11-25T14:00:00Z')

  // Archiving second attempt
  const secondAttempt = {
    version: 2,
    response: 'Second attempt with seed coat labeled.',
    resources: [{ title: 'Diagram v2', file_id: 'f2' }],
    submitted_at: '2026-11-26T10:00:00Z',
    revision_note: 'Almost there, what about the cotyledon?',
  }

  const historyV2 = swr.archiveRevisionEntry(secondAttempt, updatedHistory)
  assert.equal(historyV2.length, 2)
  assert.equal(historyV2[1].version, 2)
  assert.equal(historyV2[1].response, 'Second attempt with seed coat labeled.')
  assert.equal(historyV2[1].teacher_note, 'Almost there, what about the cotyledon?')
})

test('formatSelfReflection parses and summarizes Montessori reflection questions', () => {
  const reflection = {
    challenged_by: 'Working with fractions in the botanical recipe',
    proud_of: 'Measuring accurately without spilling',
    next_goal: 'Complete the leaf rubbings chart',
  }

  const formatted = swr.formatSelfReflection(reflection)
  assert.equal(formatted.isEmpty, false)
  assert.equal(formatted.challenged_by, 'Working with fractions in the botanical recipe')
  assert.equal(formatted.proud_of, 'Measuring accurately without spilling')
  assert.equal(formatted.next_goal, 'Complete the leaf rubbings chart')
  assert.match(formatted.summary, /What challenged you: Working with fractions/)
  assert.match(formatted.summary, /What you are proud of: Measuring accurately/)
  assert.match(formatted.summary, /Next goal: Complete the leaf rubbings chart/)

  // Empty reflection
  const empty = swr.formatSelfReflection({})
  assert.equal(empty.isEmpty, true)
  assert.equal(empty.summary, '')

  // Null reflection
  const nullRef = swr.formatSelfReflection(null)
  assert.equal(nullRef.isEmpty, true)
})

test('getSectionLabels provides Children House labels for young learners and standard studio labels', () => {
  const youngLabels = swr.getSectionLabels('young_learner')
  assert.equal(youngLabels.todo, "Today's Explorations")
  assert.equal(youngLabels.needs_revision, "Let's Try Again")
  assert.equal(youngLabels.submitted, 'Show My Guide')
  assert.equal(youngLabels.reviewed, 'Celebrations')

  const standardLabels = swr.getSectionLabels('standard')
  assert.equal(standardLabels.todo, 'To do')
  assert.equal(standardLabels.needs_revision, 'Revision requested')
  assert.equal(standardLabels.submitted, 'Submitted, waiting for your teacher')
  assert.equal(standardLabels.reviewed, 'Reviewed')
})

test('in-memory fallback stores persist revision metadata and student settings', () => {
  swr.clearInMemoryStores()

  // Test revision store
  swr.saveInMemoryRevision({
    session_id: 'session-100',
    student_id: 'student-200',
    status: 'revision_requested',
    revision_note: 'Redo botanical sketch with colored pencils.',
    self_reflection: { challenged_by: 'Color blending' },
  })

  const storedRev = swr.getInMemoryRevision('session-100', 'student-200')
  assert.ok(storedRev)
  assert.equal(storedRev.status, 'revision_requested')
  assert.equal(storedRev.revision_note, 'Redo botanical sketch with colored pencils.')
  assert.equal(storedRev.self_reflection.challenged_by, 'Color blending')

  // Test student settings store
  swr.saveInMemoryStudentMode('student-200', 'young_learner')
  assert.equal(swr.getInMemoryStudentMode('student-200'), 'young_learner')

  swr.saveInMemoryStudentMode('student-200', 'standard')
  assert.equal(swr.getInMemoryStudentMode('student-200'), 'standard')

  swr.clearInMemoryStores()
  assert.equal(swr.getInMemoryRevision('session-100', 'student-200'), null)
  assert.equal(swr.getInMemoryStudentMode('student-200'), null)
})

test('migration 20261126_student_age_mode_and_revisions.sql exists with required columns', () => {
  const migrationPath = file('../../supabase/migrations/20261126_student_age_mode_and_revisions.sql')
  assert.ok(fs.existsSync(migrationPath), 'Migration file must exist')

  const content = fs.readFileSync(migrationPath, 'utf8')
  assert.ok(content.includes('interface_mode'), 'Must add interface_mode to students')
  assert.ok(content.includes('young_learner'), 'Must allow young_learner mode')
  assert.ok(content.includes('status'), 'Must add status to learning_work')
  assert.ok(content.includes('revision_note'), 'Must add revision_note')
  assert.ok(content.includes('revision_requested_at'), 'Must add revision_requested_at')
  assert.ok(content.includes('revision_history'), 'Must add revision_history')
  assert.ok(content.includes('self_reflection'), 'Must add self_reflection')
})

test('StudentSessions UI implements native HTML select for view mode and no pill tabs', () => {
  const content = fs.readFileSync(file('src/components/StudentSessions.tsx'), 'utf8')

  // Must use standard HTML select dropdown for mode
  assert.ok(content.includes('<select'), 'StudentSessions must use HTML select for mode switching')
  assert.ok(content.includes('value={interfaceMode}'), 'Select must be bound to interfaceMode')
  assert.ok(content.includes('onChange={(e) => handleModeChange(e.target.value as StudentInterfaceMode)}'))

  // Must support amber Revision Requested banner and Revise & Resubmit
  assert.ok(content.includes('revision_requested'), 'Must handle revision_requested status')
  assert.ok(content.includes('Revise & Resubmit'), 'Must provide Revise & Resubmit action')
  assert.ok(content.includes('Previous Submissions'), 'Must provide Previous Submissions accordion')

  // Must support Montessori self-reflection prompt
  assert.ok(content.includes('Montessori Reflection'), 'Must contain Montessori reflection prompt')
  assert.ok(content.includes('challenged_by'), 'Must capture challenged_by')
  assert.ok(content.includes('proud_of'), 'Must capture proud_of')
  assert.ok(content.includes('next_goal'), 'Must capture next_goal')
})

test('sortTodoSessionsWithTodayPriority partitions today sessions first, future next, and past overdue last', () => {
  const mockNow = new Date('2026-12-16T12:00:00Z')
  const sessions = [
    { id: 'past_yesterday', status: 'planned', starts_at: '2026-12-15T09:00:00Z', ends_at: '2026-12-15T10:00:00Z' },
    { id: 'future_tomorrow', status: 'planned', starts_at: '2026-12-17T09:00:00Z', ends_at: '2026-12-17T10:00:00Z' },
    { id: 'today_afternoon', status: 'planned', starts_at: '2026-12-16T14:00:00Z', ends_at: '2026-12-16T15:00:00Z' },
    { id: 'today_morning', status: 'planned', starts_at: '2026-12-16T09:00:00Z', ends_at: '2026-12-16T10:00:00Z' },
  ]

  const sorted = swr.sortTodoSessionsWithTodayPriority(sessions, mockNow)
  assert.deepEqual(sorted.map(s => s.id), [
    'today_morning',
    'today_afternoon',
    'future_tomorrow',
    'past_yesterday',
  ])

  const grouped = swr.groupStudentWorkWithRevisions(sessions, [], [], { now: mockNow })
  assert.deepEqual(grouped.todo.map(s => s.id), [
    'today_morning',
    'today_afternoon',
    'future_tomorrow',
    'past_yesterday',
  ])
})

test('zero sparkles, wands, or magic emojis across new files', () => {
  const checkFiles = [
    'src/lib/student-work-revisions.ts',
    'src/components/StudentSessions.tsx',
    'src/app/api/student/work/route.ts',
    'src/app/api/teacher/work/revision/route.ts',
    'src/app/api/student/settings/route.ts',
  ]

  const forbidden = new RegExp(['Sp', 'ark', 'les|Sp', 'ark', 'le|Wa', 'nd2|Wa', 'nd|\\u2728'].join(''))
  for (const rel of checkFiles) {
    const content = fs.readFileSync(file(rel), 'utf8')
    assert.equal(
      forbidden.test(content),
      false,
      `File ${rel} must contain zero sparkles or wands`,
    )
  }
})
