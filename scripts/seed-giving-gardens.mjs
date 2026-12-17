#!/usr/bin/env node
// Giving Gardens of Indiana demo seed (staff clock in / clock out demo).
//
// Usage:
//   node scripts/seed-giving-gardens.mjs             dry run (default): prints the plan, no network
//   node scripts/seed-giving-gardens.mjs --apply     create / refresh everything (idempotent)
//   node scripts/seed-giving-gardens.mjs --remove    delete ONLY this school's data and the demo auth users it created
//
// Safety: every id is a deterministic uuid (prefix `giving-gardens-seed/v1/`), only `.demo` emails are used,
// auth users carry app_metadata.giving_gardens_seed = true and are never touched without it, and no other
// school or user is read for modification. No email is sent by anything here.

import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const SCHOOL_NAME = 'Giving Gardens of Indiana'
const TIME_ZONE = 'America/Indiana/Indianapolis'
const PASSWORD = 'DoodleDemo2026!'
const SEED_MARKER = 'giving_gardens_seed'
const HISTORY_DAYS = 14
const ONBOARDING_DONE_AT = '2026-11-24T00:00:00.000Z'

function loadEnv(path) {
  const out = {}
  let text
  try { text = readFileSync(path, 'utf8') } catch { return out }
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line)
    if (!m || line.trim().startsWith('#')) continue
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return out
}

export function stableId(key) {
  const h = createHash('sha1').update(`giving-gardens-seed/v1/${key}`).digest()
  h[6] = (h[6] & 0x0f) | 0x50
  h[8] = (h[8] & 0x3f) | 0x80
  const x = h.subarray(0, 16).toString('hex')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`
}
const hashN = (s) => createHash('sha1').update(String(s)).digest().readUInt32BE(0)

// ---------------------------------------------------------------------------
// Date helpers (school-local wall clock to UTC, same approach as the app)
// ---------------------------------------------------------------------------

const MS_DAY = 86_400_000
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * MS_DAY).toISOString().slice(0, 10)
const dowOf = (d) => new Date(`${d}T00:00:00Z`).getUTCDay() // 0 Sun .. 6 Sat

function localParts(iso, tz) {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const g = (k) => p.find((x) => x.type === k)?.value
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour')}:${g('minute')}` }
}
const todayIn = (tz, now) => localParts(now.toISOString(), tz).date

function zonedIso(input, zone) {
  let guess = Date.parse(`${input}Z`)
  for (let i = 0; i < 4; i++) {
    const r = localParts(new Date(guess).toISOString(), zone)
    const delta = Date.parse(`${input}Z`) - Date.parse(`${r.date}T${r.time}Z`)
    if (!delta) return new Date(guess).toISOString()
    guess += delta
  }
  throw new Error(`Local time ${input} does not exist in ${zone}`)
}
const hhmm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
const at = (date, mins) => zonedIso(`${date}T${hhmm(mins)}`, TIME_ZONE)

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

const DOMAIN = 'givinggardens.demo'
export const ACCOUNTS = [
  { key: 'admin', email: `admin@${DOMAIN}`, name: 'Dana Whitfield', role: 'operator', label: 'School admin / operator' },
  { key: 'teacher1', email: `teacher1@${DOMAIN}`, name: 'Maria Alvarez', role: 'teacher_guide', label: 'Teacher (live clock-in demo account)' },
  { key: 'teacher2', email: `teacher2@${DOMAIN}`, name: 'James Okoye', role: 'teacher_guide', label: 'Teacher (has a missing clock-out to fix)' },
  { key: 'teacher3', email: `teacher3@${DOMAIN}`, name: 'Priya Raman', role: 'teacher_guide', label: 'Teacher (has an edited entry)' },
  { key: 'parent1', email: `parent1@${DOMAIN}`, name: 'Kayla Brandt', role: 'parent', label: 'Parent, Brandt family' },
  { key: 'parent2', email: `parent2@${DOMAIN}`, name: 'Marcus Hollis', role: 'parent', label: 'Parent, Hollis family' },
  { key: 'parent3', email: `parent3@${DOMAIN}`, name: 'Sarah Kowalski', role: 'parent', label: 'Parent, Kowalski family' },
  { key: 'parent4', email: `parent4@${DOMAIN}`, name: 'Tom Fischer', role: 'parent', label: 'Parent, Fischer family' },
]
const acct = (key) => ACCOUNTS.find((a) => a.key === key)

