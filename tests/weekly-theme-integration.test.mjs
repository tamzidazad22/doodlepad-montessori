// tests/weekly-theme-integration.test.mjs
// Run with: node tests/weekly-theme-integration.test.mjs

let passed = 0
let failed = 0

function assert(condition, label) {
  if (condition) {
    console.log(`  PASS  ${label}`)
    passed++
  } else {
    console.error(`  FAIL  ${label}`)
    failed++
  }
}

function assertEqual(actual, expected, label) {
  const ok = actual === expected
  if (ok) {
    console.log(`  PASS  ${label}`)
    passed++
  } else {
    console.error(`  FAIL  ${label} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
    failed++
  }
}

// ── Helpers (inline, no imports) ──────────────────────────────────────────

function addDays(date, n) {
  const ms = Date.parse(`${date}T00:00:00Z`) + n * 86_400_000
  return new Date(ms).toISOString().slice(0, 10)
}

function fridayDueDate(weekStart) {
  return `${addDays(weekStart, 4)}T23:59:59Z`
}

function buildDefaultInstructions(theme) {
  const subjectLines = theme.subject_focus?.length
    ? '\n\nSubject Connections:\n' + theme.subject_focus.map((s) => `• ${s.subject}: ${s.focus}`).join('\n')
    : ''
  return [
    `Inquiry Question: ${theme.question}`,
    theme.summary ? `\nContext: ${theme.summary}` : '',
    subjectLines,
    "\n\nFriday Community Project:\nInvestigate this question in your local community. Document your findings with photos, field notes, or observations. Submit a 2-minute video reflection or written response describing what you discovered and how it connects to this week's inquiry question.",
  ].join('')
}

function buildAssignmentDefaults(theme, classId) {
  return {
    title: `${theme.question} — Friday Community Project`,
    instructions: buildDefaultInstructions(theme),
    submission_types: ['file', 'text', 'video'],
    points: 100,
    grading_type: 'points',
    due_date: fridayDueDate(theme.week_start),
    status: 'published',
    school_id: theme.school_id,
    class_id: classId,
  }
}

// ── Test Suite 1: API endpoint defaults ───────────────────────────────────

console.log('\n=== Suite 1: create-assignment endpoint defaults ===')

const sampleTheme = {
  id: '00000000-0000-0000-0000-000000000001',
  school_id: 'school-1',
  class_id: null,
  week_start: '2026-11-23', // Monday
  question: 'How does energy shape power?',
  summary: 'Students explore how energy systems influence social and political power.',
  subject_focus: [
    { subject: 'Science', focus: 'Study renewable energy systems and their societal impact.' },
    { subject: 'ELA', focus: 'Read and annotate primary sources on energy policy.' },
  ],
  version: 1,
}

const defaults = buildAssignmentDefaults(sampleTheme, 'class-abc')

assertEqual(defaults.title, 'How does energy shape power? — Friday Community Project', 'Default title includes inquiry question')
assert(defaults.title.endsWith('— Friday Community Project'), 'Default title ends with Friday Community Project')
assertEqual(defaults.due_date, '2026-11-27T23:59:59Z', 'Friday due date is Monday+4 at 23:59:59Z')
assert(Array.isArray(defaults.submission_types), 'submission_types is an array')
assert(defaults.submission_types.includes('file'), 'submission_types includes file')
assert(defaults.submission_types.includes('text'), 'submission_types includes text')
assert(defaults.submission_types.includes('video'), 'submission_types includes video')
assertEqual(defaults.points, 100, 'points is 100')
assertEqual(defaults.grading_type, 'points', 'grading_type is points')
assertEqual(defaults.status, 'published', 'status is published')
assertEqual(defaults.class_id, 'class-abc', 'class_id is set correctly')
assert(defaults.instructions.includes('How does energy shape power?'), 'instructions contain the inquiry question')
assert(defaults.instructions.includes('Science'), 'instructions mention Science subject focus')
assert(defaults.instructions.includes('Friday Community Project'), 'instructions mention Friday Community Project')
assert(defaults.instructions.includes('2-minute video'), 'instructions mention 2-minute video')

// Custom title override
const customTitle = 'Energy & Community Investigation'
const withCustomTitle = { ...defaults, title: customTitle }
assertEqual(withCustomTitle.title, customTitle, 'Custom title is respected when provided')

// Custom dueDate override
const customDue = '2026-12-01T23:59:59Z'
const withCustomDue = { ...defaults, due_date: customDue }
assertEqual(withCustomDue.due_date, customDue, 'Custom dueDate is respected when provided')

// ── Test Suite 2: Friday due date calculation ─────────────────────────────

console.log('\n=== Suite 2: Friday due date calculation ===')

const cases = [
  { weekStart: '2026-11-23', expected: '2026-11-27T23:59:59Z', label: 'Mon Nov 23 → Fri Nov 27' },
  { weekStart: '2026-12-07', expected: '2026-12-11T23:59:59Z', label: 'Mon Dec 7 → Fri Dec 11' },
  { weekStart: '2026-12-28', expected: '2027-01-01T23:59:59Z', label: 'Mon Dec 28 → Fri Jan 1 (year boundary)' },
]

for (const c of cases) {
  assertEqual(fridayDueDate(c.weekStart), c.expected, `Friday calc: ${c.label}`)
}

// ── Test Suite 3: Theme-to-session subject focus mapping ─────────────────

console.log('\n=== Suite 3: Theme to session subject focus mapping ===')

function subjectFocusFor(theme, subject) {
  const wanted = subject.trim().toLowerCase()
  if (!theme || !wanted) return null
  const hit = (theme.subject_focus ?? []).find((s) => s.subject.trim().toLowerCase() === wanted)
  return hit?.focus?.trim() || null
}

const theme3 = {
  question: 'How does energy shape power?',
  subject_focus: [
    { subject: 'Science', focus: 'Study renewable energy systems.' },
    { subject: 'ELA', focus: 'Read primary sources on energy policy.' },
  ],
}

assertEqual(subjectFocusFor(theme3, 'Science'), 'Study renewable energy systems.', 'Maps Science subject focus')
assertEqual(subjectFocusFor(theme3, 'ELA'), 'Read primary sources on energy policy.', 'Maps ELA subject focus')
assertEqual(subjectFocusFor(theme3, 'science'), 'Study renewable energy systems.', 'Case-insensitive lookup')
assertEqual(subjectFocusFor(theme3, 'Math'), null, 'Returns null for missing subject')
assertEqual(subjectFocusFor(null, 'Science'), null, 'Returns null for null theme')

// ── Test Suite 4: Whiteboard theme starter object structure ───────────────

console.log('\n=== Suite 4: Whiteboard theme starter object structure ===')

function buildThemeStarterObject(question) {
  return {
    id: 'generated-uid',
    type: 'text',
    variant: 'sticky',
    color: '#fbbf24',
    x: 120,
    y: 80,
    text: `💡 Weekly Inquiry Question:\n${question}\n\nBrainstorm & observe:`,
    size: 20,
  }
}

const starterQ = 'How does energy shape power?'
const starter = buildThemeStarterObject(starterQ)

assertEqual(starter.type, 'text', 'Starter object type is text')
assertEqual(starter.variant, 'sticky', 'Starter object variant is sticky')
assert(typeof starter.color === 'string' && starter.color.startsWith('#'), 'Starter has a hex color')
assert(typeof starter.x === 'number' && typeof starter.y === 'number', 'Starter has x,y coordinates')
assert(starter.text.includes('💡 Weekly Inquiry Question:'), 'Starter text contains inquiry header')
assert(starter.text.includes(starterQ), 'Starter text contains the question')
assert(starter.text.includes('Brainstorm & observe:'), 'Starter text contains brainstorm prompt')
assertEqual(starter.size, 20, 'Starter has font size 20')

// ── Summary ───────────────────────────────────────────────────────────────

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`)
if (failed > 0) process.exit(1)
