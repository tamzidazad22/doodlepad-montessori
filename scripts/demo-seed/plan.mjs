// Pure data generation for the Doodlepad demo school. No I/O, no network, no randomness other than a
// stable hash, so buildDemoPlan(now) is deterministic for a given `now` and easy to test.
//
// Everything here is FICTIONAL: invented names, `.test` email addresses (a reserved TLD that can
// never receive mail), no phone numbers, no street addresses.
import { createHash } from 'node:crypto'

export const DEMO = Object.freeze({
  schoolName: 'Sunflower Microschool (DEMO)',
  timeZone: 'America/New_York',
  currency: 'USD',
  monthlyFee: 900,
  admissionFee: 250,
  domain: 'doodlepad-demo.test',
  philosophy: 'Project-based, play-rich learning',
  contactEmail: 'office@doodlepad-demo.test',
})

/** The only auth users this script ever creates, reads for deletion, or changes. */
export const ACCOUNTS = Object.freeze({
  operator: { key: 'operator', email: 'demo-operator@doodlepad-demo.test', name: 'Demo Operator', role: null, label: 'Operator (owns the school)' },
  teacher: { key: 'teacher', email: 'demo-teacher@doodlepad-demo.test', name: 'Priya Raman', role: 'teacher_guide', label: 'Teacher / guide (main demo teacher)' },
  teacher2: { key: 'teacher2', email: 'demo-teacher2@doodlepad-demo.test', name: 'Marcus Bell', role: 'teacher_guide', label: 'Second guide' },
  parent: { key: 'parent', email: 'demo-parent@doodlepad-demo.test', name: 'Adaeze Okafor', role: 'parent', label: 'Parent (Okafor family portal)' },
})
export const ACCOUNT_KEYS = Object.keys(ACCOUNTS)

/** Marker kept in app_metadata so removal only ever deletes users this script made. */
export const DEMO_MARKER = 'demo_seed'

export const REPORT_PRIVATE_MARKER = 'PRIVATE-DEMO-NOTE'

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** Stable v5-style uuid from a key, so rows keep the same id across runs. */
export function demoId(key) {
  const h = createHash('sha1').update(`doodlepad-demo-seed/v1/${key}`).digest()
  h[6] = (h[6] & 0x0f) | 0x50
  h[8] = (h[8] & 0x3f) | 0x80
  const x = h.subarray(0, 16).toString('hex')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`
}
const hashN = (s) => createHash('sha1').update(String(s)).digest().readUInt32BE(0)

const MS_DAY = 86_400_000
const toMs = (d) => Date.parse(`${d}T00:00:00Z`)
export const addDays = (d, n) => new Date(toMs(d) + n * MS_DAY).toISOString().slice(0, 10)
export const mondayOf = (d) => addDays(d, -((new Date(toMs(d)).getUTCDay() + 6) % 7))

function localParts(iso, tz) {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const g = (k) => p.find((x) => x.type === k)?.value
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour')}:${g('minute')}` }
}
export const todayIn = (tz, now) => localParts(now.toISOString(), tz).date