const IDS = {
  school: stableId('school'),
  staff: Object.fromEntries(['teacher1', 'teacher2', 'teacher3'].map((k) => [k, stableId(`staff:${k}`)])),
}

const TEACHERS = [
  { key: 'teacher1', rate: 28.5, prep: 24, meeting: 24, aoid: 'GGDEMO000001', empId: 'GG-1001', startMin: 7 * 60 + 45, endMin: 15 * 60 + 40, fridays: true },
  { key: 'teacher2', rate: 26, prep: 22, meeting: 22, aoid: 'GGDEMO000002', empId: 'GG-1002', startMin: 8 * 60, endMin: 16 * 60, fridays: true },
  { key: 'teacher3', rate: 31, prep: 26, meeting: 26, aoid: 'GGDEMO000003', empId: 'GG-1003', startMin: 8 * 60 + 15, endMin: 15 * 60 + 30, fridays: false },
]

const GRADES = [
  { key: 'k', name: 'Kindergarten' }, { key: 'g1', name: 'Grade 1' }, { key: 'g2', name: 'Grade 2' },
  { key: 'g3', name: 'Grade 3' }, { key: 'g4', name: 'Grade 4' }, { key: 'g5', name: 'Grade 5' },
].map((g, i) => ({ ...g, id: stableId(`grade:${g.key}`), sort_order: i + 1 }))

const FAMILIES = [
  { key: 'brandt', name: 'Brandt Family', parent: 'parent1' },
  { key: 'hollis', name: 'Hollis Family', parent: 'parent2' },
  { key: 'kowalski', name: 'Kowalski Family', parent: 'parent3' },
  { key: 'fischer', name: 'Fischer Family', parent: 'parent4' },
].map((f) => ({ ...f, id: stableId(`family:${f.key}`) }))

const STUDENTS = [
  { key: 'owen', first: 'Owen', last: 'Brandt', grade: 'k', family: 'brandt', dob: '2021-04-12', cls: 'sycamore' },
  { key: 'lila', first: 'Lila', last: 'Brandt', grade: 'g2', family: 'brandt', dob: '2019-09-03', cls: 'cardinal' },
  { key: 'jaylen', first: 'Jaylen', last: 'Hollis', grade: 'g3', family: 'hollis', dob: '2018-06-21', cls: 'cardinal' },
  { key: 'nora', first: 'Nora', last: 'Kowalski', grade: 'g1', family: 'kowalski', dob: '2020-01-30', cls: 'sycamore' },
  { key: 'henry', first: 'Henry', last: 'Kowalski', grade: 'g4', family: 'kowalski', dob: '2017-11-08', cls: 'explorers' },
  { key: 'violet', first: 'Violet', last: 'Fischer', grade: 'g5', family: 'fischer', dob: '2016-07-17', cls: 'explorers' },
].map((s) => ({ ...s, id: stableId(`student:${s.key}`) }))

const CLASSES = [
  { key: 'sycamore', name: 'Sycamore Room (K-1)', gradeNotes: 'Kindergarten and Grade 1', guide: 'teacher1' },
  { key: 'cardinal', name: 'Cardinal Room (Grades 2-3)', gradeNotes: 'Grades 2 and 3', guide: 'teacher2' },
  { key: 'explorers', name: 'Hoosier Explorers (Grades 4-5)', gradeNotes: 'Grades 4 and 5', guide: 'teacher3' },
].map((c) => ({ ...c, id: stableId(`class:${c.key}`) }))

