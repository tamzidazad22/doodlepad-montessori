import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'
import { fakeDatabase, loadTypescript } from './helpers/load-typescript.mjs'

const require = createRequire(import.meta.url)
const sourceFile = (path) => fileURLToPath(new URL(`../src/${path}`, import.meta.url))
const loadLibrary = (name) => loadTypescript(sourceFile(`lib/${name}.ts`))
const { ARCHETYPE_PRESETS } = loadLibrary('modules')
const timeclock = loadLibrary('attendance-timeclock')

function loadComponent(path, imports = {}) {
  const { outputText } = ts.transpileModule(readFileSync(sourceFile(path), 'utf8'), {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  })
  const compiled = { exports: {} }
  const requireDependency = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name]
    if (name.startsWith('@/lib/')) return loadLibrary(name.slice('@/lib/'.length))
    return require(name)
  }
  new Function('module', 'exports', 'require', outputText)(
    compiled,
    compiled.exports,
    requireDependency,
  )
  return compiled.exports
}

const attendanceViewImports = {
  '@/components/ui/ToastProvider': { useToast: () => ({ toast() {} }) },
  '@/components/ui/button': loadComponent('components/ui/button.tsx', {
    '@/lib/utils': loadTypescript(sourceFile('lib/utils.ts'), {
      clsx: require('clsx'),
      'tailwind-merge': require('tailwind-merge'),
    }),
  }),
  '@/components/ui/dialog': {
    Dialog: () => null,
    DialogContent: () => null,
    DialogDescription: () => null,
    DialogHeader: () => null,
    DialogTitle: () => null,
  },
  '@/components/attendance/AdvanceNoticeBadge': { AdvanceNoticeBadge: () => null },
  '@/components/attendance/PickupsDialog': { PickupsDialog: () => null },
  '@/components/attendance/AttendanceHealthAlerts': { AttendanceHealthAlerts: () => null },
  '@/components/attendance/FastCheckInModal': { FastCheckInModal: () => null },
}
const attendanceViewPath = 'app/(dashboard)/attendance/AttendanceTimeclockClient.tsx'
const AttendanceView = loadComponent(attendanceViewPath, attendanceViewImports).default

const day = '2026-11-18'
const students = [
  { id: 'student-1', first_name: 'Maya', last_name: 'Lin' },
  { id: 'student-2', first_name: 'Leo', last_name: 'Vance' },
]
const attendance = [
  {
    student_id: 'student-1',
    school_id: 'school-1',
    date: day,
    status: 'late',
    check_in_at: '2026-11-18T13:15:00.000Z',
    notes: 'Morning appointment',
  },
]

function renderAttendance(moduleVisibility, overrides = {}) {
  return renderToStaticMarkup(createElement(AttendanceView, {
    schoolId: 'school-1',
    schoolName: 'Doodlepad School',
    timeZone: 'America/Toronto',
    today: day,
    initialDate: day,
    initialTab: 'students',
    students,
    classes: [],
    staff: [],
    initialAttendance: attendance,
    initialStaffEntries: [],
    initialOpenEntries: [],
    moduleVisibility,
    ...overrides,
  }))
}

test('childcare attendance keeps arrival times and the door-side controls', () => {
  const html = renderAttendance(ARCHETYPE_PRESETS.childcare, {
    classes: [{ id: 'room-1', name: 'Room One', student_ids: ['student-1'] }],
  })

  assert.match(html, /Timestamped arrivals, departures, and staff time clock, shown in Eastern Time\./)
  assert.match(html, /Arrived 8:15\s*AM/)
  assert.match(html, /<a[^>]*href="\/classes\/room-1\/daily-feed"[^>]*>\s*Daily Care\s*<\/a>/)
  assert.match(html, /Contacts &amp; Pickup/)
  assert.match(html, /Check in/)
  assert.match(html, /Check out/)
  assert.match(html, /Undo \/ fix time/)
  assert.doesNotMatch(html, /Mark All Present|Unrecorded/)
})

for (const [name, visibility] of [
  ['microschool', ARCHETYPE_PRESETS.microschool],
  ['elementary', ARCHETYPE_PRESETS.elementary],
  ['custom', { ...ARCHETYPE_PRESETS.microschool, school_model: 'custom' }],
  ['default', undefined],
]) {
  test(`${name} attendance shows daily roll-call controls and reads legacy late as Tardy`, () => {
    const html = renderAttendance(visibility)

    assert.match(html, /Daily presence and roll-call attendance for learners, shown in Eastern Time\./)
    assert.match(html, /<button[^>]*bg-\[var\(--emerald(?:-dark)?\)\][^>]*>.*?Mark All Present/)
    assert.match(html, /Unrecorded/)
    for (const status of ['Present', 'Tardy', 'Absent', 'Excused']) {
      assert.match(html, new RegExp(`>\\s*${status}\\s*</button>`))
    }
    assert.match(html, /<button[^>]*aria-pressed="true"[^>]*>\s*Tardy\s*<\/button>/)
    assert.match(html, /Morning appointment/)
    assert.match(html, />\s*Edit note\s*<\/button>/)
    assert.doesNotMatch(html, /Arrived 8:15|Daily Care|Check out|Undo \/ fix time|>\s*Check in\s*<\/button>/)
  })
}

