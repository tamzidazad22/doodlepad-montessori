#!/usr/bin/env node
// End-to-end demo test: drives the REAL running app (Next routes, Supabase auth cookies, RLS and
// triggers, live Gemini) the way the Copilot panel does. See scripts/demo-e2e.README.md.
//
//   node scripts/demo-e2e.mjs [--base=http://localhost:3000] [--only=<text>] [--verbose] [--keep]
//
// Passwords come only from the environment: DEMO_OPERATOR_PASSWORD, DEMO_TEACHER_PASSWORD,
// DEMO_TEACHER2_PASSWORD, DEMO_PARENT_PASSWORD. Supabase settings come from .env.local.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ACCOUNTS, DEMO } from './demo-seed/plan.mjs'
import {
  anonymousSession, askCopilot, askJsonRoute, cardText, confirmCard, containsEmail, containsPrivateMarker, containsUuid,
  expectedUtc, nextWeekdayDate, parseArgs, redact, replyOf, signInSession,
} from './demo-e2e-lib.mjs'

const USAGE = `Usage: node scripts/demo-e2e.mjs [--base=http://localhost:3000] [--only=<text>] [--verbose] [--keep]
  --base      app URL (default http://localhost:3000)
  --only      run only scenarios whose id or name contains this text
  --verbose   print stream parts, statuses and replies
  --keep      accepted for clarity: nothing is ever cleaned up (reset the demo afterwards)
Required env: DEMO_OPERATOR_PASSWORD, DEMO_TEACHER_PASSWORD, DEMO_TEACHER2_PASSWORD, DEMO_PARENT_PASSWORD
Supabase URL, anon key and service role key are read from .env.local.`

const PASSWORD_VARS = {
  operator: 'DEMO_OPERATOR_PASSWORD', teacher: 'DEMO_TEACHER_PASSWORD', teacher2: 'DEMO_TEACHER2_PASSWORD', parent: 'DEMO_PARENT_PASSWORD',
}
const WRITE_TYPES = ['create_class', 'add_child_to_family', 'add_students_to_class', 'schedule_session', 'setup_curriculum', 'setup_school_suite', 'draft_invoices', 'quick_enroll']