const MODULE_VISIBILITY = {
  portfolios: false,
  curriculum: false,
  gradebook: false,
  daily_care: false,
  health_safety: true,
  attendance: false,
  scheduling: false,
  billing: true,
  vouchers_esa: true,
  feed: true,
  communication: true,
  forms: false,
  admissions: false,
  enrolment: false,
  school_model: 'microschool',
  onboarding_completed_at: ONBOARDING_DONE_AT,

  // Learning & Studios disabled
  'classes.rosters_cohorts': false,
  'scheduling.daily_sessions': false,
  'scheduling.recurring_series': false,
  'scheduling.timetables_routines': false,
  'scheduling.recurring_rooms': false,
  'curriculum.activity_library': false,
  'curriculum.weekly_themes': false,
  'curriculum.whiteboard_studio': false,
  'curriculum.assignments': false,
  'curriculum.parent_education': false,
  'attendance.student_roster': false,
  'attendance.daily_roster': false,
  'attendance.kiosk_mode': false,
  'portfolios.living_portfolios': false,
  'portfolios.narrative_reports': false,
  'portfolios.milestones_evidence': false,
  'gradebook.academic_grading': false,
  'gradebook.report_cards': false,

  // Students & Admissions disabled
  'students.directory': false,
  'students.family_linking': false,
  'enrolment.inquiry_waitlist': false,
  'enrolment.offers_contracts': false,
  'admissions.inquiries_waitlist': false,
  'admissions.registration_contracts': false,
  'forms.builder_templates': false,
  'forms.sharing_distribution': false,
  'forms.responses_reminders': false,

  // Campus Management, Communication, Finance, Administration enabled
  'multi_program.programs_catalog': true,
  'multi_program.cohort_scoping': true,
  'multi_program.program_applications': true,
  'multi_program.dropin_guest_checkout': true,
  'multi_program.caregiver_attendance': true,
  'multi_program.camp_deposits': true,
  'multi_program.work_trade_credits': true,
  'communication.direct_messaging': true,
  'communication.broadcast_alerts': true,
  'newsletters.block_editor': true,
  'newsletters.distribution': true,
  'staff.directory_roles': true,
  'staff.timeclock_timesheets': true,
  'payroll.wages_compensation': true,
  'payroll.external_export': true,
  'billing.tuition_invoicing': true,
  'billing.online_payments': true,
  'billing.tuition_plans': true,
  'billing.receipts_ledger': true,
  'settings.branding_terminology': true,
  'roles.access_control': true,
}

// ---------------------------------------------------------------------------
// Plan (pure; depends only on `now`)
// ---------------------------------------------------------------------------

/** Past weekdays (school-local) covering the last HISTORY_DAYS days, excluding today. */
function pastSchoolDays(today) {
  const days = []
  for (let n = HISTORY_DAYS; n >= 1; n--) {
    const d = addDays(today, -n)
    const dow = dowOf(d)
    if (dow >= 1 && dow <= 5) days.push(d)
  }
  return days
}

