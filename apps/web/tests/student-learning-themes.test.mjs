import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const { studentClassView, studentClassViewWithThematic } = loadTypescript(path('src/lib/portal-model.ts'))

const studentIan = 'student-ian'
const studentOther = 'student-other'

const classEverroot = {
  id: 'class-everroot-1',
  school_id: 'school-everroot',
  name: 'Everroot Mixed-Age Studio',
  student_ids: [studentIan, studentOther],
  guide_ids: ['teacher-1'],
  archived: false,
  assignments: [],
}

const weeklyThemes = [
  {
    id: 'theme-2',
    school_id: 'school-everroot',
    class_id: null,
    week_start: '2026-12-14',
    question: 'How do ecosystems maintain equilibrium?',
    summary: 'Exploring water cycles, organisms, and habitat balances.',
    subject_focus: [
      {
        subject: 'Science',
        focus: 'Water cycles and energy flows in wetlands',
        skills: ['Analyze food webs', 'Observe evaporation'],
      },
      {
        subject: 'Civics',
        focus: 'Environmental policy and shared stewardship',
        skills: ['Community environmental stewardship'],
      },
    ],
  },
  {
    id: 'theme-1',
    school_id: 'school-everroot',
    class_id: null,
    week_start: '2026-12-07',
    question: 'What constitutes matter?',
    summary: 'States of matter and physical changes.',
    subject_focus: [
      {
        subject: 'Science',
        focus: 'States of matter and density',
      },
    ],
  },
]

const gradebookSkills = [
  {
    id: 'skill-science-1',
    school_id: 'school-everroot',
    class_id: null,
    subject: 'Science',
    name: 'Analyze food webs',
    description: 'Construct and interpret energy flow in local food webs.',
    source_goal: 'Ecosystem analysis',
    archived: false,
    sort_order: 1,
  },
  {
    id: 'skill-science-2',
    school_id: 'school-everroot',
    class_id: null,
    subject: 'Science',
    name: 'Identify native plants',
    description: 'Identify at least 5 native plants in local nature walks.',
    source_goal: 'Biodiversity survey',
    archived: false,
    sort_order: 2,
  },
  {
    id: 'skill-civics-1',
    school_id: 'school-everroot',
    class_id: null,
    subject: 'Civics',
    name: 'Community environmental stewardship',
    description: 'Explain local ordinances and conservation efforts.',
    source_goal: 'Civic participation',
    archived: false,
    sort_order: 1,
  },
]

test('Case 1: Empty assignments with weekly themes and gradebook skills generates thematic subjects with goals, currentTheme, and skills', () => {
  const view = studentClassViewWithThematic(classEverroot, studentIan, {
    themes: weeklyThemes,
    skills: gradebookSkills,
    scores: [],
  })

  assert.ok(view)
  assert.equal(view.id, classEverroot.id)
  assert.equal(view.name, classEverroot.name)
  assert.equal(view.subjects.length, 2)

  const science = view.subjects.find((s) => s.title === 'Science')
  assert.ok(science, 'Science subject should be present')
  assert.equal(science.approach, 'thematic')
  assert.deepEqual(science.units, [])
  assert.equal(science.startUnit, null)
  assert.equal(science.pace, '')

  // Current theme check (most recent theme)
  assert.ok(science.currentTheme)
  assert.equal(science.currentTheme.question, 'How do ecosystems maintain equilibrium?')
  assert.equal(science.currentTheme.summary, 'Exploring water cycles, organisms, and habitat balances.')
  assert.equal(science.currentTheme.weekStart, '2026-12-14')

  // Goals merged from theme focus and skill source_goal
  assert.ok(science.goals.includes('Water cycles and energy flows in wetlands'))
  assert.ok(science.goals.includes('States of matter and density'))
  assert.ok(science.goals.includes('Ecosystem analysis'))
  assert.ok(science.goals.includes('Biodiversity survey'))

  // Skills attached: gradebook_skills + theme-only skills
  const foodWebs = science.skills?.find((sk) => sk.name === 'Analyze food webs')
  assert.ok(foodWebs)
  assert.equal(foodWebs.id, 'skill-science-1')
  assert.equal(foodWebs.description, 'Construct and interpret energy flow in local food webs.')
  assert.equal(foodWebs.status, 'Goal')
  assert.equal(foodWebs.level, null)

  const nativePlants = science.skills?.find((sk) => sk.name === 'Identify native plants')
  assert.ok(nativePlants)
  assert.equal(nativePlants.id, 'skill-science-2')
  assert.equal(nativePlants.status, 'Goal')

  const evaporation = science.skills?.find((sk) => sk.name === 'Observe evaporation')
  assert.ok(evaporation, 'Theme-only skill should be included')
  assert.equal(evaporation.status, 'Goal')

  // Civics subject check
  const civics = view.subjects.find((s) => s.title === 'Civics')
  assert.ok(civics, 'Civics subject should be present')
  assert.equal(civics.approach, 'thematic')
  assert.ok(civics.goals.includes('Environmental policy and shared stewardship'))
  assert.ok(civics.goals.includes('Civic participation'))
  const stewardship = civics.skills?.find((sk) => sk.name === 'Community environmental stewardship')
  assert.ok(stewardship)
  assert.equal(stewardship.status, 'Goal')
})

