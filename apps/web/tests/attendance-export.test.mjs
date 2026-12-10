import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { loadTypescript } from './helpers/load-typescript.mjs'

// Live-database gate: these tests write to the REAL Supabase project, so they run
// only when RUN_LIVE_E2E=1 is set explicitly. Evaluated before any secrets load.
const LIVE = process.env.RUN_LIVE_E2E === '1'
const LIVE_SKIP = LIVE ? false : 'live database test: set RUN_LIVE_E2E=1 to run'

// Load .env.local if present (live runs only)
if (LIVE && fs.existsSync('.env.local')) {
  process.loadEnvFile('.env.local')
}

const at = loadTypescript(new URL('../src/lib/attendance-timeclock.ts', import.meta.url).pathname)
const grades = loadTypescript(new URL('../src/lib/grades.ts', import.meta.url).pathname)

class MockNextResponse {
  constructor(body, init) {
    this.body = body
    this.status = init?.status || 200
    this.headers = new Headers(init?.headers)
  }
  static json(body, init) {
    return new MockNextResponse(body, init)
  }
}

function createRouteHarness({
  user = { id: 'op-1', email: 'operator@doodlepad.test' },
  role = 'operator',
  schoolId = 'school-1',
  schoolTimeZone = 'America/New_York',
  schoolName = 'Acorn Academy',
  classes = [
    {
      id: 'class-1',
      name: 'Primary Montessori',
      student_ids: ['stud-1', 'stud-2'],
      school_id: 'school-1',
      archived: false,
    },
    {
      id: 'class-2',
      name: 'Elementary Upper',
      student_ids: ['stud-3'],
      school_id: 'school-1',
      archived: false,
    },
  ],
  students = [
    { id: 'stud-1', first_name: 'Maya', last_name: 'Lin', grade_level: 'K', school_id: 'school-1' },
    { id: 'stud-2', first_name: 'Leo', last_name: 'Vinci', grade_level: '1st', school_id: 'school-1' },
    { id: 'stud-3', first_name: 'Ada', last_name: 'Lovelace', grade_level: '5th', school_id: 'school-1' },
  ],
  attendance = [
    {
      id: 'att-1',
      school_id: 'school-1',
      student_id: 'stud-1',
      date: '2026-11-10',
      status: 'present',
      notes: 'On time and happy',
      check_in_at: '2026-11-10T13:00:00Z',
      check_out_at: '2026-11-10T20:00:00Z',
      students: { id: 'stud-1', first_name: 'Maya', last_name: 'Lin', grade_level: 'K' },
    },
    {
      id: 'att-2',
      school_id: 'school-1',
      student_id: 'stud-2',
      date: '2026-11-10',
      status: 'tardy',
      notes: 'Doctor appointment in morning',
      check_in_at: '2026-11-10T14:30:00Z',
      check_out_at: '2026-11-10T20:00:00Z',
      students: { id: 'stud-2', first_name: 'Leo', last_name: 'Vinci', grade_level: '1st' },
    },
    {
      id: 'att-3',
      school_id: 'school-1',
      student_id: 'stud-3',
      date: '2026-11-10',
      status: 'absent',
      notes: 'Family trip',
      check_in_at: null,
      check_out_at: null,
      students: { id: 'stud-3', first_name: 'Ada', last_name: 'Lovelace', grade_level: '5th' },
    },
  ],
  staffEntries = [
    {
      id: 'time-1',
      school_id: 'school-1',
      clock_in_at: '2026-11-10T13:00:00Z',
      clock_out_at: '2026-11-10T21:00:00Z',
      note: 'Morning arrival duty',
      edited_at: null,
      staff_members: { name: 'Sarah Connor', email: 'sarah@example.com', role: 'teacher_guide' },
    },
  ],
} = {}) {
  const adminClient = {
    from(tableName) {
      if (tableName === 'schools') {
        return {
          select() {
            return {
              eq(col, val) {
                return {
                  async maybeSingle() {
                    if (!schoolId) return { data: null, error: null }
                    if (col === 'id' && val === schoolId) {
                      return { data: { id: schoolId, time_zone: schoolTimeZone, name: schoolName }, error: null }
                    }
                    if (col === 'operator_id' && val === user?.id) {
                      return { data: { id: schoolId, time_zone: schoolTimeZone, name: schoolName }, error: null }
                    }
                    return { data: null, error: null }
                  },
                }
              },
            }
          },
        }
      }

      if (tableName === 'school_classes') {
        return {
          select() {
            return {
              eq(col1, val1) {
                return {
                  eq(col2, val2) {
                    const result = {
                      data: classes.filter((c) => {
                        const m1 = col1 === 'school_id' ? c.school_id === val1 : col1 === 'id' ? c.id === val1 : col1 === 'archived' ? c.archived === val1 : true
                        const m2 = col2 === 'school_id' ? c.school_id === val2 : col2 === 'id' ? c.id === val2 : col2 === 'archived' ? c.archived === val2 : true
                        return m1 && m2
                      }),
                      error: null,
                    }
                    return {
                      async maybeSingle() {
                        const match = classes.find((c) => {
                          const c1 = col1 === 'id' ? c.id === val1 : col1 === 'school_id' ? c.school_id === val1 : true
                          const c2 = col2 === 'id' ? c.id === val2 : col2 === 'school_id' ? c.school_id === val2 : true
                          return c1 && c2
                        })
                        return { data: match || null, error: null }
                      },
                      async order() {
                        return result
                      },
                      then(resolve, reject) {
                        return Promise.resolve(result).then(resolve, reject)
                      },
                    }
                  },
                }
              },
            }
          },
        }
      }

      if (tableName === 'attendance') {
        let filtered = [...attendance]

        const queryObj = {
          select() {
            return queryObj
          },
          eq(col, val) {
            filtered = filtered.filter((row) => row[col] === val)
            return queryObj
          },
          in(col, vals) {
            const set = new Set(vals)
            filtered = filtered.filter((row) => set.has(row[col]))
            return queryObj
          },
          gte(col, val) {
            filtered = filtered.filter((row) => row[col] >= val)
            return queryObj
          },
          lte(col, val) {
            filtered = filtered.filter((row) => row[col] <= val)
            return queryObj
          },
          limit() {
            return queryObj
          },
          order() {
            return Promise.resolve({ data: filtered, error: null })
          },
          then(resolve, reject) {
            return Promise.resolve({ data: filtered, error: null }).then(resolve, reject)
          },
        }
        return queryObj
      }

      if (tableName === 'students') {
        let filtered = [...students]
        const queryObj = {
          select() {
            return queryObj
          },
          eq(col, val) {
            filtered = filtered.filter((row) => row[col] === val)
            return queryObj
          },
          in(col, vals) {
            const set = new Set(vals)
            filtered = filtered.filter((row) => set.has(row[col]))
            return queryObj
          },
          limit() {
            return queryObj
          },
          then(resolve, reject) {
            return Promise.resolve({ data: filtered, error: null }).then(resolve, reject)
          },
        }
        return queryObj
      }

      if (tableName === 'staff_time_entries') {
        let filtered = [...staffEntries]
        const queryObj = {
          select() {
            return queryObj
          },
          eq(col, val) {
            filtered = filtered.filter((row) => row[col] === val)
            return queryObj
          },
          gte(col, val) {
            filtered = filtered.filter((row) => row[col] >= val)
            return queryObj
          },
          lt(col, val) {
            filtered = filtered.filter((row) => row[col] < val)
            return queryObj
          },
          lte(col, val) {
            filtered = filtered.filter((row) => row[col] <= val)
            return queryObj
          },
          order() {
            return queryObj
          },
          limit() {
            return queryObj
          },
          then(resolve, reject) {
            return Promise.resolve({ data: filtered, error: null }).then(resolve, reject)
          },
        }
        return queryObj
      }

      throw new Error(`Unexpected table ${tableName}`)
    },
  }

  const route = loadTypescript(new URL('../src/app/api/attendance/export/route.ts', import.meta.url).pathname, {
    'next/server': { NextRequest: Request, NextResponse: MockNextResponse },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          getUser: async () => ({ data: { user } }),
        },
      }),
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => adminClient,
    },
    '@/lib/auth/roles': {
      getUserRole: () => role,
      isOperatorRole: (r) => r === 'operator' || r === 'super_admin' || r === 'admin',
    },
    '@/lib/school-context': {
      getPrimarySchoolIdForUser: async () => schoolId,
    },
    '@/lib/attendance-timeclock': at,
    '@/lib/grades': grades,
  })

  return { route, adminClient }
}