export function buildPlan(now = new Date()) {
  const today = todayIn(TIME_ZONE, now)
  const days = pastSchoolDays(today)
  const lastDay = days[days.length - 1]
  const adminId = '__admin_user_id__' // resolved at apply time
  const entries = []
  const attendance = []

  const push = (staffKey, date, inMin, outMin, extra = {}) => {
    entries.push({
      id: stableId(`time:${staffKey}:${date}:${inMin}`),
      staffKey, date,
      clock_in_at: at(date, inMin),
      clock_out_at: outMin == null ? null : at(date, outMin),
      note: null, edited: false, ...extra,
    })
  }

  for (const t of TEACHERS) {
    for (const date of days) {
      if (dowOf(date) === 5 && !t.fridays) continue
      const h = hashN(`${t.key}:${date}`)
      const inMin = t.startMin + (h % 17) - 8
      const outMin = t.endMin + ((h >> 5) % 21) - 8
      const key = `${t.key}:${date}`
      // Special cases for the walkthrough
      if (t.key === 'teacher2' && date === lastDay) {
        push(t.key, date, inMin, null, { note: 'Forgot to tap out (demo: admin fixes this on Timesheets).' })
        continue
      }
      if (t.key === 'teacher3' && date === days[days.length - 4]) {
        push(t.key, date, inMin, 15 * 60 + 35, { edited: true, note: 'Forgot to clock out. Corrected to 3:35 PM by office.' })
        continue
      }
      if (t.key === 'teacher1' && date === days[Math.floor(days.length / 2)]) {
        push(t.key, date, 7 * 60 + 30, 17 * 60 + 10, { note: 'Field trip: Children\'s Museum of Indianapolis.' })
        continue
      }
      if (hashN(key) % 3 === 0) {
        // Split shift with a lunch break (two entries)
        const lunchOut = 11 * 60 + 50 + (h % 15)
        const lunchIn = lunchOut + 35 + ((h >> 3) % 15)
        push(t.key, date, inMin, lunchOut)
        push(t.key, date, lunchIn, outMin)
      } else {
        push(t.key, date, inMin, outMin)
      }
    }
  }

  // Student attendance for the same days
  for (const s of STUDENTS) {
    for (const date of days) {
      const h = hashN(`att:${s.key}:${date}`)
      const roll = h % 20
      const base = { id: stableId(`att:${s.key}:${date}`), student_id: s.id, date, notes: null }
      if (roll === 0) attendance.push({ ...base, status: 'absent', check_in_at: null, check_out_at: null, notes: 'Sick day' })
      else if (roll === 1) attendance.push({ ...base, status: 'excused', check_in_at: null, check_out_at: null, notes: 'Family appointment' })
      else {
        const late = roll <= 3
        const inMin = late ? 8 * 60 + 25 + (h % 20) : 8 * 60 + 5 + ((h >> 4) % 20)
        const outMin = 15 * 60 + 10 + ((h >> 8) % 25)
        attendance.push({ ...base, status: late ? 'late' : 'present', check_in_at: at(date, inMin), check_out_at: at(date, outMin) })
      }
    }
  }

  const counts = {
    accounts: ACCOUNTS.length, staff: TEACHERS.length, compensation: TEACHERS.length, grades: GRADES.length,
    families: FAMILIES.length, students: STUDENTS.length, classes: CLASSES.length,
    timeEntries: entries.length, openEntries: entries.filter((e) => !e.clock_out_at).length,
    editedEntries: entries.filter((e) => e.edited).length, attendance: attendance.length, days: days.length,
  }
  return { today, days, entries, attendance, counts, adminId }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const describe = (e) => [e?.code, e?.message].filter(Boolean).join(' ') || 'unknown error'
const chunk = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))

async function upsert(admin, table, rows, log, onConflict = 'id') {
  const list = Array.isArray(rows) ? rows : [rows]
  if (!list.length) return
  for (const part of chunk(list, 200)) {
    const { error } = await admin.from(table).upsert(part, { onConflict })
    if (error) throw new Error(`${table}: ${describe(error)}`)
  }
  log(`  ${table}: ${list.length}`)
}

function hostOf(url) {
  try { return new URL(url).host } catch { return '(unknown)' }
}

async function listSeedUsers(admin) {
  const wanted = new Map(ACCOUNTS.map((a) => [a.email, a.key]))
  const found = {}
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new Error(`Could not list auth users: ${describe(error)}`)
    for (const u of data?.users ?? []) {
      const key = wanted.get(String(u.email ?? '').toLowerCase())
      if (key) found[key] = u
    }
    if ((data?.users ?? []).length < 200) break
  }
  return found
}

