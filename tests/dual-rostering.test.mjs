import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const dr = loadTypescript(file('src/lib/dual-rostering.ts'))

test('classifyCohortType distinguishes homeroom, skill tutoring, and enrichment', () => {
  // Explicit property
  assert.equal(dr.classifyCohortType({ cohort_type: 'skill_tutoring' }), 'skill_tutoring')
  assert.equal(dr.classifyCohortType({ cohortType: 'enrichment' }), 'enrichment')
  assert.equal(dr.classifyCohortType({ cohort_type: 'homeroom' }), 'homeroom')

  // Metadata tags in grade_notes
  assert.equal(dr.classifyCohortType({ name: 'Alpha', grade_notes: 'Grades 1-2 [skill_tutoring]' }), 'skill_tutoring')
  assert.equal(dr.classifyCohortType({ name: 'Beta', grade_notes: 'Afternoon [enrichment]' }), 'enrichment')
  assert.equal(dr.classifyCohortType({ name: 'Gamma', grade_notes: 'Primary [cohort:homeroom]' }), 'homeroom')

  // Keywords in name
  assert.equal(dr.classifyCohortType({ name: 'Grades 1-2 Literacy Tutoring' }), 'skill_tutoring')
  assert.equal(dr.classifyCohortType({ name: 'Math Intervention Clinic' }), 'skill_tutoring')
  assert.equal(dr.classifyCohortType({ name: 'Foundations of Phonics Skill Group' }), 'skill_tutoring')
  assert.equal(dr.classifyCohortType({ name: 'Maker Lab & Robotics' }), 'enrichment')
  assert.equal(dr.classifyCohortType({ name: 'Studio Art & Painting' }), 'enrichment')

  // Default to homeroom
  assert.equal(dr.classifyCohortType({ name: 'Grades 3-5 Upper Elementary' }), 'homeroom')
  assert.equal(dr.classifyCohortType({ name: 'Casa dei Bambini' }), 'homeroom')
  assert.equal(dr.classifyCohortType({ name: 'General Classroom' }), 'homeroom')
})

test('formatCohortBadge returns correct visual metadata and styling', () => {
  const hr = dr.formatCohortBadge('homeroom')
  assert.equal(hr.label, 'Homeroom')
  assert.match(hr.colorClass, /blue/)

  const st = dr.formatCohortBadge('skill_tutoring')
  assert.equal(st.label, 'Skill Tutoring')
  assert.match(st.colorClass, /amber/)

  const en = dr.formatCohortBadge('enrichment')
  assert.equal(en.label, 'Enrichment')
  assert.match(en.colorClass, /purple/)
})

test('getStudentCohorts aggregates multi-age homeroom and cross-grade skill tutoring without removing peer homeroom', () => {
  const classes = [
    {
      id: 'c-hr-1',
      name: 'Grades 3-5 Multi-Age Homeroom',
      student_ids: ['student-maya', 'student-leo', 'student-sam'],
      cohort_type: 'homeroom',
      archived: false,
    },
    {
      id: 'c-skill-1',
      name: 'Grades 1-2 Literacy Clinic',
      student_ids: ['student-maya'],
      cohort_type: 'skill_tutoring',
      archived: false,
    },
    {
      id: 'c-skill-2',
      name: 'Grades 3-5 Math Support',
      student_ids: ['student-leo'],
      cohort_type: 'skill_tutoring',
      archived: false,
    },
    {
      id: 'c-enrich-1',
      name: 'Friday Nature Study & STEM Lab',
      student_ids: ['student-maya', 'student-leo'],
      cohort_type: 'enrichment',
      archived: false,
    },
    {
      id: 'c-archived',
      name: 'Past Summer Camp',
      student_ids: ['student-maya'],
      cohort_type: 'enrichment',
      archived: true,
    },
  ]

  // Maya is in Homeroom + Literacy Tutoring + Nature Study (Dual-Rostered)
  const mayaCohorts = dr.getStudentCohorts('student-maya', classes)
  assert.equal(mayaCohorts.isDualRostered, true)
  assert.equal(mayaCohorts.homeroom?.id, 'c-hr-1')
  assert.equal(mayaCohorts.skillGroups.length, 1)
  assert.equal(mayaCohorts.skillGroups[0].name, 'Grades 1-2 Literacy Clinic')
  assert.equal(mayaCohorts.enrichmentGroups.length, 1)
  assert.equal(mayaCohorts.enrichmentGroups[0].name, 'Friday Nature Study & STEM Lab')
  assert.equal(mayaCohorts.allCohorts.length, 3) // archived is excluded
  assert.match(mayaCohorts.summaryText, /Grades 3-5 Multi-Age Homeroom/)
  assert.match(mayaCohorts.summaryText, /Grades 1-2 Literacy Clinic/)

  // Sam is only in homeroom (not dual-rostered)
  const samCohorts = dr.getStudentCohorts('student-sam', classes)
  assert.equal(samCohorts.isDualRostered, false)
  assert.equal(samCohorts.homeroom?.id, 'c-hr-1')
  assert.equal(samCohorts.skillGroups.length, 0)
  assert.equal(samCohorts.enrichmentGroups.length, 0)

  // Unenrolled student
  const unknownCohorts = dr.getStudentCohorts('student-none', classes)
  assert.equal(unknownCohorts.isDualRostered, false)
  assert.equal(unknownCohorts.homeroom, null)
  assert.equal(unknownCohorts.allCohorts.length, 0)
})