test('GET /api/attendance/export: rejects unauthenticated requests with 401', async () => {
  const { route } = createRouteHarness({ user: null })
  const res = await route.GET(new Request('http://localhost/api/attendance/export'))
  assert.equal(res.status, 401)
  assert.equal(res.body.error, 'Unauthorized')
})

test('GET /api/attendance/export: rejects non-operator role with 403', async () => {
  const { route } = createRouteHarness({ role: 'parent' })
  const res = await route.GET(new Request('http://localhost/api/attendance/export'))
  assert.equal(res.status, 403)
  assert.match(res.body.error, /Only operators/)
})

test('GET /api/attendance/export: rejects invalid date formats with 400', async () => {
  const { route } = createRouteHarness()
  const res = await route.GET(new Request('http://localhost/api/attendance/export?from=invalid-date&to=2026-11-10'))
  assert.equal(res.status, 400)
  assert.match(res.body.error, /Invalid date range format/)
})

test('GET /api/attendance/export: exports all students with headers and Grade/Class column', async () => {
  const { route } = createRouteHarness()
  const res = await route.GET(new Request('http://localhost/api/attendance/export?from=2026-11-10&to=2026-11-10'))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('Content-Type'), 'text/csv; charset=utf-8')
  assert.equal(res.headers.get('Content-Disposition'), 'attachment; filename="attendance-report-2026-11-10-to-2026-11-10.csv"')

  const csv = res.body
  // Must include all required columns
  assert.match(csv, /Date,Student Name,Grade\/Class,Status,Check In,Check Out,Notes/)

  // Maya Lin in Kindergarten / Primary Montessori
  assert.match(csv, /2026-11-10,"Lin, Maya",Kindergarten \/ Primary Montessori,present,8:00 AM,3:00 PM,On time and happy/)

  // Leo Vinci in 1st grade / Primary Montessori
  assert.match(csv, /2026-11-10,"Vinci, Leo",1st grade \/ Primary Montessori,tardy,9:30 AM,3:00 PM,Doctor appointment in morning/)

  // Ada Lovelace in 5th grade / Elementary Upper
  assert.match(csv, /2026-11-10,"Lovelace, Ada",5th grade \/ Elementary Upper,absent,,,Family trip/)
})