function makeAdmin(env) {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = env
  if (!url || !key) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local')
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

async function doApply(env, log) {
  const admin = makeAdmin(env)
  log(`Target Supabase project: ${hostOf(env.NEXT_PUBLIC_SUPABASE_URL)}`)

  // Refuse to collide with a school that is not ours.
  const { data: sameName, error: nameErr } = await admin.from('schools').select('id').eq('name', SCHOOL_NAME)
  if (nameErr) throw new Error(`schools: ${describe(nameErr)}`)
  if ((sameName ?? []).some((s) => s.id !== IDS.school)) {
    log(`Refusing to continue: a different school named "${SCHOOL_NAME}" already exists.`)
    return 1
  }

  // 1. Auth users
  log('Ensuring demo auth users...')
  const existing = await listSeedUsers(admin)
  const userIds = {}
  for (const a of ACCOUNTS) {
    const app_metadata = { [SEED_MARKER]: true, role: a.role }
    const user_metadata = { full_name: a.name, role: a.role }
    const found = existing[a.key]
    if (found) {
      if (!found.app_metadata?.[SEED_MARKER]) throw new Error(`${a.email} already exists but was not created by this script. Refusing to touch it.`)
      const { error } = await admin.auth.admin.updateUserById(found.id, { password: PASSWORD, email_confirm: true, app_metadata, user_metadata })
      if (error) throw new Error(`Could not update ${a.email}: ${describe(error)}`)
      userIds[a.key] = found.id
      log(`  ${a.email}: existing, password reset`)
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email: a.email, password: PASSWORD, email_confirm: true, app_metadata, user_metadata })
      if (error || !data?.user) throw new Error(`Could not create ${a.email}: ${describe(error)}`)
      userIds[a.key] = data.user.id
      log(`  ${a.email}: created`)
    }
  }
  const adminId = userIds.admin
  const plan = buildPlan()

  // 2. School
  log('Creating school...')
  await upsert(admin, 'schools', {
    id: IDS.school, name: SCHOOL_NAME,
    philosophy: 'Nurturing, garden-rooted learning for Indiana families.',
    operator_id: adminId, time_zone: TIME_ZONE, currency: 'USD', monthly_fee: 650,
    recurring_enabled: false, invoice_reminders: false, invoice_generation_day: 1,
    contact_email: `office@${DOMAIN}`, module_visibility: MODULE_VISIBILITY, setup_class_count: CLASSES.length,
  }, log)
  await upsert(admin, 'school_operators', {
    id: stableId('operator:admin'), school_id: IDS.school, user_id: adminId, email: acct('admin').email,
    name: acct('admin').name, role: 'operator', status: 'active',
  }, log)

  // 3. Grades, staff, compensation
  log('Creating grades, staff and pay profiles...')
  await upsert(admin, 'school_grades', GRADES.map((g) => ({ id: g.id, school_id: IDS.school, name: g.name, sort_order: g.sort_order, archived: false })), log)
  await upsert(admin, 'staff_members', TEACHERS.map((t) => ({
    id: IDS.staff[t.key], school_id: IDS.school, user_id: userIds[t.key], name: acct(t.key).name,
    email: acct(t.key).email, role: 'teacher_guide', status: 'active',
  })), log)
  // Payroll migrations may not be applied on every project; skip pay profiles (with a note) if the table is missing.
  const compRows = TEACHERS.map((t) => ({
    id: stableId(`comp:${t.key}`), school_id: IDS.school, staff_id: IDS.staff[t.key], hourly_rate: t.rate,
    prep_rate: t.prep, meeting_rate: t.meeting, overtime_rate: Math.round(t.rate * 1.5 * 100) / 100,
    adp_associate_oid: t.aoid, employee_id: t.empId, pay_type: 'hourly',
  }))
  try {
    await upsert(admin, 'staff_compensation_profiles', compRows, log, 'school_id,staff_id')
  } catch (err) {
    if (!/PGRST205|42P01/.test(err.message)) throw err
    log('  staff_compensation_profiles: table missing on this project (payroll migration not applied); skipped')
  }

  // 4. Families and students
  log('Creating families and students...')
  await upsert(admin, 'families', FAMILIES.map((f) => ({
    id: f.id, school_id: IDS.school, name: f.name, email: acct(f.parent).email, status: 'active', user_id: userIds[f.parent],
  })), log)
  const gradeOf = (k) => GRADES.find((g) => g.key === k)
  await upsert(admin, 'students', STUDENTS.map((s) => ({
    id: s.id, school_id: IDS.school, family_id: stableId(`family:${s.family}`),
    first_name: s.first, last_name: s.last, grade_level: gradeOf(s.grade).name, grade_id: gradeOf(s.grade).id,
    date_of_birth: s.dob, status: 'active', parent_email: acct(FAMILIES.find((f) => f.key === s.family).parent).email,
    admission_status: 'admitted', admitted_at: '2026-08-15T12:00:00.000Z',
  })), log)

  // 5. Classes (the class trigger needs the school owner, so insert as the admin user)
  log('Creating classes as the school admin...')
  const userClient = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { autoRefreshToken: false, persistSession: false } })
  const signIn = await userClient.auth.signInWithPassword({ email: acct('admin').email, password: PASSWORD })
  if (signIn.error) throw new Error(`Could not sign in as the demo admin: ${describe(signIn.error)}`)
  const { data: haveClasses, error: haveErr } = await admin.from('school_classes').select('id').eq('school_id', IDS.school)
  if (haveErr) throw new Error(`school_classes: ${describe(haveErr)}`)
  const haveIds = new Set((haveClasses ?? []).map((c) => c.id))
  let made = 0
  for (const c of CLASSES) {
    if (haveIds.has(c.id)) continue
    const { error } = await userClient.from('school_classes').insert({
      id: c.id, school_id: IDS.school, name: c.name, grouping: 'mixed_age', grade_notes: c.gradeNotes, archived: false,
      student_ids: STUDENTS.filter((s) => s.cls === c.key).map((s) => s.id), guide_ids: [IDS.staff[c.guide]], assignments: [],
    })
    if (error) throw new Error(`school_classes ${c.name}: ${describe(error)}`)
    made++
  }
  log(`  school_classes: ${made} created, ${CLASSES.length - made} already present`)

  // 6. Timeclock history (skip staff-days that already hold non-seed entries, e.g. live demo clock-ins)
  log('Creating timeclock history...')
  const seedIds = new Set(plan.entries.map((e) => e.id))
  const { data: live, error: liveErr } = await admin
    .from('staff_time_entries').select('id, staff_member_id, clock_in_at, clock_out_at').eq('school_id', IDS.school)
  if (liveErr) throw new Error(`staff_time_entries: ${describe(liveErr)}`)
  const foreign = (live ?? []).filter((e) => !seedIds.has(e.id))
  const foreignDays = new Set(foreign.map((e) => `${e.staff_member_id}:${localParts(e.clock_in_at, TIME_ZONE).date}`))
  const foreignOpen = new Set(foreign.filter((e) => !e.clock_out_at).map((e) => e.staff_member_id))
  const rows = plan.entries
    .filter((e) => !foreignDays.has(`${IDS.staff[e.staffKey]}:${e.date}`))
    .filter((e) => e.clock_out_at || !foreignOpen.has(IDS.staff[e.staffKey]))
    .map((e) => ({
      id: e.id, school_id: IDS.school, staff_member_id: IDS.staff[e.staffKey],
      clock_in_at: e.clock_in_at, clock_out_at: e.clock_out_at, note: e.note,
      edited_by: e.edited ? adminId : null, edited_at: e.edited ? at(addDays(e.date, 1), 8 * 60 + 5) : null,
    }))
  await upsert(admin, 'staff_time_entries', rows, log)

  // 7. Student attendance
  log('Creating student attendance...')
  await upsert(admin, 'attendance', plan.attendance.map((a) => {
    const teacherKey = CLASSES.find((c) => c.key === STUDENTS.find((s) => s.id === a.student_id).cls).guide
    return {
      student_id: a.student_id, school_id: IDS.school, date: a.date, status: a.status, notes: a.notes,
      check_in_at: a.check_in_at, check_out_at: a.check_out_at,
      check_in_by: a.check_in_at ? userIds[teacherKey] : null, check_out_by: a.check_out_at ? userIds[teacherKey] : null,
    }
  }), log, 'student_id,date')

  log('')
  log('Giving Gardens of Indiana seeded.')
  log(`  School ID: ${IDS.school}`)
  log(`  Password for all accounts: ${PASSWORD}`)
  for (const a of ACCOUNTS) log(`  ${a.email}  (${a.name}, ${a.label})`)
  return 0
}

