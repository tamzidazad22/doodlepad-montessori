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
    Dialog: ({ children, open }) => (open ? createElement('div', { 'data-dialog': 'true' }, children) : null),
    DialogContent: ({ children }) => createElement('div', null, children),
    DialogDescription: ({ children }) => createElement('div', null, children),
    DialogHeader: ({ children }) => createElement('div', null, children),
    DialogTitle: ({ children }) => createElement('div', null, children),
  },
  '@/components/attendance/AdvanceNoticeBadge': { AdvanceNoticeBadge: () => null },
  '@/components/attendance/PickupsDialog': { PickupsDialog: () => null },
  '@/components/attendance/AttendanceHealthAlerts': { AttendanceHealthAlerts: () => null },
  '@/components/attendance/FastCheckInModal': { FastCheckInModal: () => null },
}
const attendanceViewPath = 'app/(dashboard)/attendance/AttendanceTimeclockClient.tsx'
const AttendanceView = loadComponent(attendanceViewPath, attendanceViewImports).default

const students = [
  { id: 'student-1', first_name: 'Maya', last_name: 'Lin' },
  { id: 'student-2', first_name: 'Leo', last_name: 'Vance' },
]

function renderAttendance(overrides = {}) {
  const today = '2026-11-20'
  return renderToStaticMarkup(createElement(AttendanceView, {
    schoolId: 'school-1',
    schoolName: 'Doodlepad School',
    timeZone: 'America/Toronto',
    today,
    initialDate: today,
    initialTab: 'students',
    students,
    classes: [],
    staff: [],
    initialAttendance: [],
    initialStaffEntries: [],
    initialOpenEntries: [],
    moduleVisibility: ARCHETYPE_PRESETS.elementary,
    ...overrides,
  }))
}

