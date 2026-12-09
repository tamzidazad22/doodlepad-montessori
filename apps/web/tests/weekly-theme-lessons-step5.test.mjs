import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')

const calendar = loadTypescript(file('src/lib/week-calendar.ts'))
const wt = loadTypescript(file('src/lib/weekly-theme.ts'), { '@/lib/week-calendar': calendar })
const view = loadTypescript(file('src/lib/weekly-theme-view.ts'), { '@/lib/week-calendar': calendar, '@/lib/weekly-theme': wt })

test('validateThemeInput: preserves and normalizes valid lessons within subject_focus', () => {
  const input = {
    week_start: '2026-11-16',
    question: 'How does energy move through our world?',
    subject_focus: [
      {
        subject: 'Science',
        focus: 'Renewable and potential energy',
        skills: ['Model kinetic energy', 'Measure velocity'],
        lessons: [
          {
            id: 'les-1',
            day: 'Monday',
            title: '  Rollercoaster Kinetic Energy Model  ',
            skills: ['Model kinetic energy'],
            notes: '  Bring foam pipe insulation and marbles  ',
          },
          {
            id: 'les-2',
            day: 'Wednesday',
            title: 'Solar Oven Heat Capture',
            skills: ['Measure velocity'],
          },
        ],
      },
    ],
  }

  const result = wt.validateThemeInput(input)
  assert.equal(result.ok, true)
  if (!result.ok) return

  const subjectFocus = result.value.subject_focus[0]
  assert.equal(subjectFocus.subject, 'Science')
  assert.equal(Array.isArray(subjectFocus.lessons), true)
  assert.equal(subjectFocus.lessons.length, 2)

  // First lesson trimmed
  assert.equal(subjectFocus.lessons[0].id, 'les-1')
  assert.equal(subjectFocus.lessons[0].day, 'Monday')
  assert.equal(subjectFocus.lessons[0].title, 'Rollercoaster Kinetic Energy Model')
  assert.deepEqual(subjectFocus.lessons[0].skills, ['Model kinetic energy'])
  assert.equal(subjectFocus.lessons[0].notes, 'Bring foam pipe insulation and marbles')

  // Second lesson
  assert.equal(subjectFocus.lessons[1].day, 'Wednesday')
  assert.equal(subjectFocus.lessons[1].title, 'Solar Oven Heat Capture')
  assert.equal(subjectFocus.lessons[1].notes, undefined)
})

test('validateThemeInput: rejects invalid days, empty titles, and trims bounds', () => {
  const input = {
    week_start: '2026-11-16',
    question: 'Valid question',
    subject_focus: [
      {
        subject: 'Math',
        focus: 'Measurement',
        lessons: [
          { day: 'Saturday', title: 'Weekend build' }, // Invalid day, discarded
          { day: 'Monday', title: '   ' }, // Blank title, discarded
          {
            day: 'Friday',
            title: 'x'.repeat(200), // Exceeds 160 chars -> trimmed to 160
            skills: ['   ', 'Clean skill', 'y'.repeat(200)], // Sliced to 160
            notes: 'z'.repeat(600), // Sliced to 500
          },
        ],
      },
    ],
  }

  const result = wt.validateThemeInput(input)
  assert.equal(result.ok, true)
  if (!result.ok) return

  const mathFocus = result.value.subject_focus[0]
  assert.equal(mathFocus.lessons.length, 1)
  const lesson = mathFocus.lessons[0]
  assert.equal(lesson.day, 'Friday')
  assert.equal(lesson.title.length, 160)
  assert.equal(lesson.skills.length, 2)
  assert.equal(lesson.skills[0], 'Clean skill')
  assert.equal(lesson.skills[1].length, 160)
  assert.equal(lesson.notes.length, 500)
})

test('weekly-theme-view: formStateFromTheme and themeInputFromForm round-trip lessons', () => {
  const themeObj = {
    id: 't-100',
    school_id: 'sch-1',
    class_id: null,
    week_start: '2026-11-16',
    question: 'Why do things float or sink?',
    summary: 'Fluid dynamics exploration',
    description_html: '<p>Fluid dynamics</p>',
    version: 1,
    subject_focus: [
      {
        subject: 'Science',
        focus: 'Buoyancy and density',
        skills: ['Measure mass', 'Calculate density'],
        lessons: [
          {
            id: 'l-1',
            day: 'Tuesday',
            title: 'Clay Boat Challenge',
            skills: ['Measure mass'],
            notes: 'Test buoyancy with pennies',
          },
        ],
      },
    ],
  }

  // 1. formStateFromTheme
  const form = view.formStateFromTheme(themeObj)
  assert.equal(form.subjects.includes('Science'), true)
  const scienceDetail = form.subjectDetails['Science']
  assert.ok(scienceDetail)
  assert.equal(scienceDetail.focus, 'Buoyancy and density')
  assert.deepEqual(scienceDetail.skills, ['Measure mass', 'Calculate density'])
  assert.equal(scienceDetail.lessons?.length, 1)
  assert.equal(scienceDetail.lessons[0].title, 'Clay Boat Challenge')

  // 2. themeInputFromForm
  const input = view.themeInputFromForm(form, '2026-11-16')
  assert.equal(input.subject_focus.length, 1)
  const outScience = input.subject_focus[0]
  assert.equal(outScience.lessons?.length, 1)
  assert.equal(outScience.lessons[0].id, 'l-1')
  assert.equal(outScience.lessons[0].day, 'Tuesday')
  assert.equal(outScience.lessons[0].title, 'Clay Boat Challenge')
})

test('WeeklyThemeClient: implements Daily Lessons & Projects weekly planner', () => {
  const clientSrc = read('src/app/(dashboard)/weekly-theme/WeeklyThemeClient.tsx')

  // 1. Header & Section
  assert.match(clientSrc, /Daily Lessons &amp; Projects/)
  assert.match(clientSrc, /THEME_LESSON_DAYS/)

  // 2. 5-day week tabs/pills
  assert.match(clientSrc, /setPlannerDay/)
  assert.match(clientSrc, /All days/)

  // 3. Add Lesson trigger & controls
  assert.match(clientSrc, /openAddLesson/)
  assert.match(clientSrc, /Add Lesson/)
  assert.match(clientSrc, /newLessonDay/)
  assert.match(clientSrc, /newLessonSubject/)
  assert.match(clientSrc, /newLessonTitle/)
  assert.match(clientSrc, /toggleLessonSkill/)
  assert.match(clientSrc, /newLessonNotes/)
  assert.match(clientSrc, /saveLesson/)
  assert.match(clientSrc, /Save Lesson/)

  // 4. Remove lesson trigger
  assert.match(clientSrc, /removeLesson/)
  assert.match(clientSrc, /Remove lesson/)
})