// ---------------------------------------------------------------------------
// Remove
// ---------------------------------------------------------------------------

async function doRemove(env, log) {
  const admin = makeAdmin(env)
  log(`Target Supabase project: ${hostOf(env.NEXT_PUBLIC_SUPABASE_URL)}`)
  const { data: school, error } = await admin.from('schools').select('id').eq('id', IDS.school).maybeSingle()
  if (error) throw new Error(`schools: ${describe(error)}`)
  if (school) {
    const tables = [
      'staff_time_entries', 'staff_compensation_profiles', 'payroll_cycles', 'attendance',
      'school_class_history', 'school_classes', 'students', 'families', 'staff_members', 'school_grades',
      'school_operators', 'schools',
    ]
    for (const t of tables) {
      const col = t === 'schools' ? 'id' : 'school_id'
      const { error: delErr } = await admin.from(t).delete().eq(col, IDS.school)
      log(delErr ? `  ${t}: ${describe(delErr)} (may be expected)` : `  ${t}: deleted`)
    }
  } else log('School not found; skipping school data.')

  const users = await listSeedUsers(admin)
  for (const a of ACCOUNTS) {
    const u = users[a.key]
    if (!u) continue
    if (!u.app_metadata?.[SEED_MARKER]) { log(`  ${a.email}: not created by this script, left alone`); continue }
    const { error: userErr } = await admin.auth.admin.deleteUser(u.id)
    log(userErr ? `  ${a.email}: ${describe(userErr)}` : `  ${a.email}: deleted`)
  }
  log('Giving Gardens of Indiana removed.')
  return 0
}