function setupAttendancePost({ role = 'operator', existing = [] } = {}) {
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
        query.upsert = (records, { onConflict, ignoreDuplicates } = {}) => ({
          select: async () => {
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
      getTeacherWorkspace: async () => ({ schoolId, studentIds: ['student-1', 'student-2'] }),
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

function setupAttendanceCheckPost({ role = 'operator', existing = [] } = {}) {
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
        query.upsert = (records) => ({
          select: async () => {
            const saved = []
            for (const record of records) {
              const current = rows.find((row) => row.student_id === record.student_id && row.date === record.date)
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

  const { POST } = loadTypescript(sourceFile('app/api/attendance/check/route.ts'), {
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
      getTeacherWorkspace: async () => ({ schoolId, studentIds: ['student-1', 'student-2'] }),
    },
    '@/lib/attendance-timeclock': timeclock,
  })

  const post = (body) => POST(new Request('https://doodlepad.test/api/attendance/check', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))

  return { post, rows }
}

// 1. Dashboard Attention item navigation
test('dashboard attention item for "Attendance not taken today" always links directly to /attendance', () => {
  const dashboardSource = readFileSync(sourceFile('app/(dashboard)/dashboard/page.tsx'), 'utf8')
  // Verify that the attention item configuration sets href: '/attendance' unconditionally
  const attentionBlockMatch = dashboardSource.match(
    /label:\s*['"]Attendance not taken today['"],\s*href:\s*['"]([^'"]+)['"]/,
  )
  assert.ok(attentionBlockMatch, 'Attention item "Attendance not taken today" found in dashboard page')
  assert.equal(attentionBlockMatch[1], '/attendance', 'href must be /attendance')
  // Confirm it does not contain the conditional isChildcare ? '/attendance' : '/students'
  assert.doesNotMatch(
    dashboardSource,
    /isChildcare\s*\?\s*['"]\/attendance['"]\s*:\s*['"]\/students['"]/,
    'Must not route non-childcare schools to /students',
  )
})

// 2. Attendance Timeclock UI on Future Dates
test('attendance client on future dates disables roll call and mark all present, showing warning banner and note buttons', () => {
  const today = '2026-11-20'
  const futureDate = '2026-11-25'

  const html = renderAttendance({
    today,
    initialDate: futureDate,
  })

  // Banner warning
  assert.match(
    html,
    /Attendance cannot be recorded for future dates\. Only notes may be added in advance\./,
    'Future date banner must be displayed',
  )

  // Mark All Present must NOT be shown
  assert.doesNotMatch(html, /Mark All Present/)

  // Roll call status buttons (Present, Tardy, Absent, Excused) must NOT be shown in the roster
  assert.doesNotMatch(html, />\s*Present\s*<\/button>/)
  assert.doesNotMatch(html, />\s*Tardy\s*<\/button>/)
  assert.doesNotMatch(html, />\s*Absent\s*<\/button>/)
  assert.doesNotMatch(html, />\s*Excused\s*<\/button>/)

  // Add Note buttons must be present for future notes
  assert.match(html, />\s*Add note\s*<\/button>/)
})

test('attendance client on future dates with existing advance note shows Edit note and displays the note', () => {
  const today = '2026-11-20'
  const futureDate = '2026-11-25'

  const html = renderAttendance({
    today,
    initialDate: futureDate,
    initialAttendance: [
      {
        student_id: 'student-1',
        school_id: 'school-1',
        date: futureDate,
        status: null,
        notes: 'Family trip to Montreal',
      },
    ],
  })

  assert.match(html, /Family trip to Montreal/)
  assert.match(html, />\s*Edit note\s*<\/button>/)
  assert.match(html, /Unrecorded/)
})

// 3. API Disallows Marking Status for Future Dates
test('POST /api/attendance rejects status marking for future dates with 400', async () => {
  const { post, rows } = setupAttendancePost()
  const today = timeclock.schoolToday('America/Toronto')
  // Calculate a date guaranteed to be in the future
  const [y, m, d] = today.split('-').map(Number)
  const futureDate = new Date(Date.UTC(y, m - 1, d + 5)).toISOString().slice(0, 10)

  for (const status of ['present', 'absent', 'late', 'tardy', 'excused']) {
    const res = await post({
      student_id: 'student-1',
      date: futureDate,
      status,
    })
    assert.equal(res.status, 400, `Expected 400 when setting status=${status} on future date`)
    const data = await res.json()
    assert.equal(
      data.error,
      'Attendance cannot be recorded for future dates. Only notes may be added in advance.',
    )
  }

  assert.equal(rows.length, 0, 'No attendance rows should be written')
})

test('POST /api/attendance allows saving advance notes for future dates with status: null', async () => {
  const { post, rows } = setupAttendancePost()
  const today = timeclock.schoolToday('America/Toronto')
  const [y, m, d] = today.split('-').map(Number)
  const futureDate = new Date(Date.UTC(y, m - 1, d + 5)).toISOString().slice(0, 10)

  const res = await post({
    student_id: 'student-1',
    date: futureDate,
    notes: 'Pediatrician appointment at 10 AM',
  })

  assert.equal(res.status, 200, 'Saving future date note should succeed with 200')
  const data = await res.json()
  assert.ok(data.attendance)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].student_id, 'student-1')
  assert.equal(rows[0].date, futureDate)
  assert.equal(rows[0].status, null, 'Status must be saved as null for future note')
  assert.equal(rows[0].notes, 'Pediatrician appointment at 10 AM')
  assert.equal(rows[0].check_in_at ?? null, null)
})

test('POST /api/attendance rejects future date entry if note is empty', async () => {
  const { post, rows } = setupAttendancePost()
  const today = timeclock.schoolToday('America/Toronto')
  const [y, m, d] = today.split('-').map(Number)
  const futureDate = new Date(Date.UTC(y, m - 1, d + 5)).toISOString().slice(0, 10)

  const res = await post({
    student_id: 'student-1',
    date: futureDate,
    notes: '   ',
  })

  assert.equal(res.status, 400)
  const data = await res.json()
  assert.equal(
    data.error,
    'Attendance cannot be recorded for future dates. Only notes may be added in advance.',
  )
  assert.equal(rows.length, 0)
})

test('POST /api/attendance/check rejects check-in and check-out on future dates with 400', async () => {
  const { post, rows } = setupAttendanceCheckPost()
  const today = timeclock.schoolToday('America/Toronto')
  const [y, m, d] = today.split('-').map(Number)
  const futureDate = new Date(Date.UTC(y, m - 1, d + 5)).toISOString().slice(0, 10)

  const res = await post({
    student_id: 'student-1',
    date: futureDate,
    direction: 'in',
  })

  assert.equal(res.status, 400)
  const data = await res.json()
  assert.equal(
    data.error,
    'Attendance cannot be recorded for future dates. Only notes may be added in advance.',
  )
  assert.equal(rows.length, 0)
})