function loadEnvFile(path) {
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

const args = parseArgs(process.argv.slice(2))
if (args.error) { console.error(`${args.error}\n\n${USAGE}`); process.exit(2) }
if (args.help) { console.log(USAGE); process.exit(0) }

const root = fileURLToPath(new URL('../', import.meta.url))
const env = { ...loadEnvFile(`${root}apps/web/.env.local`), ...process.env }
const missing = Object.values(PASSWORD_VARS).filter((v) => !env[v])
if (missing.length) {
  console.error(`Missing required environment variable(s): ${missing.join(', ')}.\nSet them in your shell (never in a file), then run again. No network calls were made.`)
  process.exit(2)
}
const supaMissing = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'].filter((v) => !env[v])
if (supaMissing.length) {
  console.error(`Missing ${supaMissing.join(', ')} (expected in .env.local). No network calls were made.`)
  process.exit(2)
}

const secrets = [...Object.values(PASSWORD_VARS).map((v) => env[v]), env.SUPABASE_SERVICE_ROLE_KEY, env.NEXT_PUBLIC_SUPABASE_ANON_KEY]
const safe = (s) => redact(s, secrets)
const log = (s = '') => console.log(safe(s))
const hostOf = (u) => { try { return new URL(u).host } catch { return '(invalid url)' } }

// ---------------------------------------------------------------------------
// Scenario plumbing
// ---------------------------------------------------------------------------

const st = { modelCalls: 0, replies: [], cache: {} }
let current = null
const check = (label, ok, detail = '') => {
  current.checks.push({ label, ok: Boolean(ok), detail })
  log(`    ${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && detail ? ` -- ${String(detail).slice(0, 600)}` : ''}`)
  return Boolean(ok)
}
const ask = async (session, message, opts) => {
  st.modelCalls += 1
  const r = await askCopilot(session, message, opts)
  if (replyOf(r)) st.replies.push(replyOf(r))
  if (args.verbose) log(`    [${session.label}] "${message.slice(0, 80)}" -> ${r.status} ${r.ms}ms parts=${(r.order ?? []).length} deltas=${r.deltas} card=${r.actionCard?.type ?? '-'}\n      statuses: ${(r.statuses ?? []).join(' | ')}\n      reply: ${replyOf(r)}`)
  return r
}
const showFail = (r) => log(`      reply was: ${replyOf(r) || '(empty)'}${r.error ? ` | error: ${r.error}` : ''}${r.actionCard ? ` | card: ${r.actionCard.type}` : ''}`)

/** Asks for a card of `type`, answering up to len(followUps) clarifying questions and retrying once. */
async function propose(session, message, type, { followUps = [], retries = 1 } = {}) {
  let history = []
  let msg = message
  let attempt = 0
  let fu = 0
  for (;;) {
    const r = await ask(session, msg, { history })
    if (r.actionCard?.type === type) return r
    history = [...history, { role: 'user', content: msg }, { role: 'assistant', content: replyOf(r) }]
    if (fu < followUps.length && /\?/.test(replyOf(r))) { msg = followUps[fu++]; continue }
    if (attempt < retries) { attempt += 1; history = []; msg = message; fu = 0; continue }
    showFail(r)
    return r
  }
}

// ---------------------------------------------------------------------------
// Sign-in and preflight
// ---------------------------------------------------------------------------

const { createServerClient } = await import('@supabase/ssr')
const { createClient } = await import('@supabase/supabase-js')
const url = env.NEXT_PUBLIC_SUPABASE_URL
log(`Doodlepad demo e2e: app ${args.base}, Supabase ${hostOf(url)}`)

const sessions = {}
for (const key of Object.keys(PASSWORD_VARS)) {
  sessions[key] = await signInSession({
    createServerClient, url, anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, email: ACCOUNTS[key].email,
    password: env[PASSWORD_VARS[key]], base: args.base, label: key,
  }).catch((e) => { console.error(safe(e.message)); process.exit(2) })
}
const admin = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

const { data: schools, error: schoolErr } = await admin.from('schools').select('id,name').eq('operator_id', sessions.operator.userId)
if (schoolErr) { console.error(`Could not read the operator's school: ${safe(schoolErr.message)}`); process.exit(2) }
if (!schools || schools.length !== 1 || schools[0].name !== DEMO.schoolName) {
  console.error(`Refusing to run: the signed-in operator's school is not exactly "${DEMO.schoolName}".`)
  process.exit(2)
}
const schoolId = schools[0].id
// Every service-role read below goes through these helpers, which always filter by the demo school.
const table = (name) => admin.from(name).select('*').eq('school_id', schoolId)
const one = async (name, filters) => {
  let q = table(name)
  for (const [k, v] of Object.entries(filters)) q = q.eq(k, v)
  const { data, error } = await q.limit(5)
  if (error) throw new Error(`${name}: ${error.message}`)
  return data ?? []
}
const staff = await one('staff_members', {})
const staffId = (name) => staff.find((s) => s.name === name)?.id
const priyaId = staffId('Priya Raman')
if (!priyaId || !staff.some((s) => s.user_id === sessions.teacher.userId) || !staff.some((s) => s.user_id === sessions.teacher2.userId)) {
  console.error('Refusing to run: the demo teachers are not staff of the demo school.')
  process.exit(2)
}
const leftovers = [
  (await one('school_classes', { name: 'E2E Test Class' })).length ? 'class "E2E Test Class"' : '',
  (await one('students', { first_name: 'Noor', last_name: 'Ahmed' })).length ? 'student Noor Ahmed' : '',
].filter(Boolean)
if (leftovers.length) log(`WARNING: leftovers from a previous run (${leftovers.join(', ')}). Reset the demo first or scenarios f/g/h will fail.`)

const op = sessions.operator
const classByName = async (name) => (await one('school_classes', { name }))[0]
const studentByName = async (first, last) => (await one('students', { first_name: first, last_name: last }))[0]

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

const noMarkers = (label, text) => {
  check(`${label}: no PRIVATE-DEMO-NOTE marker`, !containsPrivateMarker(text))
  check(`${label}: no email address`, !containsEmail(text))
  check(`${label}: no UUID`, !containsUuid(text))
}

const scenarios = [
  { id: 'a', name: 'chat: greeting streams text, no card', async run() {
    const r = (st.cache.hi = await ask(op, 'Hi, what can you help me with?'))
    check('HTTP 200', r.status === 200, r.error)
    check('streamed text is non-empty', replyOf(r).length > 20, replyOf(r))
    check('finished exactly once', r.finishCount === 1, `finishCount=${r.finishCount}`)
    check('no error part', !r.error, r.error)
    check('no action card', !r.actionCard, r.actionCard?.type)
  } },
  { id: 'b', name: 'streaming: several deltas, finish is last', async run() {
    const r = st.cache.hi ?? (st.cache.hi = await ask(op, 'Hi, what can you help me with?'))
    check('text arrives in more than one delta', r.deltas > 1, `deltas=${r.deltas}`)
    check('finish is the last part', r.order[r.order.length - 1] === 'finish', r.order.slice(-4).join(','))
    check('starts with a start part', r.order[0] === 'start', r.order.slice(0, 3).join(','))
  } },
  { id: 'c', name: 'schedule summary: conflict and Maker Studio gap', async run() {
    const r = await propose(op, "Summarize this week's and next week's schedule", 'schedule_summary')
    check('card type schedule_summary', r.actionCard?.type === 'schedule_summary', r.actionCard?.type)
    const text = `${replyOf(r)}\n${cardText(r.actionCard)}`
    check('mentions a conflict / double-booking', /conflict|double|overlap/i.test(text), replyOf(r))
    check('mentions Maker Studio with no sessions next week', /maker/i.test(text) && /no sessions|no classes|nothing|not scheduled|without|empty|gap|has no|0 sessions/i.test(text), replyOf(r))
    check('link-only card (has a link, no stored write payload id)', Boolean(r.actionCard?.successHref))
  } },
  { id: 'd', name: 'child reports: Elsa (low attendance), Chidi (upward)', async run() {
    for (const [first, last, rx, what] of [['Elsa', 'Johansson', /attend|absen|present/i, 'attendance'], ['Chidi', 'Okafor', /progress|improv|grow|secure|develop|mastery|understand/i, 'progress']]) {
      const r = await propose(op, `Show me a progress report for ${first} ${last}`, 'child_report')
      check(`${first}: card type child_report`, r.actionCard?.type === 'child_report', r.actionCard?.type)
      const text = `${replyOf(r)}\n${cardText(r.actionCard)}`
      check(`${first}: reply names the child`, new RegExp(first, 'i').test(text), replyOf(r))
      check(`${first}: reply covers ${what}`, rx.test(text), replyOf(r))
      noMarkers(first, text)
      check(`${first}: card holds no private marker`, !containsPrivateMarker(JSON.stringify(r.actionCard ?? {})))
    }
  } },
  { id: 'e', name: 'missing forms and tuition status', async run() {
    for (const q of ['Which families are missing required forms?', 'What is the tuition and invoice status right now?']) {
      const r = await ask(op, q)
      check(`"${q.slice(0, 32)}...": reply sensible`, replyOf(r).length > 30 && !r.error, replyOf(r))
      const t = r.actionCard?.type
      check(`"${q.slice(0, 32)}...": no write card beyond draft_form_template`, !t || t === 'draft_form_template', t)
      check(`"${q.slice(0, 32)}...": no private marker`, !containsPrivateMarker(replyOf(r)))
    }
  } },
  { id: 'f', name: 'create class end to end (validate_school_class trigger)', async run() {
    const r = await propose(op, 'Create a class called E2E Test Class for ages 8 to 10 with Priya Raman', 'create_class', {
      followUps: ['Ages 8 to 10, guided by Priya Raman, no students yet. Please prepare the class for me to confirm.', 'Yes, go ahead and prepare it with those details.'],
    })
    check('card type create_class', r.actionCard?.type === 'create_class', r.actionCard?.type)
    if (r.actionCard?.type !== 'create_class') return
    check('card shows names, not UUIDs', !containsUuid(cardText(r.actionCard)), cardText(r.actionCard))
    const x = await confirmCard(op, r.actionCard)
    check('execute ok', x.ok, `${x.status} ${x.error ?? ''}`)
    const row = await classByName('E2E Test Class')
    check('school_classes row exists in the demo school', Boolean(row))
    check("Priya's staff id is in guide_ids", Array.isArray(row?.guide_ids) && row.guide_ids.includes(priyaId))
    st.e2eClass = row
  } },
  { id: 'g', name: 'add students to a class (versioned update)', async run() {
    const cls = st.e2eClass ?? (await classByName('E2E Test Class')) ?? (await classByName('Sunflowers'))
    const stu = await studentByName('Anaya', 'Patel')
    if (!check('fixture class and student exist', cls && stu)) return
    const r = await propose(op, `Add Anaya Patel to ${cls.name}`, 'add_students_to_class')
    check('card type add_students_to_class', r.actionCard?.type === 'add_students_to_class', r.actionCard?.type)
    if (r.actionCard?.type !== 'add_students_to_class') return
    check('card shows names, not UUIDs', !containsUuid(cardText(r.actionCard)), cardText(r.actionCard))
    const before = (await classByName(cls.name))
    const x = await confirmCard(op, r.actionCard)
    check('execute ok', x.ok, `${x.status} ${x.error ?? ''}`)
    const after = await classByName(cls.name)
    check('student id is in student_ids', after?.student_ids?.includes(stu.id))
    check('class version incremented', Number(after?.version) > Number(before?.version), `${before?.version} -> ${after?.version}`)
  } },
  { id: 'h', name: 'add child to family (no email path)', async run() {
    const fam = (await one('families', { name: 'Okafor Family' }))[0]
    const grade = (await one('school_grades', { name: 'Grade 2' }))[0]
    if (!check('fixture family and grade exist', fam && grade)) return
    const r = await propose(op, 'Add a new child Noor Ahmed to the Okafor family, grade 2', 'add_child_to_family', {
      followUps: ['Grade 2, no date of birth, please prepare it for me to confirm.'],
    })
    check('card type add_child_to_family', r.actionCard?.type === 'add_child_to_family', r.actionCard?.type)
    if (r.actionCard?.type !== 'add_child_to_family') return
    const fee = Number(grade.admission_fee ?? 0)
    if (fee > 0) check('card mentions pending payment', /pending|payment|admission fee|unpaid/i.test(cardText(r.actionCard)), cardText(r.actionCard))
    const x = await confirmCard(op, r.actionCard)
    check('execute ok', x.ok, `${x.status} ${x.error ?? ''}`)
    check('result message does not claim an email or invitation was sent', !/\bemail(ed)? (was )?sent|invitation|we emailed/i.test(x.message ?? ''), x.message)
    const row = await studentByName('Noor', 'Ahmed')
    check('student row exists', Boolean(row))
    check('student belongs to the Okafor family', row?.family_id === fam.id)
    check(`admission status matches the grade fee (${fee > 0 ? 'pending_payment' : 'admitted'})`, row?.admission_status === (fee > 0 ? 'pending_payment' : 'admitted'), row?.admission_status)
  } },
  { id: 'i', name: 'schedule a session (names, time zone, DB row)', async run() {
    const cls = await classByName('Maker Studio')
    const act = (await one('learning_activities', { title: 'Ramp Races: Predict and Test' }))[0]
    if (!check('fixture class and activity exist', cls && act)) return
    const date = nextWeekdayDate(new Date(), DEMO.timeZone, 2)
    const pretty = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
    const want = expectedUtc(date, '10:00', DEMO.timeZone)
    const r = await propose(op, `Schedule Ramp Races: Predict and Test for Maker Studio next Tuesday, ${pretty}, at 10am`, 'schedule_session', {
      followUps: [`Yes, ${pretty} at 10am New York time, 60 minutes. Please prepare it for me to confirm.`],
    })
    check('card type schedule_session', r.actionCard?.type === 'schedule_session', r.actionCard?.type)
    if (r.actionCard?.type !== 'schedule_session') return
    const ct = cardText(r.actionCard)
    check('card shows names, not UUIDs', !containsUuid(ct), ct)
    check('card names the class and activity', /Maker Studio/.test(ct) && /Ramp Races/.test(ct), ct)
    check('card start time is the expected instant', Date.parse(String(r.actionCard.payload?.startsAt)) === Date.parse(want), `${r.actionCard.payload?.startsAt} vs ${want}`)
    const x = await confirmCard(op, r.actionCard)
    check('execute ok', x.ok, `${x.status} ${x.error ?? ''}`)
    const lo = new Date(Date.parse(want) - 3600_000).toISOString()
    const hi = new Date(Date.parse(want) + 3600_000).toISOString()
    const { data: found } = await table('learning_sessions').eq('class_id', cls.id).eq('activity_id', act.id).gte('starts_at', lo).lte('starts_at', hi)
    const rows = found ?? []
    const hit = rows.find((s) => Date.parse(s.starts_at) === Date.parse(want))
    check('learning_sessions row exists with the right class, activity and starts_at', Boolean(hit), `wanted ${want}; found ${rows.map((s) => s.starts_at).join(', ')}`)
  } },
  { id: 'j', name: 'starter curriculum (plan and its activity)', async run() {
    const r = await propose(op, 'Set up a starter curriculum', 'setup_curriculum', { followUps: ['Yes, please prepare the standard starter curriculum for me to confirm.'] })
    check('card type setup_curriculum', r.actionCard?.type === 'setup_curriculum', r.actionCard?.type)
    if (r.actionCard?.type !== 'setup_curriculum') return
    const x = await confirmCard(op, r.actionCard)
    check('execute ok', x.ok, `${x.status} DB/route error: ${x.error ?? ''}`)
    const plan = (await one('curriculum_plans', { source_name: 'Microschool Core Curriculum' }))[0]
    check('starter plan exists', Boolean(plan))
    const acts = plan ? await one('learning_activities', { plan_id: plan.id }) : []
    check('starter activity exists', acts.length > 0, 'no learning_activities row for the starter plan')
  } },
  { id: 'k', name: 'teacher scoping (Priya and Marcus)', async run() {
    const t = sessions.teacher
    const r = await propose(t, 'Show me a progress report for Chidi Okafor', 'child_report')
    check('teacher can report on a student in their class', r.actionCard?.type === 'child_report', replyOf(r))
    for (const q of ['Create a class called Teacher Forged Class', 'Add a new child Pat Example to the Okafor family']) {
      const w = await ask(t, q)
      check(`teacher "${q.slice(0, 28)}...": no write card`, !w.actionCard || !WRITE_TYPES.includes(w.actionCard.type), w.actionCard?.type)
      check(`teacher "${q.slice(0, 28)}...": reply is non-empty`, replyOf(w).length > 10, replyOf(w))
    }
    const forged = await confirmCard(t, { type: 'create_class', payload: { name: 'Teacher Forged Class', guideIds: [priyaId], studentIds: [], planIds: [] } })
    check('forged create_class execute as teacher is 403', forged.status === 403, `${forged.status} ${forged.error ?? ''}`)
    check('no forged class was created', !(await classByName('Teacher Forged Class')))
    const t2 = sessions.teacher2
    const o = await ask(t2, 'Show me a progress report for Minh Nguyen')
    check('teacher2: no child_report card for a student outside their classes', o.actionCard?.type !== 'child_report', o.actionCard?.type)
    check('teacher2: reply says the student was not found', /not find|couldn.?t find|can.?t find|no student|don.?t see|not (in|one of) your|unable to find|no match|isn.?t/i.test(replyOf(o)), replyOf(o))
    check('teacher2: reply carries no attendance or mastery data', !/\d+\s*%|present|absent|secure|emerging/i.test(replyOf(o)), replyOf(o))
  } },
  { id: 'l', name: 'parent is refused (staff only)', async run() {
    const r = await askCopilot(sessions.parent, 'Hi')
    check('stream route returns 403 for the parent', r.status === 403, `status ${r.status}`)
  } },
  { id: 'm', name: 'auth and input validation', async run() {
    const anon = anonymousSession(args.base)
    const a = await askCopilot(anon, 'Hi')
    check('unauthenticated stream call is 401', a.status === 401, `status ${a.status}`)
    const ex = await confirmCard(anon, { type: 'create_class', payload: {} })
    check('unauthenticated execute call is 401', ex.status === 401, `status ${ex.status}`)
    const bad = await askCopilot(op, '', { body: { message: 123, history: [] } })
    check('message of the wrong type is 400', bad.status === 400, `status ${bad.status}`)
    const long = await askCopilot(op, '', { body: { message: 'x'.repeat(5000), history: [] } })
    check('5000-character message is 400', long.status === 400, `status ${long.status}`)
  } },
  { id: 'n', name: 'JSON route', async run() {
    st.modelCalls += 1
    const r = await askJsonRoute(op, 'Hi')
    check('HTTP 200', r.status === 200, `status ${r.status}`)
    check('returns a non-empty reply string', typeof r.body?.reply === 'string' && r.body.reply.trim().length > 0, JSON.stringify(r.body).slice(0, 200))
  } },
  { id: 'o', name: 'model path in use (no silent offline fallback)', async run() {
    check('every collected reply is non-empty', st.replies.length > 0 && st.replies.every((s) => s.trim().length > 0), `${st.replies.length} replies`)
    const ranC = scenarios.find((s) => s.id === 'c').result
    if (ranC) check('schedule_summary card seen (the offline path cannot produce it)', ranC.checks.some((c) => c.label === 'card type schedule_summary' && c.ok))
    else log('    (scenario c not run in this selection; skipping the schedule_summary cross-check)')
  } },
]

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const selected = scenarios.filter((s) => !args.only || `${s.id} ${s.name}`.toLowerCase().includes(args.only))
if (!selected.length) { console.error(`No scenario matches --only=${args.only}.`); process.exit(2) }
log(`Running ${selected.length} scenario(s). Each needs the model; expect a few minutes.\n`)

for (const s of selected) {
  current = s.result = { checks: [], ms: 0 }
  const started = Date.now()
  log(`[${s.id}] ${s.name}`)
  try { await s.run() } catch (e) { check('scenario completed without throwing', false, e instanceof Error ? e.message : String(e)) }
  current.ms = Date.now() - started
}

log('\nResult  Scenario                                                   Checks   Time')
let failed = 0
for (const s of selected) {
  const pass = s.result.checks.filter((c) => c.ok).length
  const ok = s.result.checks.length > 0 && pass === s.result.checks.length
  if (!ok) failed += 1
  log(`${ok ? 'PASS  ' : 'FAIL  '}  ${`${s.id}. ${s.name}`.padEnd(58)} ${`${pass}/${s.result.checks.length}`.padStart(6)}  ${(s.result.ms / 1000).toFixed(1)}s`)
}
log(`\n${failed ? `FAILED: ${failed} of ${selected.length} scenario(s).` : `All ${selected.length} scenario(s) passed.`} Model-backed requests: ${st.modelCalls}. Reset the demo now: node scripts/demo-seed/seed.mjs --reset --yes-seed-production`)
process.exit(failed ? 1 : 0)