test('Case 2: Mastery status correctly computed from gradebook_scores levels', () => {
  const gradebookScores = [
    // skill-science-1: Mastered (level 4)
    {
      student_id: studentIan,
      skill_id: 'skill-science-1',
      level: 4,
      attempt: 1,
      assessed_on: '2026-12-10',
    },
    // skill-science-2: Multiple attempts (attempt 1 = 1, attempt 2 = 3). Latest attempt 2 -> Practicing (level 3)
    {
      student_id: studentIan,
      skill_id: 'skill-science-2',
      level: 1,
      attempt: 1,
      assessed_on: '2026-12-05',
    },
    {
      student_id: studentIan,
      skill_id: 'skill-science-2',
      level: 3,
      attempt: 2,
      assessed_on: '2026-12-12',
    },
    // skill-civics-1: Introduced (level 1)
    {
      student_id: studentIan,
      skill_id: 'skill-civics-1',
      level: 1,
      attempt: 1,
      assessed_on: '2026-12-08',
    },
    // score for another student (must be ignored)
    {
      student_id: studentOther,
      skill_id: 'skill-science-1',
      level: 0,
      attempt: 2,
      assessed_on: '2026-12-13',
    },
  ]

  const view = studentClassViewWithThematic(classEverroot, studentIan, {
    themes: weeklyThemes,
    skills: gradebookSkills,
    scores: gradebookScores,
  })

  assert.ok(view)
  const science = view.subjects.find((s) => s.title === 'Science')
  assert.ok(science)

  const foodWebs = science.skills?.find((sk) => sk.id === 'skill-science-1')
  assert.equal(foodWebs?.status, 'Mastered')
  assert.equal(foodWebs?.level, 4)

  const nativePlants = science.skills?.find((sk) => sk.id === 'skill-science-2')
  assert.equal(nativePlants?.status, 'Practicing')
  assert.equal(nativePlants?.level, 3)

  const civics = view.subjects.find((s) => s.title === 'Civics')
  const stewardship = civics?.skills?.find((sk) => sk.id === 'skill-civics-1')
  assert.equal(stewardship?.status, 'Introduced')
  assert.equal(stewardship?.level, 1)

  // Observe evaporation had no score -> Goal
  const evaporation = science.skills?.find((sk) => sk.name === 'Observe evaporation')
  assert.equal(evaporation?.status, 'Goal')
  assert.equal(evaporation?.level, null)
})

test('Case 3: Traditional curriculum units are preserved and merged cleanly with thematic focus and skills', () => {
  const classWithAssignments = {
    ...classEverroot,
    assignments: [
      {
        plan_id: 'plan-science',
        approach: 'individual',
        snapshot: {
          title: 'Science',
          goals: ['Foundations of scientific method'],
          units: [
            {
              title: 'Unit 1: The Scientific Method',
              resources: [{ title: 'Lab Guide', url: 'https://example.com/lab.pdf' }],
            },
          ],
        },
        overrides: [
          {
            student_id: studentIan,
            start_unit: 0,
            pace: '2 weeks/unit',
          },
        ],
      },
    ],
  }

  const view = studentClassView(classWithAssignments, studentIan, {
    themes: weeklyThemes,
    skills: gradebookSkills,
    scores: [
      {
        student_id: studentIan,
        skill_id: 'skill-science-1',
        level: 4,
        attempt: 1,
      },
    ],
  })

  assert.ok(view)
  // Science should be merged, not duplicated
  assert.equal(view.subjects.filter((s) => s.title.toLowerCase() === 'science').length, 1)

  const science = view.subjects.find((s) => s.title.toLowerCase() === 'science')
  assert.ok(science)
  assert.equal(science.id, 'plan-science')
  assert.equal(science.approach, 'individual')
  assert.equal(science.startUnit, 0)
  assert.equal(science.pace, '2 weeks/unit')

  // Units preserved
  assert.equal(science.units.length, 1)
  assert.equal(science.units[0].title, 'Unit 1: The Scientific Method')
  assert.equal(science.units[0].resources[0].title, 'Lab Guide')

  // Goals merged from both curriculum snapshot and theme/skills
  assert.ok(science.goals.includes('Foundations of scientific method'))
  assert.ok(science.goals.includes('Water cycles and energy flows in wetlands'))
  assert.ok(science.goals.includes('Ecosystem analysis'))

  // Current theme and skills attached
  assert.ok(science.currentTheme)
  assert.equal(science.currentTheme.question, 'How do ecosystems maintain equilibrium?')
  assert.equal(science.skills?.find((s) => s.id === 'skill-science-1')?.status, 'Mastered')

  // Civics should also be present as thematic subject
  const civics = view.subjects.find((s) => s.title === 'Civics')
  assert.ok(civics)
  assert.equal(civics.approach, 'thematic')
})

test('Case 4: Missing optional tables / empty data gracefully handled', () => {
  // Undefined or empty data
  const view1 = studentClassViewWithThematic(classEverroot, studentIan, undefined)
  assert.ok(view1)
  assert.deepEqual(view1.subjects, [])

  const view2 = studentClassViewWithThematic(classEverroot, studentIan, {
    themes: [],
    skills: [],
    scores: [],
  })
  assert.ok(view2)
  assert.deepEqual(view2.subjects, [])

  // Skills with empty subject default to 'General'
  const viewWithGeneral = studentClassViewWithThematic(classEverroot, studentIan, {
    themes: [],
    skills: [
      {
        id: 'skill-general-1',
        subject: '',
        name: 'Collaborative Problem Solving',
        description: 'Working effectively in groups',
        source_goal: 'Teamwork',
      },
    ],
    scores: [],
  })
  assert.ok(viewWithGeneral)
  assert.equal(viewWithGeneral.subjects.length, 1)
  assert.equal(viewWithGeneral.subjects[0].title, 'General')
  assert.equal(viewWithGeneral.subjects[0].approach, 'competency')
  assert.equal(viewWithGeneral.subjects[0].skills?.[0].name, 'Collaborative Problem Solving')

  // Archived class or non-member returns null
  assert.equal(studentClassViewWithThematic({ ...classEverroot, archived: true }, studentIan), null)
  assert.equal(studentClassViewWithThematic(classEverroot, 'outsider-id'), null)
})