test('detectScheduleConflicts identifies overlapping sessions between homeroom and skill tutoring', () => {
  const classes = [
    { id: 'cls-hr', name: 'Upper Elementary Homeroom', student_ids: ['st-1', 'st-2'], cohort_type: 'homeroom' },
    { id: 'cls-tutoring', name: 'Intensive Reading Tutoring', student_ids: ['st-1'], cohort_type: 'skill_tutoring' },
  ]

  const sessions = [
    {
      id: 'sess-1',
      title: 'Morning Homeroom Work Cycle',
      class_id: 'cls-hr',
      starts_at: '2026-06-15T09:00:00Z',
      ends_at: '2026-06-15T10:30:00Z',
    },
    {
      id: 'sess-2',
      title: '1-on-1 Reading Intervention',
      class_id: 'cls-tutoring',
      starts_at: '2026-06-15T10:00:00Z',
      ends_at: '2026-06-15T11:00:00Z',
    },
  ]

  const conflicts = dr.detectScheduleConflicts(sessions, { classes })
  assert.equal(conflicts.length, 1)
  assert.equal(conflicts[0].studentId, 'st-1')
  assert.equal(conflicts[0].conflictType, 'homeroom_vs_skill')
  assert.equal(conflicts[0].overlapStart, '2026-06-15T10:00:00.000Z')
  assert.match(conflicts[0].overlapStart, /2026-06-15T10:00:00/)
  assert.match(conflicts[0].overlapEnd, /2026-06-15T10:30:00/)
  assert.match(conflicts[0].message, /skill tutoring/i)
})

test('detectScheduleConflicts ignores adjacent sessions with no overlap', () => {
  const sessions = [
    {
      id: 'sess-1',
      title: 'Math Cycle',
      student_ids: ['st-1'],
      starts_at: '2026-06-15T09:00:00Z',
      ends_at: '2026-06-15T10:00:00Z',
    },
    {
      id: 'sess-2',
      title: 'Tutoring',
      student_ids: ['st-1'],
      starts_at: '2026-06-15T10:00:00Z',
      ends_at: '2026-06-15T11:00:00Z',
    },
  ]

  const conflicts = dr.detectScheduleConflicts(sessions)
  assert.equal(conflicts.length, 0)
})

test('stripCohortTag and injectCohortTag format grade_notes correctly', () => {
  assert.equal(dr.stripCohortTag('Grade 3 [cohort:skill_tutoring]'), 'Grade 3')
  assert.equal(dr.stripCohortTag('Grades 1-2 [skill_group]'), 'Grades 1-2')
  assert.equal(dr.stripCohortTag('Kindergarten'), 'Kindergarten')
  assert.equal(dr.stripCohortTag(''), '')
  assert.equal(dr.stripCohortTag(null), '')

  assert.equal(dr.injectCohortTag('Grade 3', 'skill_tutoring'), 'Grade 3 [cohort:skill_tutoring]')
  assert.equal(dr.injectCohortTag('Primary', 'enrichment'), 'Primary [cohort:enrichment]')
  assert.equal(dr.injectCohortTag('Grade 3 [cohort:skill_tutoring]', 'homeroom'), 'Grade 3')
  assert.equal(dr.injectCohortTag('', 'skill_tutoring'), '[cohort:skill_tutoring]')
})


test('detectScheduleConflicts ignores cancelled sessions', () => {
  const sessions = [
    {
      id: 'sess-1',
      title: 'Math Cycle',
      student_ids: ['st-1'],
      starts_at: '2026-06-15T09:00:00Z',
      ends_at: '2026-06-15T10:30:00Z',
    },
    {
      id: 'sess-2',
      title: 'Tutoring (Cancelled)',
      student_ids: ['st-1'],
      status: 'cancelled',
      starts_at: '2026-06-15T10:00:00Z',
      ends_at: '2026-06-15T11:00:00Z',
    },
  ]

  const conflicts = dr.detectScheduleConflicts(sessions)
  assert.equal(conflicts.length, 0)
})

