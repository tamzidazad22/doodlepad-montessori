import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const pure = loadTypescript(file('src/lib/learner-profile.ts'))

test('attendance counts only marked sessions, so unmarked ones never look like absences', () => {
  const s = pure.attendanceSummary([
    { attendance: 'present' },
    { attendance: 'present' },
    { attendance: 'late' },
    { attendance: 'absent' },
    { attendance: 'excused' },
    { attendance: 'unknown' },
    { attendance: 'unknown' },
  ])
  assert.deepEqual(s, { present: 2, late: 1, absent: 1, excused: 1, marked: 5 })
  assert.deepEqual(pure.attendanceSummary([]), { present: 0, late: 0, absent: 0, excused: 0, marked: 0 })
})

test('age is whole years, and missing or impossible birth dates give none', () => {
  assert.equal(pure.ageFromBirthDate('2018-11-04', '2026-11-04'), 8)
  assert.equal(pure.ageFromBirthDate('2018-11-05', '2026-11-04'), 7)
  assert.equal(pure.ageFromBirthDate('2018-12-01', '2026-11-04'), 7)
  assert.equal(pure.ageFromBirthDate(null, '2026-11-04'), null)
  assert.equal(pure.ageFromBirthDate('not a date', '2026-11-04'), null)
  assert.equal(pure.ageFromBirthDate('2030-01-01', '2026-11-04'), null)
})

// The server loader, against a small in-memory database that records every column it is asked for.
const classId = 'class-a'
const mine = 'student-mine'
const notMine = 'student-other'
const world = () => ({
  students: [
    { id: mine, school_id: 's', first_name: 'Ava', last_name: 'Khan', grade_level: '3rd', date_of_birth: '2018-06-01', family_id: 'f1', parent_name: 'Old', parent_email: 'old@x.test', parent_phone: '555-0100', notes: 'private office note', status: 'active' },
    { id: notMine, school_id: 's', first_name: 'Ben', last_name: 'Lee', grade_level: '4th', date_of_birth: null, family_id: null, parent_name: null, parent_email: 'b@x.test', status: 'active' },
  ],
  families: [{ id: 'f1', school_id: 's', name: 'Khan family', email: 'khan@x.test', phone: '555-0199', secondary_parent_name: 'Morgan Khan', secondary_parent_phone: '555-0123' }],
  learning_sessions: [
    { id: 'n1', school_id: 's', class_id: classId, student_ids: [mine], activity_snapshot: { title: 'Fractions' }, starts_at: '2026-11-02T14:00:00Z', status: 'completed' },
    { id: 'n2', school_id: 's', class_id: classId, student_ids: [mine], activity_snapshot: { title: 'Cancelled one' }, starts_at: '2026-11-03T14:00:00Z', status: 'cancelled' },
    { id: 'n3', school_id: 's', class_id: 'other-class', student_ids: [mine], activity_snapshot: { title: 'Not mine' }, starts_at: '2026-11-03T14:00:00Z', status: 'planned' },
  ],
  learning_records: [
    { session_id: 'n1', student_id: mine, school_id: 's', attendance: 'present', completion: 'completed', understanding: 'secure', private_note: 'Great focus', student_feedback: 'Well done on fractions' },
  ],
  family_learning_updates: [
    { session_id: 'n1', student_id: mine, school_id: 's', title: 'Fractions', body: 'Ava enjoyed fractions today.', published_at: '2026-11-02T20:00:00Z' },
    { session_id: 'n1', student_id: notMine, school_id: 's', title: 'Other', body: 'Someone else update', published_at: '2026-11-02T20:00:00Z' },
  ],
})
function load(tables, workspace) {
  const asked = []
  const db = {
    from(name) {
      let rows = tables[name] ?? []
      const q = {
        select: (cols) => (asked.push([name, cols]), q),
        eq: (k, v) => ((rows = rows.filter((r) => r[k] === v)), q),
        neq: (k, v) => ((rows = rows.filter((r) => r[k] !== v)), q),
        in: (k, v) => ((rows = rows.filter((r) => v.includes(r[k]))), q),
        contains: (k, v) => ((rows = rows.filter((r) => v.every((x) => (r[k] ?? []).includes(x)))), q),
        order: () => q,
        limit: () => q,
        maybeSingle: async () => ({ data: rows[0] ?? null }),
        then: (resolve) => resolve({ data: rows }),
      }
      return q
    },
  }
  const mod = loadTypescript(file('src/lib/learner-profile-server.ts'), {
    'server-only': {},
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/portal-server': { getTeacherWorkspace: async () => workspace },
    '@/lib/school-week': { getSchoolTimeZone: async () => 'America/Toronto' },
    '@/lib/learner-profile': pure,
    '@/lib/week-calendar': { todayIn: () => '2026-11-04' },
    '@/lib/auth/roles': {
      isOperatorRole: (r) => r === 'operator' || r === 'co_operator' || r === 'admin',
      getUserRole: (u) => u?.app_metadata?.role ?? 'teacher_guide',
    },
    '@/lib/school-context': { getPrimarySchoolIdForUser: async () => 's' },
  })
  return { mod, asked }
}
const workspace = {
  schoolId: 's',
  studentIds: [mine],
  classes: [
    {
      id: classId,
      name: 'Explorers',
      student_ids: [mine],
      assignments: [
        {
          plan_id: 'p',
          approach: 'individual',
          snapshot: { title: 'Math', units: [{ title: 'Counting' }, { title: 'Fractions' }] },
          overrides: [{ student_id: mine, start_unit: 1, pace: 'Weekly', notes: 'Needs extra time' }],
        },
      ],
    },
  ],
}

