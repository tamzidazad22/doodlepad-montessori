import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const file = (p) => path.join(root, p)

const sp = loadTypescript(file('src/lib/student-portfolio.ts'))

test('inferSubject accurately classifies subjects based on title and metadata', () => {
  assert.equal(
    sp.inferSubject('Fractions on a Number Line', { goals: ['Understand equivalent fractions'] }),
    'Math',
  )
  assert.equal(
    sp.inferSubject('Creative Story Writing Workshop', { instructions: 'Draft a short narrative poem.' }),
    'Literacy',
  )
  assert.equal(
    sp.inferSubject('Plant Cell Microscopy & Botany Study'),
    'Science',
  )
  assert.equal(
    sp.inferSubject('Watercolor Landscape Painting and Color Theory'),
    'Creative/Art',
  )
  assert.equal(
    sp.inferSubject('Robotics & Arduino Sensor Challenge', { goals: ['Build a light sensor'] }),
    'Project',
  )
  assert.equal(
    sp.inferSubject('Morning Circle Sharing'),
    'General',
  )

  // Explicit subject takes precedence
  assert.equal(
    sp.inferSubject('Morning Circle Sharing', { explicitSubject: 'Literacy' }),
    'Literacy',
  )
  assert.equal(
    sp.inferSubject('Robotics', { explicitSubject: 'Science' }),
    'Science',
  )
})

test('toMasteryRating maps understanding and completion to 0-4 rubric scale', () => {
  // Secure + completed -> 4
  assert.equal(sp.toMasteryRating('secure', 'completed'), 4)
  // Secure + in_progress -> 3
  assert.equal(sp.toMasteryRating('secure', 'in_progress'), 3)
  // Developing -> 2
  assert.equal(sp.toMasteryRating('developing', 'completed'), 2)
  // Emerging -> 1
  assert.equal(sp.toMasteryRating('emerging', 'completed'), 1)
  // Completed without understanding specified -> 3
  assert.equal(sp.toMasteryRating(null, 'completed'), 3)
  // In progress without understanding -> 2
  assert.equal(sp.toMasteryRating(null, 'in_progress'), 2)
  // Not observed / null -> 0
  assert.equal(sp.toMasteryRating(null, null), 0)
  assert.equal(sp.toMasteryRating('not_observed', 'not_started'), 0)
})

test('getTermFromDate determines academic term name from dates', () => {
  assert.equal(sp.getTermFromDate('2026-10-15T10:00:00Z'), 'Fall')
  assert.equal(sp.getTermFromDate('2026-09-01T10:00:00Z'), 'Fall')
  assert.equal(sp.getTermFromDate('2026-11-20T10:00:00Z'), 'Fall')
  assert.equal(sp.getTermFromDate('2026-12-10T10:00:00Z'), 'Winter')
  assert.equal(sp.getTermFromDate('2027-01-15T10:00:00Z'), 'Winter')
  assert.equal(sp.getTermFromDate('2027-02-28T10:00:00Z'), 'Winter')
  assert.equal(sp.getTermFromDate('2027-03-20T10:00:00Z'), 'Spring')
  assert.equal(sp.getTermFromDate('2027-05-15T10:00:00Z'), 'Spring')
  assert.equal(sp.getTermFromDate('2027-07-04T10:00:00Z'), 'Summer')
  assert.equal(sp.getTermFromDate('invalid-date'), 'General')
})

test('buildPortfolioItems aggregates sessions, records, work and reflections into showcase items', () => {
  const sessions = [
    {
      id: 'sess-1',
      starts_at: '2026-10-10T09:00:00Z',
      ends_at: '2026-10-10T10:00:00Z',
      status: 'completed',
      activity_snapshot: {
        title: 'Geometric Tessellations',
        instructions: 'Design a repeating geometric pattern with equilateral triangles.',
        goals: ['Apply geometric angles', 'Precision drawing'],
        resources: [{ title: 'Grid paper template.pdf', url: 'https://example.com/grid.pdf' }],
      },
    },
    {
      id: 'sess-2',
      starts_at: '2026-11-05T13:00:00Z',
      ends_at: '2026-11-05T14:30:00Z',
      status: 'completed',
      activity_snapshot: {
        title: 'Microscopic Pond Life Lab',
        instructions: 'Observe amoeba and paramecium samples under the lens.',
        goals: ['Identify microorganisms'],
      },
    },
    {
      id: 'sess-cancelled',
      starts_at: '2026-11-01T09:00:00Z',
      status: 'cancelled',
      activity_snapshot: { title: 'Cancelled session' },
    },
  ]

  const records = [
    {
      session_id: 'sess-1',
      completion: 'completed',
      understanding: 'secure',
      student_feedback: 'Demonstrated outstanding grasp of tessellation symmetry and neatness.',
    },
    {
      session_id: 'sess-2',
      completion: 'completed',
      understanding: 'developing',
      student_feedback: 'Carefully adjusted focus knobs and sketched three distinct ciliates.',
    },
  ]

  const work = [
    {
      id: 'work-1',
      session_id: 'sess-1',
      submitted_at: '2026-10-10T10:15:00Z',
      response: 'I created a hexagram symmetry using interlocking blue and gold tiles.',
      resources: [
        { title: 'my_tessellation_drawing.png', media_type: 'image/png', file_id: 'file-123' },
      ],
      self_reflection: {
        challenged_by: 'Keeping all the lines parallel with the triangle ruler',
        proud_of: 'The final interlocking pattern looks seamless',
        next_goal: 'Try 3D isometric cubes next',
      },
      is_showcase_highlight: true,
    },
    {
      id: 'work-2',
      session_id: 'sess-2',
      submitted_at: '2026-11-05T14:45:00Z',
      response: 'Found a paramecium moving quickly near a strand of algae.',
      resources: [
        { title: 'lab_notes.pdf', media_type: 'application/pdf' },
      ],
      self_reflection: {
        challenged_by: 'Tracking the specimen when it moved out of frame',
        proud_of: 'Drawing the cilia in accurate detail',
      },
    },
  ]

  const items = sp.buildPortfolioItems({ sessions, records, work })

  assert.equal(items.length, 2, 'Cancelled sessions are excluded')
  // Newest first (sess-2 from Nov 5 is before sess-1 from Oct 10)
  assert.equal(items[0].session_id, 'sess-2')
  assert.equal(items[0].subject, 'Science')
  assert.equal(items[0].mastery_rating, 2)
  assert.equal(items[0].self_reflection.proud_of, 'Drawing the cilia in accurate detail')

  assert.equal(items[1].session_id, 'sess-1')
  assert.equal(items[1].subject, 'Math')
  assert.equal(items[1].mastery_rating, 4)
  assert.equal(items[1].is_showcase_highlight, true)
  assert.equal(items[1].attachments.length, 2, 'Combines work attachment and session template')
  assert.equal(items[1].attachments[0].is_image, true)
  assert.equal(items[1].teacher_feedback, 'Demonstrated outstanding grasp of tessellation symmetry and neatness.')
})