test('GET /api/attendance/export: filters by classId (class-1)', async () => {
  const { route } = createRouteHarness()
  const res = await route.GET(
    new Request('http://localhost/api/attendance/export?from=2026-11-10&to=2026-11-10&classId=class-1'),
  )
  assert.equal(res.status, 200)
  const csv = res.body

  // Only class-1 students (Maya Lin and Leo Vinci)
  assert.match(csv, /"Lin, Maya"/)
  assert.match(csv, /"Vinci, Leo"/)
  // Ada Lovelace is in class-2, so must NOT appear
  assert.ok(!csv.includes('Lovelace, Ada'))
})

test('GET /api/attendance/export: filters by specific studentId (stud-1)', async () => {
  const { route } = createRouteHarness()
  const res = await route.GET(
    new Request('http://localhost/api/attendance/export?from=2026-11-10&to=2026-11-10&studentId=stud-1'),
  )
  assert.equal(res.status, 200)
  const csv = res.body

  assert.match(csv, /"Lin, Maya"/)
  assert.ok(!csv.includes('Vinci, Leo'))
  assert.ok(!csv.includes('Lovelace, Ada'))
})

test('GET /api/attendance/export: returns empty CSV rows when student is not in the specified class', async () => {
  const { route } = createRouteHarness()
  // Ada Lovelace is in class-2, but classId=class-1 is queried
  const res = await route.GET(
    new Request('http://localhost/api/attendance/export?from=2026-11-10&to=2026-11-10&classId=class-1&studentId=stud-3'),
  )
  assert.equal(res.status, 200)
  const csv = res.body.trim()
  const lines = csv.split('\r\n')
  // Headers present, 0 data rows
  assert.equal(lines.length, 1)
  assert.match(lines[0], /Date,Student Name,Grade\/Class,Status,Check In,Check Out,Notes/)
})