test('a teacher sees only learners in their own classes', async () => {
  const { mod } = load(world(), workspace)
  assert.equal(await mod.loadLearnerProfile({ id: 'u' }, notMine), null)
  assert.equal(await mod.loadLearnerProfile({ id: 'u' }, 'unknown'), null)
  assert.equal(await mod.loadLearnerProfile({ id: 'u' }, mine).then((p) => p?.name), 'Ava Khan')
})

test('an unlinked teacher gets nothing', async () => {
  const { mod } = load(world(), { schoolId: null, studentIds: [], classes: [] })
  assert.equal(await mod.loadLearnerProfile({ id: 'u' }, mine), null)
})

test('the profile includes primary and secondary family contacts while keeping office notes private', async () => {
  const { mod, asked } = load(world(), workspace)
  const profile = await mod.loadLearnerProfile({ id: 'u' }, mine)
  assert.deepEqual(profile.family, {
    name: 'Khan family', email: 'khan@x.test', phone: '555-0199',
    secondaryName: 'Morgan Khan', secondaryPhone: '555-0123',
  })
  const text = JSON.stringify(profile)
  for (const secret of ['555-0100', 'private office note', 'old@x.test'])
    assert.ok(!text.includes(secret), secret)
  assert.ok(asked.some(([table, columns]) => table === 'students' && columns.split(',').includes('parent_phone')))
  assert.deepEqual(asked.find(([table]) => table === 'families')?.[1].split(','), [
    'name', 'email', 'phone', 'secondary_parent_name', 'secondary_parent_phone',
  ])
  for (const [, columns] of asked) assert.ok(!/\bnotes\b/.test(String(columns)), String(columns))
})

test('a linked family without a primary phone uses the school-entered phone', async () => {
  const tables = world()
  tables.families[0].phone = null
  tables.families[0].secondary_parent_name = null
  tables.families[0].secondary_parent_phone = null
  const { mod } = load(tables, workspace)
  const profile = await mod.loadLearnerProfile({ id: 'u' }, mine)
  assert.deepEqual(profile.family, {
    name: 'Khan family', email: 'khan@x.test', phone: '555-0100', secondaryName: null, secondaryPhone: null,
  })
})

test('only sessions from their own classes that were not cancelled, with the learner record', async () => {
  const { mod } = load(world(), workspace)
  const profile = await mod.loadLearnerProfile({ id: 'u' }, mine)
  assert.deepEqual(profile.sessions.map((s) => s.title), ['Fractions'])
  assert.equal(profile.sessions[0].className, 'Explorers')
  assert.equal(profile.sessions[0].understanding, 'secure')
  assert.equal(profile.sessions[0].privateNote, 'Great focus')
  assert.deepEqual(profile.attendance, { present: 1, late: 0, absent: 0, excused: 0, marked: 1 })
  assert.equal(profile.age, 8)
})