test('calculatePortfolioSummary produces accurate aggregate metrics', () => {
  const items = [
    {
      id: '1',
      session_id: 's1',
      subject: 'Math',
      title: 'Math Project',
      completed_at: '2026-10-01',
      student_response: '',
      attachments: [],
      teacher_feedback: '',
      mastery_rating: 4,
      self_reflection: { proud_of: 'Solved all problems independently' },
      is_showcase_highlight: true,
    },
    {
      id: '2',
      session_id: 's2',
      subject: 'Science',
      title: 'Solar System Model',
      completed_at: '2026-10-10',
      student_response: '',
      attachments: [],
      teacher_feedback: '',
      mastery_rating: 3,
      self_reflection: { proud_of: 'Accurate scale models' },
      is_showcase_highlight: false,
    },
    {
      id: '3',
      session_id: 's3',
      subject: 'Literacy',
      title: 'Essay Draft',
      completed_at: '2026-10-15',
      student_response: '',
      attachments: [],
      teacher_feedback: '',
      mastery_rating: 2,
      self_reflection: { challenged_by: 'Spelling vocabulary' },
      is_showcase_highlight: false,
    },
  ]

  const summary = sp.calculatePortfolioSummary(items)

  assert.equal(summary.total_projects, 3)
  assert.equal(summary.subjects_covered, 3)
  assert.equal(summary.proud_moments_count, 2) // items 1 and 2 have proud_of
  assert.equal(summary.milestones_reached, 2) // ratings >= 3 (item 1 has 4, item 2 has 3)
})

test('filtering functions work predictably across subjects, terms, and date ranges', () => {
  const sampleItems = [
    {
      id: '1',
      session_id: 's1',
      subject: 'Math',
      title: 'Geometry Work',
      completed_at: '2026-09-15T12:00:00Z', // Fall
      student_response: '',
      attachments: [],
      teacher_feedback: '',
      mastery_rating: 4,
      self_reflection: {},
      is_showcase_highlight: true,
    },
    {
      id: '2',
      session_id: 's2',
      subject: 'Science',
      title: 'Pond Lab',
      completed_at: '2026-10-20T12:00:00Z', // Fall
      student_response: '',
      attachments: [],
      teacher_feedback: '',
      mastery_rating: 3,
      self_reflection: {},
      is_showcase_highlight: false,
    },
    {
      id: '3',
      session_id: 's3',
      subject: 'Math',
      title: 'Winter Math Review',
      completed_at: '2027-01-10T12:00:00Z', // Winter
      student_response: '',
      attachments: [],
      teacher_feedback: '',
      mastery_rating: 3,
      self_reflection: {},
      is_showcase_highlight: false,
    },
  ]

  // Filter by subject
  assert.equal(sp.filterPortfolioBySubject(sampleItems, 'all').length, 3)
  assert.equal(sp.filterPortfolioBySubject(sampleItems, 'Math').length, 2)
  assert.equal(sp.filterPortfolioBySubject(sampleItems, 'math').length, 2)
  assert.equal(sp.filterPortfolioBySubject(sampleItems, 'Science').length, 1)
  assert.equal(sp.filterPortfolioBySubject(sampleItems, 'Literacy').length, 0)

  // Filter by term
  assert.equal(sp.filterPortfolioByTerm(sampleItems, 'all').length, 3)
  assert.equal(sp.filterPortfolioByTerm(sampleItems, 'Fall').length, 2)
  assert.equal(sp.filterPortfolioByTerm(sampleItems, 'Winter').length, 1)
  assert.equal(sp.filterPortfolioByTerm(sampleItems, 'Spring').length, 0)

  // Filter by date range
  const filteredDates = sp.filterPortfolioByDateRange(
    sampleItems,
    '2026-09-01T00:00:00Z',
    '2026-10-01T00:00:00Z',
  )
  assert.equal(filteredDates.length, 1)
  assert.equal(filteredDates[0].id, '1')

  // Multi-criteria filter
  const multiFiltered = sp.filterPortfolioItems(sampleItems, {
    subject: 'Math',
    term: 'Fall',
    highlightOnly: true,
  })
  assert.equal(multiFiltered.length, 1)
  assert.equal(multiFiltered[0].id, '1')
})