test('Mark All Present is disabled when every visible learner has been recorded', () => {
  const html = renderAttendance(ARCHETYPE_PRESETS.elementary, {
    initialAttendance: [
      ...attendance,
      { student_id: 'student-2', school_id: 'school-1', date: day, status: 'excused' },
    ],
  })

  assert.match(html, /<button[^>]*disabled="[^"]*"[^>]*>(?:(?!<button).)*Mark All Present/)
})

test('academic attendance keeps the staff time clock and health-safety manifest accessible', () => {
  const visibility = ARCHETYPE_PRESETS.microschool
  const staffHtml = renderAttendance(visibility, { initialTab: 'staff' })

  assert.match(staffHtml, /aria-label="Staff time clock view"/)
  assert.doesNotMatch(staffHtml, /Mark All Present/)
  assert.match(
    renderAttendance(visibility, { initialShowHeadcount: true }),
    /Emergency Headcount &amp; Evacuation Roll Call/,
  )
  assert.doesNotMatch(
    renderAttendance({ ...visibility, health_safety: false }, { initialShowHeadcount: true }),
    /Emergency Headcount &amp; Evacuation Roll Call/,
  )
})

function setupAttendancePost({ role = 'teacher_guide', existing = [] } = {}) {
  const staffId = 'staff-1'
  const schoolId = 'school-1'
  const rows = structuredClone(existing)
  const database = fakeDatabase({
    schools: [{ id: schoolId, operator_id: staffId, time_zone: 'America/Toronto' }],
    students: students.map(({ id }) => ({ id, school_id: schoolId })),
    attendance: rows,
  })
  const admin = {
    from(table) {
      const query = database.from(table)
      if (table === 'attendance') {
        query.upsert = (records, { onConflict, ignoreDuplicates }) => ({
          select: async () => {
            assert.equal(onConflict, 'student_id,date')
            const saved = []
            for (const record of records) {
              const current = rows.find((row) => row.student_id === record.student_id && row.date === record.date)
              if (current && ignoreDuplicates) continue
              if (current) {
                Object.assign(current, record)
                saved.push(current)
              } else {
                rows.push(record)
                saved.push(record)
              }
            }
            return { data: saved, error: null }
          },
        })
      }
      return query
    },
  }

  const { POST } = loadTypescript(sourceFile('app/api/attendance/route.ts'), {
    'next/server': { NextResponse: { json: Response.json } },
    '@/lib/supabase/server': { createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: { id: staffId } } }) },
    }) },
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    '@/lib/auth/roles': {
      getUserRole: () => role,
      isOperatorRole: (r) => r === 'operator' || r === 'super_admin' || r === 'admin',
    },
    '@/lib/school-context': {
      getPrimarySchoolIdForUser: async () => schoolId,
    },
    '@/lib/portal-server': {
      getTeacherWorkspace: async () => ({ schoolId, studentIds: ['student-1'] }),
    },
    '@/lib/attendance-timeclock': timeclock,
    '@/lib/learning-workflow': loadTypescript(sourceFile('lib/learning-workflow.ts'), {
      './curriculum': loadLibrary('curriculum'),
    }),
    '@/lib/advance-absences': loadLibrary('advance-absences'),
    '@/lib/week-calendar': loadLibrary('week-calendar'),
  })

  const post = (body) => POST(new Request('https://doodlepad.test/api/attendance', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))

  return { post, rows }
}

test('a teacher can mark daily attendance with notes only for assigned learners', async () => {
  const { post, rows } = setupAttendancePost()
  const record = { student_id: 'student-1', date: timeclock.schoolToday('America/Toronto') }

  const present = await post({ ...record, status: 'present' })
  assert.equal(present.status, 200)
  assert.equal(rows[0].status, 'present')
  const checkIn = rows[0].check_in_at
  assert.ok(Number.isFinite(Date.parse(checkIn)))

  const tardy = await post({ ...record, status: 'tardy', notes: 'Morning appointment' })
  assert.equal(tardy.status, 200)
  assert.equal(rows[0].status, 'late')
  assert.equal(rows[0].notes, 'Morning appointment')
  assert.equal(rows[0].check_in_at, checkIn)

  for (const status of ['absent', 'excused']) {
    const response = await post({ ...record, status })
    assert.equal(response.status, 200)
    assert.equal(rows[0].status, status)
    assert.equal(rows[0].check_in_at, null)
  }

  const unassigned = await post({ ...record, student_id: 'student-2', status: 'present' })
  assert.equal(unassigned.status, 403)
  assert.equal(rows.length, 1)
})