// ---------------------------------------------------------------------------
// Dry run
// ---------------------------------------------------------------------------

export function dryRun(log, env = {}) {
  const plan = buildPlan()
  const c = plan.counts
  log('')
  log('DRY RUN: no network calls, nothing written.')
  log(`Target Supabase project: ${env.NEXT_PUBLIC_SUPABASE_URL ? hostOf(env.NEXT_PUBLIC_SUPABASE_URL) : '(NEXT_PUBLIC_SUPABASE_URL not set)'}`)
  log(`School:    "${SCHOOL_NAME}"  id=${IDS.school}`)
  log(`Timezone:  ${TIME_ZONE}  |  Currency: USD`)
  log(`Today (school time): ${plan.today}; history covers ${c.days} school days ${plan.days[0]} to ${plan.days[plan.days.length - 1]}`)
  log('')
  log('Would create:')
  log(`  auth users (${c.accounts}), all with password ${PASSWORD}:`)
  ACCOUNTS.forEach((a) => log(`    ${a.email}  ${a.name}  [${a.role}]`))
  log(`  staff_members:               ${c.staff}`)
  log(`  staff_compensation_profiles: ${c.compensation}`)
  log(`  school_grades:               ${c.grades}`)
  log(`  families:                    ${c.families}`)
  log(`  students:                    ${c.students}`)
  log(`  school_classes:              ${c.classes}`)
  log(`  staff_time_entries:          ${c.timeEntries} (${c.openEntries} missing clock-out, ${c.editedEntries} edited)`)
  log(`  attendance rows:             ${c.attendance}`)
  log('  modules: attendance, staff.timeclock_timesheets, payroll.wages_compensation enabled')
  log('')
  log('Run with --apply to seed, --remove to clean up.')
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const args = process.argv.slice(2)
  const mode = args.includes('--apply') ? 'apply' : args.includes('--remove') ? 'remove' : 'dry-run'
  const env = loadEnv(fileURLToPath(new URL('../apps/web/.env.local', import.meta.url)))
  const log = (msg) => console.log(msg)
  try {
    if (mode === 'dry-run') dryRun(log, env)
    else process.exit(mode === 'apply' ? await doApply(env, log) : await doRemove(env, log))
  } catch (err) {
    console.error(`\nFATAL: ${err.message}`)
    process.exit(1)
  }
}