test('GET /api/attendance/export: builds the multi-day regulatory matrix with totals and daily summary', async () => {
  const { route } = createRouteHarness()
  const res = await route.GET(
    new Request('http://localhost/api/attendance/export?kind=students&format=matrix&from=2026-11-10&to=2026-11-11'),
  )

  assert.equal(res.status, 200)
  assert.equal(res.headers.get('Content-Type'), 'text/csv; charset=utf-8')
  assert.equal(
    res.headers.get('Content-Disposition'),
    'attachment; filename="attendance-regulatory-matrix-2026-11-10-to-2026-11-11.csv"',
  )

  const lines = res.body.split('\r\n')
  assert.equal(lines[0], 'Student Name,Grade / Class,2026-11-10,2026-11-11,Days Present,Days Absent,Total Hours')
  assert.equal(lines[1], '"Lin, Maya",Kindergarten / Primary Montessori,Present (8:00 AM - 3:00 PM),-,1,0,7.0')
  assert.equal(lines[2], '"Lovelace, Ada",5th grade / Elementary Upper,Absent,-,0,1,0.0')
  assert.equal(lines[3], '"Vinci, Leo",1st grade / Primary Montessori,Tardy (9:30 AM - 3:00 PM),-,1,0,5.5')
  assert.equal(lines[4], 'Daily Present Count,,2,0,,,')
})

test('GET /api/attendance/export: grid alias includes filtered students with no attendance records', async () => {
  const { route } = createRouteHarness({ attendance: [] })
  const res = await route.GET(
    new Request('http://localhost/api/attendance/export?format=grid&from=2026-11-10&to=2026-11-10&classId=class-1'),
  )

  assert.equal(res.status, 200)
  assert.match(res.body, /"Lin, Maya",Kindergarten \/ Primary Montessori,-,0,0,0\.0/)
  assert.match(res.body, /"Vinci, Leo",1st grade \/ Primary Montessori,-,0,0,0\.0/)
  assert.ok(!res.body.includes('Lovelace, Ada'))
  assert.match(res.body, /Daily Present Count,,0,,,/)
})

test('GET /api/attendance/export: rejects reversed and impossible matrix date ranges', async () => {
  const { route } = createRouteHarness()
  const reversed = await route.GET(
    new Request('http://localhost/api/attendance/export?format=matrix&from=2026-11-11&to=2026-11-10'),
  )
  const impossible = await route.GET(
    new Request('http://localhost/api/attendance/export?format=matrix&from=2026-02-30&to=2026-03-01'),
  )

  assert.equal(reversed.status, 400)
  assert.equal(impossible.status, 400)
  assert.match(reversed.body.error, /Invalid attendance matrix date range/)
})

test('GET /api/attendance/export: exports staff time entries when kind=staff', async () => {
  const { route } = createRouteHarness()
  const res = await route.GET(
    new Request('http://localhost/api/attendance/export?kind=staff&from=2026-11-10&to=2026-11-10'),
  )
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('Content-Disposition'), 'attachment; filename="staff-timeclock-2026-11-10-to-2026-11-10.csv"')
  assert.match(res.body, /Date,Staff Name,Role,Clock In,Clock Out,Duration \(Hours\),Note,Edited/)
  assert.match(res.body, /Sarah Connor/)
})

test('AttendanceTimeclockClient: UI contains format, range, class, and child filters in Export Modal', () => {
  const filePath = path.resolve('src/app/(dashboard)/attendance/AttendanceTimeclockClient.tsx')
  const content = fs.readFileSync(filePath, 'utf8')

  // Date range inputs and presets
  assert.ok(content.includes('id="attendance-export-from"'), 'Contains from date picker')
  assert.ok(content.includes('id="attendance-export-to"'), 'Contains to date picker')
  assert.ok(content.includes('Today'), 'Contains Today preset button')
  assert.ok(content.includes('This Month'), 'Contains This Month preset button')

  // Class and Child dropdowns
  assert.ok(content.includes('id="attendance-export-class"'), 'Contains Class selector dropdown')
  assert.ok(content.includes('All classes'), 'Contains All classes option')
  assert.ok(content.includes('id="attendance-export-student"'), 'Contains Student / Child selector dropdown')
  assert.ok(content.includes('All children'), 'Contains All children option')

  // Student export format
  assert.ok(content.includes("useState<'log' | 'matrix'>('log')"), 'Defaults student export to detailed log')
  assert.ok(content.includes('id="attendance-export-format"'), 'Contains Export Format selector')
  assert.ok(content.includes('Detailed Event Log (CSV)'), 'Contains detailed log option')
  assert.ok(content.includes('State Regulatory Attendance Grid (CSV)'), 'Contains regulatory matrix option')
  assert.ok(content.includes("params.set('format', 'matrix')"), 'Adds matrix format query parameter')

  // Download link generation with classId and studentId query params
  assert.ok(content.includes("params.set('classId', exportClassId)"), 'Sets classId in export query params')
  assert.ok(content.includes("params.set('studentId', exportStudentId)"), 'Sets studentId in export query params')
  assert.ok(content.includes('href={exportUrl}'), 'Binds exportUrl to download button')
})