test('each session shows the feedback for the student and the update shared with the family', async () => {
  const { mod } = load(world(), workspace)
  const profile = await mod.loadLearnerProfile({ id: 'u' }, mine)
  assert.equal(profile.firstName, 'Ava')
  const [session] = profile.sessions
  assert.equal(session.studentFeedback, 'Well done on fractions')
  assert.equal(session.sharedWithFamily.body, 'Ava enjoyed fractions today.')
  assert.ok(!JSON.stringify(profile).includes('Someone else update'))
})

test('a session without feedback or a shared update shows neither', async () => {
  const tables = world()
  tables.learning_records[0].student_feedback = ''
  tables.family_learning_updates = []
  const { mod } = load(tables, workspace)
  const [session] = (await mod.loadLearnerProfile({ id: 'u' }, mine)).sessions
  assert.equal(session.studentFeedback, '')
  assert.equal(session.sharedWithFamily, null)
})

test('the individual plan shows the starting unit, pace and notes', async () => {
  const { mod } = load(world(), workspace)
  const profile = await mod.loadLearnerProfile({ id: 'u' }, mine)
  const plan = profile.classes[0].plans[0]
  assert.equal(plan.unitTitle, 'Fractions')
  assert.equal(plan.override.pace, 'Weekly')
})

test('without a family record the school-entered parent email and phone are used', async () => {
  const tables = world()
  tables.students[0].family_id = null
  const { mod } = load(tables, workspace)
  const profile = await mod.loadLearnerProfile({ id: 'u' }, mine)
  assert.deepEqual(profile.family, {
    name: 'Old', email: 'old@x.test', phone: '555-0100', secondaryName: null, secondaryPhone: null,
  })
})

test('a family reference outside the school cannot override a phone-only parent contact', async () => {
  const tables = world()
  tables.families[0].school_id = 'other-school'
  tables.students[0].parent_email = null
  const { mod } = load(tables, workspace)
  const profile = await mod.loadLearnerProfile({ id: 'u' }, mine)
  assert.deepEqual(profile.family, {
    name: 'Old', email: '', phone: '555-0100', secondaryName: null, secondaryPhone: null,
  })
})

test('isImageArtifact recognises image filenames, screenshots, and mime types', () => {
  assert.equal(pure.isImageArtifact('screenshot_fractions.png'), true)
  assert.equal(pure.isImageArtifact('whiteboard_drawing.jpg'), true)
  assert.equal(pure.isImageArtifact('photo_of_work.jpeg'), true)
  assert.equal(pure.isImageArtifact('Kid Math Screenshot'), true)
  assert.equal(pure.isImageArtifact('unknown_file', 'image/webp'), true)
  assert.equal(pure.isImageArtifact('worksheet.pdf', 'application/pdf'), false)
  assert.equal(pure.isImageArtifact('grades.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), false)
})

test('learner profile collects student work submissions and session activity artifacts', async () => {
  const tables = world()
  tables.learning_work = [
    {
      id: 'w1',
      school_id: 's',
      session_id: 'n1',
      student_id: mine,
      response: 'I solved the fraction circle problem!',
      resources: [
        { title: 'fractions_screenshot.png', file_id: 'file-123' },
        { title: 'Working draft link', url: 'https://example.com/draft' },
      ],
      submitted_at: '2026-11-02T15:30:00Z',
    },
  ]
  tables.learning_files = [
    {
      id: 'file-123',
      school_id: 's',
      name: 'fractions_screenshot.png',
      media_type: 'image/png',
      bytes: 204800,
    },
  ]
  const { mod } = load(tables, workspace)
  const profile = await mod.loadLearnerProfile({ id: 'u' }, mine)
  assert.ok(profile)
  assert.equal(profile.artifacts.length, 2)
  
  const imgArtifact = profile.artifacts.find((a) => a.fileId === 'file-123')
  assert.ok(imgArtifact)
  assert.equal(imgArtifact.title, 'fractions_screenshot.png')
  assert.equal(imgArtifact.isImage, true)
  assert.equal(imgArtifact.bytes, 204800)
  assert.equal(imgArtifact.previewUrl, '/api/learning-files/file-123?preview=1')
  assert.equal(imgArtifact.downloadUrl, '/api/learning-files/file-123')
  assert.equal(imgArtifact.source, 'student_work')
  assert.equal(imgArtifact.sessionTitle, 'Fractions')
  assert.equal(imgArtifact.className, 'Explorers')

  const [session] = profile.sessions
  assert.ok(session.work)
  assert.equal(session.work.response, 'I solved the fraction circle problem!')
  assert.equal(session.work.resources.length, 2)
})