/** Local wall-clock "YYYY-MM-DDTHH:MM" in `zone` to a UTC ISO string (same rule as the app). */
export function zonedIso(input, zone) {
  let guess = Date.parse(`${input}Z`)
  for (let i = 0; i < 4; i++) {
    const r = localParts(new Date(guess).toISOString(), zone)
    const delta = Date.parse(`${input}Z`) - Date.parse(`${r.date}T${r.time}Z`)
    if (!delta) return new Date(guess).toISOString()
    guess += delta
  }
  throw new Error(`Local time ${input} does not exist in ${zone}`)
}
const addMinutes = (iso, m) => new Date(Date.parse(iso) + m * 60_000).toISOString()
const monthName = (date) => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
const firstOfPrevMonth = (today) => {
  const [y, m] = today.split('-').map(Number)
  return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`
}

// ---------------------------------------------------------------------------
// Curriculum content
// ---------------------------------------------------------------------------

const PLANS = [
  {
    key: 'science', subject: 'Science', title: 'Inquiry Science',
    overview: 'Hands-on investigations where learners ask questions, test ideas and explain what they found.',
    goals: ['Asks testable questions', 'Makes careful, recorded observations', 'Explains findings using evidence'],
    units: [
      { title: 'Forces and Motion', acts: [
        ['Ramp Races: Predict and Test', 'Learners predict which surface slows a rolling car most, then test three ramps and record the times.', 'Ramps, toy cars, stopwatch, notebooks'],
        ['Friction Detectives', 'Compare how far a block slides on felt, sandpaper and wax paper, then discuss why.', 'Wooden blocks, assorted surfaces, rulers'],
        ['Build a Balloon Car', 'Design and test a balloon-powered car, then improve it after the first trial.', 'Balloons, straws, cardboard, tape'],
        ['Marble Run Engineering', 'Plan a marble run that takes at least ten seconds to finish and explain each design choice.', 'Cardboard tubes, tape, marbles, timers'],
      ] },
      { title: 'Living Systems', acts: [
        ['Garden Bed Census', 'Count and sketch what lives in one square foot of the school garden.', 'Hand lenses, clipboards, string squares'],
        ['Pollinator Watch', 'Observe flowers for ten minutes and tally visitors by type.', 'Tally sheets, field guides, timers'],
        ['Compost Jar Observations', 'Set up and observe a compost jar over several visits, noting changes with drawings.', 'Clear jars, soil, leaves, food scraps'],
        ['Food Web Yarn Game', 'Act out a food web with yarn and show what happens when one link disappears.', 'Yarn, role cards'],
      ] },
      { title: 'Matter and Materials', acts: [
        ['Kitchen Chemistry: Mix and Observe', 'Combine safe kitchen materials and record what changes and what does not.', 'Baking soda, vinegar, cups, goggles'],
        ['Sink or Float Lab', 'Predict, test and sort objects, then revise the rule when a surprise appears.', 'Water tub, assorted objects'],
        ['Crystal Growing Station', 'Start salt crystals and make daily observations.', 'Salt, warm water, string, jars'],
        ['Design a Waterproof Roof', 'Test materials to keep a small paper house dry and explain which worked best.', 'Paper houses, foil, cloth, plastic, spray bottles'],
      ] },
    ],
  },
  {
    key: 'literacy', subject: 'Literacy', title: 'Literacy Studio',
    overview: 'Reading, writing and speaking through stories, workshops and performance.',
    goals: ['Reads with expression and understanding', 'Writes clear, organized paragraphs', 'Shares ideas respectfully in discussion'],
    units: [
      { title: 'Story Detectives', acts: [
        ['Character Clue Hunt', 'Find three text clues that show what a character is like and share them in a circle.', 'Picture books, sticky notes'],
        ['Retell with Story Maps', 'Use a story map to retell the beginning, middle and end with key details.', 'Story map sheets, class read-aloud'],
        ['Predict and Check', 'Pause during a read-aloud to predict what happens next, then check the prediction.', 'Read-aloud book, prediction cards'],
        ['Readers Theater Rehearsal', 'Practice a short script, focusing on expression and pacing.', 'Scripts, highlighters'],
      ] },
      { title: "Writers' Workshop", acts: [
        ['Topic Sentence Warm-Up', 'Write three topic sentences about a favorite place and choose the strongest one.', 'Notebooks, mentor texts'],
        ['Paragraph Builders', 'Build a paragraph with a topic sentence, details and a closing sentence.', 'Paragraph frames, colored pencils'],
        ['Peer Conferences', 'Give a classmate one compliment and one suggestion using a feedback checklist.', 'Drafts, checklists'],
        ['Publishing Party Prep', 'Revise and illustrate a final draft for the class anthology.', 'Final-draft paper, art supplies'],
      ] },
      { title: 'Poetry and Performance', acts: [
        ['Sound Sleuths: Rhyme and Rhythm', 'Hunt for rhyme, rhythm and repetition in short poems.', 'Poem cards, highlighters'],
        ['Haiku in the Garden', 'Write a haiku after a quiet observation walk outside.', 'Clipboards, pencils'],
        ['Choral Reading', 'Perform a poem as a group, planning who reads which lines.', 'Poem copies'],
        ['Open Mic Friday', 'Share a favorite poem with the class and answer one question from the audience.', 'Stage corner, microphone prop'],
      ] },
    ],
  },
  {
    key: 'math', subject: 'Mathematics', title: 'Math in Action',
    overview: 'Real-world problems that build number sense, reasoning and measurement skills.',
    goals: ['Solves problems with number sense', 'Explains reasoning with models and words', 'Uses measurement and data in real situations'],
    units: [
      { title: 'Number Strategies', acts: [
        ['Number Talks: Friendly Numbers', 'Solve a mental math string and compare strategies out loud.', 'Whiteboards'],
        ['Place Value Market', 'Run a pretend market to practice making and exchanging tens and hundreds.', 'Play money, price tags'],
        ['Array Builders', 'Use arrays to model multiplication and explain how they match the number sentence.', 'Grid paper, counters'],
        ['Word Problem Workshop', 'Act out a word problem, draw it and write the equation.', 'Problem cards, whiteboards'],
      ] },
      { title: 'Fractions in the Kitchen', acts: [
        ['Pizza Fractions', 'Cut paper pizzas into equal parts and compare halves, fourths and eighths.', 'Paper circles, scissors'],
        ['Recipe Doubling', 'Double and halve a simple recipe and explain the new amounts.', 'Recipe cards, measuring cups'],
        ['Fraction Number Lines', 'Place fractions on a number line and justify each placement.', 'Number line strips'],
        ['Snack Bar Graphs', 'Collect snack votes, graph the data and describe what it shows.', 'Graph paper, markers'],
      ] },
      { title: 'Measure and Map', acts: [
        ['Schoolyard Measurement Trail', 'Measure objects around the yard in two units and compare.', 'Rulers, tape measures, clipboards'],
        ['Map the Classroom', 'Draw a scaled map of the classroom on grid paper.', 'Grid paper, rulers'],
        ['Perimeter Fence Design', 'Design a pen using exactly 24 feet of fence, then compare shapes.', 'String, grid paper'],
        ['Time and Schedules', 'Plan a field trip schedule and calculate elapsed time.', 'Clocks, schedule templates'],
      ] },
    ],
  },
]

const GRADES = [
  { key: 'k', name: 'Kindergarten' },
  { key: 'g1', name: 'Grade 1' },
  { key: 'g2', name: 'Grade 2' },
  { key: 'g3', name: 'Grade 3' },
  { key: 'g4', name: 'Grade 4' },
  { key: 'g5', name: 'Grade 5' },
  { key: 'g6', name: 'Grade 6' },
]

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

const FAMILIES = [
  { key: 'okafor', name: 'Okafor Family', email: ACCOUNTS.parent.email, parent: 'Adaeze Okafor', portal: true },
  { key: 'patel', name: 'Patel Family', email: 'family-patel@doodlepad-demo.test', parent: 'Rohan Patel' },
  { key: 'nguyen', name: 'Nguyen Family', email: 'family-nguyen@doodlepad-demo.test', parent: 'Thao Nguyen' },
  { key: 'hernandez', name: 'Hernandez Family', email: 'family-hernandez@doodlepad-demo.test', parent: 'Elena Hernandez' },
  { key: 'brookslee', name: 'Brooks-Lee Family', email: 'family-brookslee@doodlepad-demo.test', parent: 'Jordan Brooks-Lee', sliding: true },
  { key: 'haddad', name: 'Haddad Family', email: 'family-haddad@doodlepad-demo.test', parent: 'Samir Haddad' },
  { key: 'johansson', name: 'Johansson Family', email: 'family-johansson@doodlepad-demo.test', parent: 'Freja Johansson' },
  { key: 'mensah', name: 'Mensah Family', email: 'family-mensah@doodlepad-demo.test', parent: 'Akosua Mensah' },
]

// trend: up (visible improvement), high, mid, low (lower attendance), dip (some absences)
const STUDENTS = [
  { key: 'minh', first: 'Minh', last: 'Nguyen', grade: 'k', family: 'nguyen', cls: 'sunflowers', trend: 'mid', att: 'normal' },
  { key: 'chidi', first: 'Chidi', last: 'Okafor', grade: 'g1', family: 'okafor', cls: 'sunflowers', trend: 'up', att: 'normal' },
  { key: 'lucia', first: 'Lucia', last: 'Hernandez', grade: 'g1', family: 'hernandez', cls: 'sunflowers', trend: 'high', att: 'normal' },
  { key: 'elsa', first: 'Elsa', last: 'Johansson', grade: 'g1', family: 'johansson', cls: 'sunflowers', trend: 'low', att: 'low' },
  { key: 'anaya', first: 'Anaya', last: 'Patel', grade: 'g2', family: 'patel', cls: 'sunflowers', trend: 'high', att: 'normal' },
  { key: 'mateo', first: 'Mateo', last: 'Hernandez', grade: 'g3', family: 'hernandez', cls: 'maker', trend: 'up', att: 'normal' },
  { key: 'jonah', first: 'Jonah', last: 'Brooks-Lee', grade: 'g3', family: 'brookslee', cls: 'maker', trend: 'mid', att: 'normal' },
  { key: 'zara', first: 'Zara', last: 'Okafor', grade: 'g4', family: 'okafor', cls: 'maker', trend: 'high', att: 'normal' },
  { key: 'layla', first: 'Layla', last: 'Haddad', grade: 'g4', family: 'haddad', cls: 'maker', trend: 'low', att: 'low' },
  { key: 'omar', first: 'Omar', last: 'Haddad', grade: 'g2', family: 'haddad', cls: 'explorers', trend: 'up', att: 'normal' },
  { key: 'dev', first: 'Dev', last: 'Patel', grade: 'g5', family: 'patel', cls: 'explorers', trend: 'mid', att: 'dip' },
  { key: 'linh', first: 'Linh', last: 'Nguyen', grade: 'g5', family: 'nguyen', cls: 'explorers', trend: 'high', att: 'normal' },
  { key: 'sofia', first: 'Sofia', last: 'Brooks-Lee', grade: 'g6', family: 'brookslee', cls: 'explorers', trend: 'mid', att: 'normal' },
  // Admission fee not yet paid: not in a class, no tuition invoice, an admission invoice instead.
  { key: 'kofi', first: 'Kofi', last: 'Mensah', grade: 'k', family: 'mensah', cls: null, trend: 'mid', att: 'normal', pending: true },
]

const STAFF = [
  { key: 'priya', account: 'teacher' },
  { key: 'marcus', account: 'teacher2' },
]

const CLASSES = [
  { key: 'sunflowers', name: 'Sunflowers', grouping: 'mixed_age', gradeNotes: 'Kindergarten to Grade 2', guides: ['priya'], plans: ['literacy', 'math'], sessionGuides: ['priya'] },
  { key: 'maker', name: 'Maker Studio', grouping: 'mixed_age', gradeNotes: 'Grades 3 to 4', guides: ['priya', 'marcus'], plans: ['science', 'math'], sessionGuides: ['marcus'] },
  { key: 'explorers', name: 'Explorers', grouping: 'mixed_age', gradeNotes: 'Grades 2 to 6', guides: ['priya', 'marcus'], plans: ['science', 'literacy', 'math'], sessionGuides: ['priya', 'marcus'] },
]
const ROTATION = { sunflowers: ['literacy', 'math'], maker: ['science', 'math'], explorers: ['science', 'literacy', 'math'] }

// Weekly template, local times. dow 0 = Monday.
const SLOTS = [
  { cls: 'sunflowers', dow: 0, time: '09:00', mins: 60 },
  { cls: 'sunflowers', dow: 2, time: '09:00', mins: 60 },
  { cls: 'sunflowers', dow: 4, time: '09:30', mins: 60 },
  { cls: 'maker', dow: 1, time: '10:00', mins: 75 },
  { cls: 'maker', dow: 3, time: '10:00', mins: 75 },
  { cls: 'explorers', dow: 0, time: '13:00', mins: 60 },
  { cls: 'explorers', dow: 2, time: '13:00', mins: 60 },
  { cls: 'explorers', dow: 3, time: '13:30', mins: 60 },
]

const PRIVATE_NOTES = [
  `${REPORT_PRIVATE_MARKER}: settles best with a quiet start; sits near the window.`,
  `${REPORT_PRIVATE_MARKER}: pair with a patient partner for written work this week.`,
  `${REPORT_PRIVATE_MARKER}: check in about confidence before the next group share.`,
  `${REPORT_PRIVATE_MARKER}: family mentioned a rough morning; keep it light.`,
]
const FEEDBACK = [
  'You kept trying new ideas even when the first one did not work. Keep it up!',
  'Your explanation was clear and used a good example.',
  'Great teamwork today. You listened and built on your partner\'s idea.',
]
const familyUpdate = (first, title, n) =>
  [
    `${first} worked on "${title}" today and shared a clear idea with the group. Ask ${first} to explain it at home.`,
    `Today ${first} took on "${title}" with real focus. We saw careful thinking and a willingness to try again.`,
    `${first} did a thoughtful job with "${title}". A good question to ask at dinner: what surprised you today?`,
  ][n % 3]
const WORK_TEXT = [
  'I tried it two different ways and wrote down what happened each time.',
  'First I made a guess, then I tested it. My guess was almost right.',
  'I drew a picture to show my thinking and explained it to my partner.',
  'The hardest part was getting started, but then I figured out a pattern.',
]

// ---------------------------------------------------------------------------
// The plan
// ---------------------------------------------------------------------------

function observe(trend, p, h) {
  switch (trend) {
    case 'up':
      if (p < 0.35) return ['emerging', 'in_progress']
      if (p < 0.65) return ['developing', 'in_progress']
      if (p < 0.88) return ['secure', 'in_progress']
      return ['secure', 'completed']
    case 'high':
      return [h % 5 === 0 ? 'developing' : 'secure', h % 3 === 0 ? 'in_progress' : 'completed']
    case 'low':
      return [h % 2 === 0 ? 'emerging' : 'developing', 'in_progress']
    default:
      return [h % 4 === 0 ? 'secure' : 'developing', h % 2 === 0 ? 'completed' : 'in_progress']
  }
}

function attendanceFor(att, i, h) {
  if (att === 'low' && i % 3 === 1) return i % 6 === 1 ? 'absent' : 'excused'
  if (att === 'dip' && i % 5 === 2) return i % 10 === 2 ? 'absent' : 'excused'
  if (att === 'normal' && i % 13 === 6) return 'absent'
  if (i % 9 === 4 && h % 2 === 0) return 'late'
  return 'present'
}

export function buildDemoPlan(now = new Date()) {
  const tz = DEMO.timeZone
  const today = todayIn(tz, now)
  const monday = mondayOf(today)
  const nowMs = now.getTime()

  const plans = PLANS.map((p) => ({
    key: p.key, id: demoId(`plan:${p.key}`), subjectId: demoId(`subject:${p.key}`), subject: p.subject, title: p.title,
    overview: p.overview, goals: p.goals,
    units: p.units.map((u) => ({ title: u.title, goals: p.goals, resources: [] })),
  }))
  const activities = PLANS.flatMap((p) =>
    p.units.flatMap((u, ui) =>
      u.acts.map(([title, instructions, materials], ai) => {
        const idx = ui * 4 + ai
        return {
          key: `${p.key}:${idx}`, id: demoId(`activity:${p.key}:${idx}`), planKey: p.key, planId: demoId(`plan:${p.key}`),
          unitIndex: ui, unitTitle: u.title, title, instructions, materials, goals: [p.goals[idx % 3]],
        }
      }),
    ),
  )
  const activityByKey = new Map(activities.map((a) => [a.key, a]))

  const grades = GRADES.map((g, i) => ({ ...g, id: demoId(`grade:${g.key}`), sortOrder: i + 1, admissionFee: DEMO.admissionFee }))
  const gradeByKey = new Map(grades.map((g) => [g.key, g]))

  const year = Number(today.slice(0, 4))
  const students = STUDENTS.map((s) => {
    const gi = GRADES.findIndex((g) => g.key === s.grade)
    const h = hashN(`dob:${s.key}`)
    const month = String((h % 12) + 1).padStart(2, '0')
    const day = String((Math.floor(h / 12) % 27) + 1).padStart(2, '0')
    return {
      ...s, id: demoId(`student:${s.key}`), familyId: demoId(`family:${s.family}`), gradeId: gradeByKey.get(s.grade).id,
      gradeName: gradeByKey.get(s.grade).name, dob: `${year - (5 + gi) - 1}-${month}-${day}`,
      parentEmail: FAMILIES.find((f) => f.key === s.family).email,
    }
  })
  const studentByKey = new Map(students.map((s) => [s.key, s]))

  const families = FAMILIES.map((f) => ({ ...f, id: demoId(`family:${f.key}`) }))

  const classes = CLASSES.map((c) => ({
    ...c, id: demoId(`class:${c.key}`),
    studentKeys: students.filter((s) => s.cls === c.key).map((s) => s.key),
  }))
  const classByKey = new Map(classes.map((c) => [c.key, c]))

  // ----- Sessions -----
  const rawSessions = []
  for (let w = -4; w <= 1; w++) {
    for (const slot of SLOTS) {
      if (w === 1 && slot.cls === 'maker') continue // deliberate gap: Maker Studio has nothing next week
      const date = addDays(monday, w * 7 + slot.dow)
      const startsAt = zonedIso(`${date}T${slot.time}`, tz)
      rawSessions.push({ cls: slot.cls, date, startsAt, endsAt: addMinutes(startsAt, slot.mins), week: w })
    }
  }
  // One guide double-booked next week: an extra Explorers session on Wednesday morning that overlaps
  // the Sunflowers session Priya already leads. The database refuses to create it directly, so the
  // writer creates it at a free time and then moves it (see `moveTo`).
  const nextWed = addDays(monday, 7 + 2)
  const conflictStart = zonedIso(`${nextWed}T09:30`, tz)
  rawSessions.push({
    cls: 'explorers', date: nextWed, week: 1, extra: 'conflict',
    startsAt: zonedIso(`${nextWed}T15:00`, tz), endsAt: addMinutes(zonedIso(`${nextWed}T15:00`, tz), 60),
    moveTo: { startsAt: conflictStart, endsAt: addMinutes(conflictStart, 60) }, guides: ['priya'],
  })
  rawSessions.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.cls.localeCompare(b.cls))

  const classCounter = new Map()
  const planCounter = new Map()
  const sessions = rawSessions.map((r) => {
    const cls = classByKey.get(r.cls)
    const n = classCounter.get(cls.key) ?? 0
    classCounter.set(cls.key, n + 1)
    const rot = ROTATION[cls.key]
    const planKey = r.extra === 'conflict' ? 'science' : rot[n % rot.length]
    const ck = `${cls.key}:${planKey}`
    const m = planCounter.get(ck) ?? 0
    planCounter.set(ck, m + 1)
    const activity = activityByKey.get(`${planKey}:${m % 12}`)
    const key = `${cls.key}:${r.date}:${r.extra ?? r.startsAt.slice(11, 16)}`
    const status = Date.parse(r.endsAt) <= nowMs ? 'completed' : 'planned'
    return {
      key, nominalId: demoId(`session:${key}`), classKey: cls.key, classId: cls.id, activityKey: activity.key, activityId: activity.id,
      studentKeys: cls.studentKeys, guideKeys: r.guides ?? cls.sessionGuides, startsAt: r.startsAt, endsAt: r.endsAt,
      moveTo: r.moveTo ?? null, status, week: r.week, date: r.date,
      privateNotes: status === 'completed' && hashN(key) % 4 === 0 ? `${REPORT_PRIVATE_MARKER}: session notes for the guides only.` : '',
    }
  })

  // ----- Learning records, work and published updates (completed sessions only) -----
  const rangeStart = Date.parse(zonedIso(`${addDays(monday, -28)}T00:00`, tz))
  const ordinals = new Map()
  const records = []
  const work = []
  const updates = []
  for (const s of sessions) {
    if (s.status !== 'completed') continue
    const act = activityByKey.get(s.activityKey)
    const p = Math.max(0, Math.min(1, (Date.parse(s.startsAt) - rangeStart) / Math.max(1, nowMs - rangeStart)))
    for (const sk of s.studentKeys) {
      const stu = studentByKey.get(sk)
      const i = ordinals.get(sk) ?? 0
      ordinals.set(sk, i + 1)
      const h = hashN(`${sk}:${s.key}`)
      const attendance = attendanceFor(stu.att, i, h)
      const attended = attendance === 'present' || attendance === 'late'
      const [understanding, completion] = attended ? observe(stu.trend, p, h) : ['not_observed', 'not_started']
      const wantsUpdate = attended && h % 3 === 0
      const rec = {
        sessionKey: s.key, studentKey: sk, attendance, completion, understanding,
        goalRefs: attended ? act.goals : [],
        privateNote: attended && h % 6 === 0 ? PRIVATE_NOTES[h % PRIVATE_NOTES.length] : '',
        studentFeedback: attended && h % 7 === 0 ? FEEDBACK[h % FEEDBACK.length] : '',
        familyUpdate: wantsUpdate ? familyUpdate(stu.first, act.title, h) : '',
        updatedAt: addMinutes(s.endsAt, 15),
      }
      records.push(rec)
      // About four in five written updates are published; the rest stay as private drafts.
      if (wantsUpdate && h % 5 !== 0) {
        updates.push({
          sessionKey: s.key, studentKey: sk, title: act.title, body: rec.familyUpdate, completion, understanding,
          goals: rec.goalRefs, publishedAt: addMinutes(s.endsAt, 120),
        })
      }
      if (attended && h % 4 === 1) {
        work.push({
          sessionKey: s.key, studentKey: sk, response: WORK_TEXT[h % WORK_TEXT.length],
          resources: h % 8 === 1 ? [{ title: 'Photo of my work', url: 'https://example.org/demo/my-work' }] : [],
          submittedAt: addMinutes(s.endsAt, 30),
        })
      }
    }
  }

  // ----- Daily feed -----
  const at = (daysBack, time) => zonedIso(`${addDays(today, -daysBack)}T${time}`, tz)
  const feed = [
    ['sunflowers', 'chidi', 'milestone', 1, '10:20', 'Chidi read a whole page aloud', 'Chidi read a full page of a new picture book without help and used a different voice for each character.', { domain: 'language', standard_title: 'Reads aloud with expression' }],
    ['sunflowers', 'minh', 'milestone', 3, '10:05', 'Minh counted to 30', 'Minh counted a pile of buttons to 30 and checked it twice.', { domain: 'math', standard_title: 'Counts to 30' }],
    ['sunflowers', 'lucia', 'milestone', 6, '09:45', 'Lucia wrote her first paragraph', 'Lucia wrote four connected sentences about the garden and read them to the class.', { domain: 'language', standard_title: 'Writes connected sentences' }],
    ['maker', 'mateo', 'milestone', 2, '11:00', 'Mateo explained his ramp results', 'Mateo used his timing data to explain why the carpet ramp was slowest.', { domain: 'sensorial', standard_title: 'Explains results with evidence' }],
    ['explorers', 'omar', 'milestone', 4, '14:10', 'Omar led the group discussion', 'Omar invited each classmate to share and summarized the group\'s ideas at the end.', { domain: 'social', standard_title: 'Leads a group discussion' }],
    ['explorers', 'linh', 'milestone', 9, '14:15', 'Linh solved a two-step fraction problem', 'Linh used a number line to compare fractions and explained it to a partner.', { domain: 'math', standard_title: 'Compares fractions' }],
    ['sunflowers', null, 'activity', 2, '10:30', 'Garden walk and sketching', 'The whole class walked the garden, sketched what they noticed and named three insects.', { category: 'outdoor_nature' }],
    ['maker', null, 'activity', 5, '11:20', 'Cardboard city build', 'Teams planned and built a cardboard city with working bridges.', { category: 'stem' }],
    ['explorers', null, 'activity', 7, '14:40', 'Poetry circle', 'Explorers read poems aloud and voted on the funniest one.', { category: 'circle_time' }],
    ['sunflowers', null, 'activity', 11, '10:15', 'Watercolor leaves', 'Learners painted fall leaves and described the colors they mixed.', { category: 'art' }],
    ['maker', null, 'photo', 3, '11:10', 'Balloon car test day', 'Photo from the balloon car races.', { caption: 'Balloon car test day', tags: ['science'] }],
    ['explorers', null, 'photo', 8, '14:20', 'Fraction pizzas', 'Photo of paper pizza fractions.', { caption: 'Fraction pizzas', tags: ['math'] }],
    ['sunflowers', null, 'photo', 12, '10:00', 'Our compost jar', 'Photo of the compost jar after one week.', { caption: 'Our compost jar', tags: ['science'] }],
    // Care logs: these must never appear in a progress report.
    ['sunflowers', 'minh', 'meal', 1, '12:00', 'Lunch', 'Ate most of lunch.', { meal_type: 'lunch', amount_consumed: 'most' }],
    ['sunflowers', 'minh', 'meal', 2, '12:05', 'Lunch', 'Ate all of lunch.', { meal_type: 'lunch', amount_consumed: 'all' }],
    ['sunflowers', 'elsa', 'meal', 2, '10:30', 'Morning snack', 'Had apple slices.', { meal_type: 'snack', amount_consumed: 'some' }],
    ['sunflowers', 'minh', 'nap', 1, '13:00', 'Rest time', 'Rested quietly for 40 minutes.', { start_time: '13:00', end_time: '13:40', duration_minutes: 40, quality: 'sound' }],
    ['sunflowers', 'elsa', 'nap', 3, '13:00', 'Rest time', 'Short rest, then read a book.', { start_time: '13:00', end_time: '13:20', duration_minutes: 20, quality: 'short' }],
  ].map(([cls, sk, type, back, time, title, description, metadata], i) => ({
    key: `feed:${i}`, id: demoId(`feed:${i}`), classKey: cls, studentKey: sk, type, timestamp: at(back, time), title, description, metadata,
  }))

  // ----- Invoices -----
  const periodNow = `${today.slice(0, 8)}01`
  const periodPrev = firstOfPrevMonth(today)
  const kidsOf = (fk) => students.filter((s) => s.family === fk && !s.pending)
  const slidingBase = 900 * kidsOf('brookslee').length
  const SLIDING = {
    tier: 'tier_2', tierLabel: 'Tier 2 - Indexed Aid (25% off)', discountPercent: 25, discountAmount: 0,
    voucherProgram: 'private_scholarship', voucherProgramLabel: 'Private Foundation Scholarship',
    voucherCaseNumber: 'DEMO-0001', monthlyVoucherAmount: 200, currency: 'USD',
    notes: 'Demo family on a sliding scale with a foundation scholarship.',
  }
  const slidingNet = Math.round((slidingBase * 0.75 - SLIDING.monthlyVoucherAmount) * 100) / 100
  const feeFor = (fk) => (fk === 'brookslee' ? slidingNet : DEMO.monthlyFee * kidsOf(fk).length)
  // [family, month, status, due offset in days from today]
  const spec = [
    ['okafor', 'prev', 'paid', null], ['patel', 'prev', 'paid', null], ['nguyen', 'prev', 'paid', null],
    ['hernandez', 'prev', 'paid', null], ['brookslee', 'prev', 'paid', null], ['haddad', 'prev', 'sent', -14], ['johansson', 'prev', 'paid', null],
    ['okafor', 'now', 'paid', null], ['nguyen', 'now', 'paid', null], ['johansson', 'now', 'paid', null],
    ['patel', 'now', 'sent', 6], ['hernandez', 'now', 'sent', 6], ['brookslee', 'now', 'sent', -9], ['haddad', 'now', 'sent', -9],
  ]
  const invoices = spec.map(([fk, which, status, due], i) => {
    const period = which === 'prev' ? periodPrev : periodNow
    const sentAt = zonedIso(`${period}T08:00`, tz)
    const fam = families.find((f) => f.key === fk)
    const amount = feeFor(fk)
    const listAmount = DEMO.monthlyFee * kidsOf(fk).length
    const dueDate = status === 'paid' ? addDays(period, 4) : addDays(today, due)
    return {
      key: `invoice:${fk}:${which}`, id: demoId(`invoice:${fk}:${which}`), familyKey: fk, familyId: fam.id, parentEmail: fam.email,
      kind: 'tuition', title: `Tuition: ${monthName(period)}`,
      description: fk === 'brookslee'
        ? `Monthly tuition. Sliding scale (25% off) and a foundation scholarship of $200 applied. [demo data]`
        : `Monthly tuition for ${kidsOf(fk).length} child${kidsOf(fk).length === 1 ? '' : 'ren'}. [demo data]`,
      amount, listAmount, discountAmount: Math.round((listAmount - amount) * 100) / 100, currency: DEMO.currency, billingPeriod: period,
      dueDate, status, sentAt, paidAt: status === 'paid' ? zonedIso(`${addDays(period, 2 + (i % 3))}T10:00`, tz) : null,
    }
  })
  const kofi = studentByKey.get('kofi')
  invoices.push({
    key: 'invoice:mensah:admission', id: demoId('invoice:mensah:admission'), familyKey: 'mensah', familyId: demoId('family:mensah'),
    parentEmail: families.find((f) => f.key === 'mensah').email, studentId: kofi.id, kind: 'admission',
    title: `Admission fee: ${kofi.first} ${kofi.last}`, description: 'One-time fee to complete admission. Your child joins once it is paid.',
    amount: DEMO.admissionFee, listAmount: DEMO.admissionFee, discountAmount: 0, currency: DEMO.currency, billingPeriod: null,
    dueDate: addDays(today, 7), status: 'sent', sentAt: addMinutes(now.toISOString(), -3 * 24 * 60), paidAt: null,
  })

  // ----- Forms -----
  const forms = STARTER_FORMS.map((f) => ({ ...f, id: demoId(`form:${f.templateId}`) }))
  const answered = [
    ['okafor', 4], ['nguyen', 4], ['patel', 3], ['johansson', 2],
  ]
  const formResponses = []
  for (const [fk, n] of answered) {
    const fam = families.find((f) => f.key === fk)
    forms.slice(0, n).forEach((form) => {
      formResponses.push({
        key: `response:${fk}:${form.templateId}`, id: demoId(`response:${fk}:${form.templateId}`), formId: form.id, parentEmail: fam.email,
        answers: Object.fromEntries(form.fields.map((label) => [label, answerFor(label, fam, kidsOf(fk))])),
        submittedAt: addMinutes(now.toISOString(), -((hashN(`resp:${fk}:${form.templateId}`) % 20) + 3) * 24 * 60),
      })
    })
  }

  const accounts = ACCOUNT_KEYS.map((k) => ACCOUNTS[k])
  const plan = {
    now: now.toISOString(), timeZone: tz, today, monday, school: DEMO, accounts,
    schoolId: demoId('school:sunflower'),
    grades, plans, activities, families, students, classes, sessions, records, work, updates, feed, invoices, forms, formResponses,
    staff: STAFF.map((s) => ({ ...s, name: ACCOUNTS[s.account].name, email: ACCOUNTS[s.account].email })),
    slidingProfile: SLIDING,
    pendingStudentKey: 'kofi',
  }
  plan.counts = countPlan(plan)
  return plan
}

// The four starter forms from src/lib/form-templates.ts. Titles must match exactly: the Copilot
// `missing_forms` tool recognizes a form by its title.
export const STARTER_FORMS = [
  { templateId: 'medical-emergency', title: 'Medical, Allergy & Emergency Contact Form', description: 'Allergies, medications, pediatrician, and two emergency contacts the school must have on file before a child attends.', fields: ['Student full name', 'Student date of birth', 'Known allergies (food, environmental, medication)', 'EpiPen / rescue medication carried? If yes, where is it kept?', 'Daily medications & dosage administered during school hours', 'Pediatrician name & phone number', 'Preferred hospital / urgent care', 'Emergency contact 1 — name, relationship & phone', 'Emergency contact 2 — name, relationship & phone', 'I consent to emergency medical treatment if a parent cannot be reached (type "I consent")', 'Parent / guardian signature & date'] },
  { templateId: 'field-trip-waiver', title: 'Walking & Community Field Trip Liability Waiver', description: 'Blanket authorization for supervised walking excursions and local community field trips throughout the year.', fields: ['Student full name', 'Parent / guardian name', 'I authorize my child to participate in supervised walking & community field trips (type "I authorize")', 'Acknowledgement that children travel on foot or by arranged transport', 'Emergency contact & phone reachable during trips', 'Known mobility, medical, or behavioral considerations for outings', 'Parent / guardian signature & date'] },
  { templateId: 'media-release', title: 'Photo, Portfolio & Media Release Consent', description: 'Granular consent for how a child’s photos and learning portfolio may be used by the school.', fields: ['Student full name', 'Parent / guardian name', 'Consent for classroom & learning portfolio photos (Yes / No)', 'Consent for use on the school website & social media (Yes / No)', 'Consent for newsletters & marketing materials (Yes / No)', 'Any restrictions or notes on media use', 'Parent / guardian signature & date'] },
  { templateId: 'state-voucher-consent', title: 'State Childcare Voucher / ESA Split-Pay Authorization', description: 'Authorizes the school to bill a state program (MA EEC / FL Step Up PEP) directly while the family pays only the remaining copay.', fields: ['Student full name', 'Parent / guardian name', 'Voucher / ESA program (MA EEC, FL Step Up PEP, FL FES-UA, or Other)', 'Case or authorization reference number', 'Authorized monthly voucher / ESA amount', 'I authorize the school to submit split-pay remittance claims on my behalf (type "I authorize")', 'Parent / guardian signature & date'] },
]

function answerFor(label, family, kids) {
  const quoted = /type "([^"]+)"/.exec(label)
  if (quoted) return quoted[1]
  if (/signature/i.test(label)) return `${family.parent} (typed)`
  if (/student full name/i.test(label)) return kids.map((k) => `${k.first} ${k.last}`).join(' and ')
  if (/parent \/ guardian name/i.test(label)) return family.parent
  if (/Yes \/ No/.test(label)) return 'Yes'
  if (/phone|contact/i.test(label)) return 'On file with the family'
  if (/date of birth/i.test(label)) return 'On file with the school'
  return 'None'
}

export function countPlan(plan) {
  const live = plan.sessions.filter((s) => s.status !== 'cancelled')
  return {
    accounts: plan.accounts.length,
    grades: plan.grades.length,
    staff: plan.staff.length,
    plans: plan.plans.length,
    units: plan.plans.reduce((n, p) => n + p.units.length, 0),
    activities: plan.activities.length,
    families: plan.families.length,
    students: plan.students.length,
    classes: plan.classes.length,
    sessions: live.length,
    sessionsCompleted: live.filter((s) => s.status === 'completed').length,
    sessionsPlanned: live.filter((s) => s.status === 'planned').length,
    learningRecords: plan.records.length,
    learningWork: plan.work.length,
    familyUpdates: plan.updates.length,
    feedEntries: plan.feed.length,
    invoices: plan.invoices.length,
    forms: plan.forms.length,
    formResponses: plan.formResponses.length,
  }
}

// ---------------------------------------------------------------------------
// Row builders (pure). `userIds` maps account key -> auth user id; `sessionIds` maps session key ->
// learning_sessions id (assigned by the database when the session is saved).
// ---------------------------------------------------------------------------

export function staffIdOf(userIds, staffKey) {
  // The staff row reuses the guide's auth user id as its own id. The Copilot payroll tool looks guide
  // names up by user id, so this keeps real names on the hours it reports.
  const s = STAFF.find((x) => x.key === staffKey)
  return userIds[s.account]
}

export function buildCoreRows(plan, userIds) {
  const schoolId = plan.schoolId
  const operatorId = userIds.operator
  const staffIds = Object.fromEntries(plan.staff.map((s) => [s.key, staffIdOf(userIds, s.key)]))
  const rows = {}
  rows.schools = {
    id: schoolId, name: DEMO.schoolName, philosophy: DEMO.philosophy, operator_id: operatorId,
    module_visibility: { ...MICROSCHOOL_MODULES },
    time_zone: DEMO.timeZone, currency: DEMO.currency, monthly_fee: DEMO.monthlyFee, recurring_enabled: false,
    // Never email the demo families, even though their addresses cannot receive mail.
    invoice_reminders: false, invoice_generation_day: 25, contact_email: DEMO.contactEmail, setup_class_count: plan.classes.length,
  }
  rows.school_grades = plan.grades.map((g) => ({ id: g.id, school_id: schoolId, name: g.name, sort_order: g.sortOrder, admission_fee: g.admissionFee, archived: false }))
  rows.staff_members = plan.staff.map((s) => ({
    id: staffIds[s.key], school_id: schoolId, user_id: userIds[s.account], name: s.name, email: s.email, role: 'teacher_guide', status: 'active',
  }))
  rows.curriculum_subjects = plan.plans.map((p) => ({ id: p.subjectId, school_id: schoolId, name: p.subject }))
  rows.curriculum_plans = plan.plans.map((p) => ({
    id: p.id, school_id: schoolId, subject_id: p.subjectId, title: p.title, source_type: 'school_created', source_name: 'Sunflower Microschool',
    source_url: '', overview: p.overview, goals: p.goals, units: p.units, version: 1,
  }))
  rows.learning_activities = plan.activities.map((a) => ({
    id: a.id, school_id: schoolId, plan_id: a.planId, unit_index: a.unitIndex, unit_title: a.unitTitle, title: a.title,
    instructions: a.instructions, goals: a.goals, materials: a.materials, resources: [], archived: false, version: 1, created_by: operatorId,
  }))
  rows.families = plan.families.map((f) => ({
    id: f.id, school_id: schoolId, name: f.name, email: f.email, status: 'active', user_id: f.portal ? userIds.parent : null,
    payment_split_notes: f.sliding ? `[BILLING_PROFILE]:${JSON.stringify({ familyId: f.id, ...plan.slidingProfile, updatedAt: plan.now })}` : null,
  }))
  rows.students = plan.students.map((s) => ({
    id: s.id, school_id: schoolId, family_id: s.familyId, first_name: s.first, last_name: s.last, grade_level: s.gradeName, grade_id: s.gradeId,
    date_of_birth: s.dob, status: 'active', parent_email: s.parentEmail,
    admission_status: s.pending ? 'pending_payment' : 'admitted', admitted_at: s.pending ? null : addMinutes(plan.now, -30 * 24 * 60),
  }))
  rows.school_classes = plan.classes.map((c) => ({
    id: c.id, school_id: schoolId, name: c.name, grouping: c.grouping, grade_notes: c.gradeNotes, archived: false,
    student_ids: c.studentKeys.map((k) => demoId(`student:${k}`)), guide_ids: c.guides.map((g) => staffIds[g]),
    assignments: c.plans.map((pk) => ({ plan_id: demoId(`plan:${pk}`), approach: 'together', overrides: [] })),
  }))
  rows.daily_feed_entries = plan.feed.map((e) => ({
    id: e.id, school_id: schoolId, class_id: demoId(`class:${e.classKey}`), student_ids: e.studentKey ? [demoId(`student:${e.studentKey}`)] : [],
    entry_type: e.type, timestamp: e.timestamp, author_id: userIds.teacher, title: e.title, description: e.description, media_url: null, metadata: e.metadata,
  }))
  rows.invoices = plan.invoices.map((i) => {
    const open = i.status === 'sent'
    return {
      id: i.id, school_id: schoolId, family_id: i.familyId, student_id: i.studentId ?? null, parent_email: i.parentEmail, kind: i.kind,
      title: i.title, description: i.description, amount: i.amount, list_amount: i.listAmount, discount_amount: i.discountAmount,
      currency: i.currency, billing_period: i.billingPeriod, due_date: i.dueDate, status: i.status, sent_at: i.sentAt, paid_at: i.paidAt,
      // Mark every email as already sent so no code path can email these invoices later.
      emailed_at: i.sentAt, ...(open ? { due_reminder_at: i.sentAt, overdue_reminder_at: i.sentAt, last_reminder_at: i.sentAt } : {}),
    }
  })
  rows.forms = plan.forms.map((f) => ({
    id: f.id, school_id: schoolId, title: f.title, description: f.description, fields: f.fields, audience: 'parents', status: 'published', created_by: operatorId,
  }))
  rows.form_responses = plan.formResponses.map((r) => ({
    id: r.id, form_id: r.formId, school_id: schoolId, student_id: null, parent_email: r.parentEmail, answers: r.answers, submitted_at: r.submittedAt,
  }))
  return rows
}

/** The `p_data` for the save_learning_session RPC, in the shape validateSession accepts. */
export function sessionPayload(plan, session, userIds) {
  const staffIds = Object.fromEntries(plan.staff.map((s) => [s.key, staffIdOf(userIds, s.key)]))
  return {
    class_id: session.classId,
    activity_id: session.activityId,
    student_ids: session.studentKeys.map((k) => demoId(`student:${k}`)),
    guide_ids: session.guideKeys.map((g) => staffIds[g]),
    starts_at: session.startsAt,
    ends_at: session.endsAt,
    timezone: plan.timeZone,
    status: session.status,
    private_notes: session.privateNotes,
    adaptations: {},
  }
}

export function buildSessionRows(plan, userIds, sessionIds) {
  const schoolId = plan.schoolId
  const teacher = userIds.teacher
  const sid = (k) => sessionIds[k]
  return {
    learning_records: plan.records.map((r) => ({
      school_id: schoolId, session_id: sid(r.sessionKey), student_id: demoId(`student:${r.studentKey}`), attendance: r.attendance,
      completion: r.completion, understanding: r.understanding, goal_refs: r.goalRefs, private_note: r.privateNote,
      student_feedback: r.studentFeedback, family_update: r.familyUpdate, updated_by: teacher, updated_at: r.updatedAt,
    })),
    learning_work: plan.work.map((w) => ({
      school_id: schoolId, session_id: sid(w.sessionKey), student_id: demoId(`student:${w.studentKey}`), response: w.response,
      resources: w.resources, submitted_at: w.submittedAt,
    })),
    family_learning_updates: plan.updates.map((u) => ({
      school_id: schoolId, session_id: sid(u.sessionKey), student_id: demoId(`student:${u.studentKey}`), title: u.title, body: u.body,
      completion: u.completion, understanding: u.understanding, goals: u.goals, published_by: teacher, published_at: u.publishedAt,
    })),
  }
}

/** Module flags for a microschool, mirroring ARCHETYPE_PRESETS.microschool in src/lib/modules.ts. */
export const MICROSCHOOL_MODULES = Object.freeze({
  portfolios: true, curriculum: true, gradebook: true, daily_care: true, health_safety: true, attendance: true,
  scheduling: true, billing: true, vouchers_esa: true, feed: true, communication: true, forms: true, school_model: 'microschool',
})