test('Live Sage Montessori Test Data: Attendance export by range, class, and student', { skip: LIVE_SKIP }, async (t) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    t.skip('Skipping live Supabase test: missing environment variables')
    return
  }

  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
  const sageSchoolId = 'dbe2b722-28d9-4591-b948-93badc967287'

  // Fetch Sage Montessori Test school
  const { data: school, error: sErr } = await supabase.from('schools').select('*').eq('id', sageSchoolId).maybeSingle()
  assert.equal(sErr, null, 'Sage school query must succeed')
  if (!school) {
    t.skip('Sage Montessori Test school not found')
    return
  }

  // Fetch Sage classes and students
  const [{ data: classes }, { data: students }, { data: attRecords }] = await Promise.all([
    supabase.from('school_classes').select('*').eq('school_id', sageSchoolId),
    supabase.from('students').select('*').eq('school_id', sageSchoolId),
    supabase.from('attendance').select('*, students(first_name, last_name, grade_level)').eq('school_id', sageSchoolId),
  ])

  assert.ok(classes && classes.length > 0, 'Sage Montessori must have at least 1 class')
  assert.ok(students && students.length >= 2, 'Sage Montessori must have students')
  assert.ok(attRecords && attRecords.length >= 2, 'Sage Montessori must have attendance records')

  const targetClass = classes[0]
  const targetStudent = students[0]
  const attDate = attRecords[0].date

  // Wire up route with real Supabase admin client for Sage Montessori
  const route = loadTypescript(new URL('../src/app/api/attendance/export/route.ts', import.meta.url).pathname, {
    'next/server': { NextRequest: Request, NextResponse: MockNextResponse },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          getUser: async () => ({
            data: { user: { id: school.operator_id, email: 'operator@sagemontessori.test' } },
          }),
        },
      }),
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => supabase,
    },
    '@/lib/auth/roles': {
      getUserRole: () => 'operator',
      isOperatorRole: () => true,
    },
    '@/lib/school-context': {
      getPrimarySchoolIdForUser: async () => sageSchoolId,
    },
    '@/lib/attendance-timeclock': at,
    '@/lib/grades': grades,
  })

  // 1. Export all for Sage on attDate
  const allRes = await route.GET(new Request(`http://localhost/api/attendance/export?from=${attDate}&to=${attDate}`))
  assert.equal(allRes.status, 200)
  assert.equal(allRes.headers.get('Content-Disposition'), `attachment; filename="attendance-report-${attDate}-to-${attDate}.csv"`)
  const allCsv = allRes.body
  assert.match(allCsv, /Date,Student Name,Grade\/Class,Status,Check In,Check Out,Notes/)
  assert.match(allCsv, new RegExp(targetStudent.last_name))

  // 2. Export filtered by classId
  const classRes = await route.GET(
    new Request(`http://localhost/api/attendance/export?from=${attDate}&to=${attDate}&classId=${targetClass.id}`),
  )
  assert.equal(classRes.status, 200)
  assert.match(classRes.body, new RegExp(targetStudent.last_name))

  // 3. Export filtered by studentId
  const studentRes = await route.GET(
    new Request(`http://localhost/api/attendance/export?from=${attDate}&to=${attDate}&studentId=${targetStudent.id}`),
  )
  assert.equal(studentRes.status, 200)
  assert.match(studentRes.body, new RegExp(targetStudent.last_name))
  // The other student must not appear
  const otherStudent = students.find((s) => s.id !== targetStudent.id)
  if (otherStudent) {
    assert.ok(!studentRes.body.includes(otherStudent.last_name))
  }
})