test('Mark All Present preserves attendance recorded since the roster was loaded', async () => {
  const { post, rows } = setupAttendancePost({
    role: 'operator',
    existing: [{ student_id: 'student-1', school_id: 'school-1', date: day, status: 'excused' }],
  })
  const response = await post({
    records: students.map(({ id }) => ({ student_id: id, date: day, status: 'present' })),
    roll_call: true,
    only_unrecorded: true,
  })

  assert.equal(response.status, 200)
  assert.equal((await response.json()).marked_count, 1)
  assert.deepEqual(rows.map(({ status }) => status), ['excused', 'present'])
  assert.equal(timeclock.schoolToday('America/Toronto', new Date(rows[1].check_in_at)), day)
})

test('roll-call requests reject impossible dates and non-present bulk status', async () => {
  const { post, rows } = setupAttendancePost({ role: 'operator' })
  const record = { student_id: 'student-1', date: day, status: 'present' }

  const invalidDate = await post({ ...record, date: '2026-02-30' })
  assert.equal(invalidDate.status, 400)

  const invalidBulkStatus = await post({
    records: [{ ...record, status: 'absent' }],
    roll_call: true,
    only_unrecorded: true,
  })
  assert.equal(invalidBulkStatus.status, 400)
  assert.deepEqual(rows, [])
})

function loadAttendancePage(role, View = AttendanceView) {
  const schoolId = 'school-1'
  const roster = students.map((student) => ({ ...student, school_id: schoolId, status: 'active' }))
  const assignedClass = { id: 'class-1', name: 'Room One', student_ids: ['student-1'], school_id: schoolId, archived: false }
  const otherClass = { id: 'class-2', name: 'Room Two', student_ids: ['student-2'], school_id: schoolId, archived: false }
  const database = fakeDatabase({
    schools: [{ id: schoolId, name: 'Doodlepad School', time_zone: 'America/Toronto' }],
    students: roster,
    school_classes: [assignedClass, otherClass],
    attendance,
    staff_members: [],
    staff_time_entries: [],
    families: [],
    advance_absences: [],
  })
  const admin = {
    from(table) {
      const query = database.from(table)
      if (table === 'staff_time_entries' || table === 'advance_absences') {
        query.gte = () => query
        query.lte = () => query
      }
      return query
    },
  }

  return loadComponent('app/(dashboard)/attendance/page.tsx', {
    'next/navigation': { redirect: (path) => { throw new Error(`Redirect to ${path}`) } },
    '@/lib/auth/roles': {
      getRoleHomePath: () => '/teacher-home',
      getUserRole: () => role,
      isOperatorRole: (r) => r === 'operator' || r === 'super_admin' || r === 'admin',
    },
    '@/lib/auth/request-user': { getRequestUser: async () => ({ id: 'signed-in-user' }) },
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    '@/lib/school-context': {
      getPrimarySchoolContextForUser: async () => ({ schoolId, moduleVisibility: ARCHETYPE_PRESETS.elementary }),
    },
    '@/lib/portal-server': {
      getTeacherWorkspace: async () => ({ schoolId, classes: [assignedClass], studentIds: ['student-1'] }),
    },
    '@/lib/field-trip-server': { loadFieldTripRoster: async () => [] },
    './AttendanceTimeclockClient': { default: View },
  }).default
}

test('the default Elementary attendance page opens daily roll call', async () => {
  // Render the portalled Actions menu inline for this server-render assertion.
  const renderChildren = ({ children }) => children
  const ViewWithMenus = loadComponent(attendanceViewPath, {
    ...attendanceViewImports,
    '@radix-ui/react-dropdown-menu': {
      Root: renderChildren,
      Trigger: renderChildren,
      Portal: renderChildren,
      Content: renderChildren,
      Item: renderChildren,
    },
  }).default
  const page = loadAttendancePage('operator', ViewWithMenus)
  const html = renderToStaticMarkup(await page({}))

  assert.match(html, /Mark All Present/)
  assert.match(html, /href="\/sessions\?view=attendance"[^>]*>Period attendance<\/a>/)
  assert.match(html, /Maya Lin/)
  assert.match(html, /Leo Vance/)
})

test('the academic teacher attendance page shows only assigned learners', async () => {
  const page = loadAttendancePage('teacher_guide')
  const attendancePage = await page({
    searchParams: Promise.resolve({ tab: 'staff', date: '2026-01-01', view: 'headcount' }),
  })
  const html = renderToStaticMarkup(attendancePage)

  assert.equal(attendancePage.props.initialDate, timeclock.schoolToday('America/Toronto'))
  assert.match(html, /Mark All Present/)
  assert.match(html, /Maya Lin/)
  assert.doesNotMatch(html, /Leo Vance|Room Two|Staff Time Clock|Emergency Headcount/)
})
