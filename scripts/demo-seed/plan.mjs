// Pure data generation for the Doodlepad Montessori demo school. No I/O, no network, no randomness
// other than a stable hash, so buildDemoPlan(now) is deterministic for a given `now` and easy to test.
//
// Everything here is FICTIONAL: invented names, `.test` email addresses (a reserved TLD that can
// never receive mail), no phone numbers, no street addresses. It is not modelled on any real school.
import { createHash } from 'node:crypto'

export const DEMO = Object.freeze({
  schoolName: 'Maple Grove Montessori (DEMO)',
  timeZone: 'America/New_York',
  currency: 'USD',
  monthlyFee: 1450,
  admissionFee: 250,
  domain: 'doodlepad-demo.test',
  philosophy: 'Montessori for ages 0 to 6: a Toddler community and a Primary environment',
  contactEmail: 'office@doodlepad-demo.test',
})

/** The only auth users this script ever creates, reads for deletion, or changes. */
export const ACCOUNTS = Object.freeze({
  operator: { key: 'operator', email: 'demo-operator@doodlepad-demo.test', name: 'Demo Operator', role: null, label: 'Operator (owns the school)' },
  teacher: { key: 'teacher', email: 'demo-teacher@doodlepad-demo.test', name: 'Priya Raman', role: 'teacher_guide', label: 'Lead guide (Primary and Toddler)' },
  teacher2: { key: 'teacher2', email: 'demo-teacher2@doodlepad-demo.test', name: 'Marcus Bell', role: 'teacher_guide', label: 'Toddler guide' },
  parent: { key: 'parent', email: 'demo-parent@doodlepad-demo.test', name: 'Adaeze Okafor', role: 'parent', label: 'Parent (Okafor family portal)' },
})
export const ACCOUNT_KEYS = Object.keys(ACCOUNTS)

/** Marker kept in app_metadata so removal only ever deletes users this script made. */
export const DEMO_MARKER = 'demo_seed'

/** Marker on private staff notes. It must never appear in anything shown to families. */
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
const isWeekday = (d) => [1, 2, 3, 4, 5].includes(new Date(toMs(d)).getUTCDay())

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
const clock = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
const monthName = (date) => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
const firstOfPrevMonth = (today) => {
  const [y, m] = today.split('-').map(Number)
  return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`
}
/** The date `months` calendar months before `date`, with the day of month given (1 to 28). */
function monthsBefore(date, months, day) {
  const [y, m] = date.split('-').map(Number)
  const total = y * 12 + (m - 1) - months
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

// ---------------------------------------------------------------------------
// Age ranges, environments and people
// ---------------------------------------------------------------------------

// Stored in school_grades (shown as age ranges). Ages in months, for generated birthdays.
const AGE_RANGES = [
  { key: 'toddler', name: 'Toddler', minMonths: 18, spanMonths: 16 }, // 18 months to about 3
  { key: 'primary', name: 'Primary', minMonths: 37, spanMonths: 32 }, // about 3 to 6
]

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

// att: normal, low (about one day in three missed), dip (a few days missed)
const CHILDREN = [
  { key: 'zara', first: 'Zara', last: 'Okafor', age: 'toddler', family: 'okafor', cls: 'toddler', att: 'normal' },
  { key: 'elsa', first: 'Elsa', last: 'Johansson', age: 'toddler', family: 'johansson', cls: 'toddler', att: 'low' },
  { key: 'omar', first: 'Omar', last: 'Haddad', age: 'toddler', family: 'haddad', cls: 'toddler', att: 'normal' },
  { key: 'jonah', first: 'Jonah', last: 'Brooks-Lee', age: 'toddler', family: 'brookslee', cls: 'toddler', att: 'normal' },
  { key: 'linh', first: 'Linh', last: 'Nguyen', age: 'toddler', family: 'nguyen', cls: 'toddler', att: 'dip' },
  { key: 'minh', first: 'Minh', last: 'Nguyen', age: 'primary', family: 'nguyen', cls: 'primary', att: 'normal' },
  { key: 'chidi', first: 'Chidi', last: 'Okafor', age: 'primary', family: 'okafor', cls: 'primary', att: 'normal' },
  { key: 'lucia', first: 'Lucia', last: 'Hernandez', age: 'primary', family: 'hernandez', cls: 'primary', att: 'normal' },
  { key: 'anaya', first: 'Anaya', last: 'Patel', age: 'primary', family: 'patel', cls: 'primary', att: 'normal' },
  { key: 'mateo', first: 'Mateo', last: 'Hernandez', age: 'primary', family: 'hernandez', cls: 'primary', att: 'normal' },
  { key: 'layla', first: 'Layla', last: 'Haddad', age: 'primary', family: 'haddad', cls: 'primary', att: 'low' },
  { key: 'dev', first: 'Dev', last: 'Patel', age: 'primary', family: 'patel', cls: 'primary', att: 'dip' },
  { key: 'sofia', first: 'Sofia', last: 'Brooks-Lee', age: 'primary', family: 'brookslee', cls: 'primary', att: 'normal' },
  // Admission fee not yet paid: not in an environment, no tuition invoice, an admission invoice instead.
  { key: 'kofi', first: 'Kofi', last: 'Mensah', age: 'primary', family: 'mensah', cls: null, att: 'normal', pending: true },
]

const STAFF = [
  { key: 'priya', account: 'teacher' },
  { key: 'marcus', account: 'teacher2' },
]

// Environments are stored as school_classes. Priya guides both; Marcus only the Toddler community.
const ENVIRONMENTS = [
  { key: 'toddler', name: 'Toddler Community', grouping: 'mixed_age', gradeNotes: 'Ages 18 months to 3 years', guides: ['priya', 'marcus'] },
  { key: 'primary', name: 'Primary Environment', grouping: 'mixed_age', gradeNotes: 'Ages 3 to 6 years', guides: ['priya'] },
]

// ---------------------------------------------------------------------------
// The plan
// ---------------------------------------------------------------------------

/** Attendance for the i-th school day of a child: 'present', 'absent' or 'excused'. */
function attendanceFor(att, i) {
  if (att === 'low' && i % 3 === 1) return i % 6 === 1 ? 'absent' : 'excused'
  if (att === 'dip' && i % 5 === 2) return i % 10 === 2 ? 'absent' : 'excused'
  if (att === 'normal' && i % 13 === 6) return 'absent'
  return 'present'
}

export function buildDemoPlan(now = new Date()) {
  const tz = DEMO.timeZone
  const today = todayIn(tz, now)
  const monday = mondayOf(today)

  const ageRanges = AGE_RANGES.map((g, i) => ({ ...g, id: demoId(`grade:${g.key}`), sortOrder: i + 1, admissionFee: DEMO.admissionFee }))
  const ageByKey = new Map(ageRanges.map((g) => [g.key, g]))

  const children = CHILDREN.map((c) => {
    const range = ageByKey.get(c.age)
    const h = hashN(`dob:${c.key}`)
    return {
      ...c, id: demoId(`student:${c.key}`), familyId: demoId(`family:${c.family}`), gradeId: range.id, gradeName: range.name,
      dob: monthsBefore(today, range.minMonths + (h % range.spanMonths), (Math.floor(h / 97) % 28) + 1),
      parentEmail: FAMILIES.find((f) => f.key === c.family).email,
    }
  })
  const childByKey = new Map(children.map((c) => [c.key, c]))

  const families = FAMILIES.map((f) => ({ ...f, id: demoId(`family:${f.key}`) }))

  const environments = ENVIRONMENTS.map((e) => ({
    ...e, id: demoId(`class:${e.key}`),
    studentKeys: children.filter((c) => c.cls === e.key).map((c) => c.key),
  }))

  // ----- Attendance: the last four weeks of school days, plus this morning's arrivals -----
  const schoolDays = []
  for (let d = addDays(monday, -28); d < today; d = addDays(d, 1)) if (isWeekday(d)) schoolDays.push(d)
  const localNow = localParts(now.toISOString(), tz).time
  const openToday = isWeekday(today) && localNow >= '09:00'
  const attendance = []
  for (const c of children.filter((x) => !x.pending)) {
    schoolDays.forEach((date, i) => {
      const status = attendanceFor(c.att, i)
      const h = hashN(`att:${c.key}:${date}`)
      const row = { key: `${c.key}:${date}`, studentKey: c.key, date, status, checkInAt: null, checkOutAt: null, notes: null }
      if (status === 'present') {
        row.checkInAt = zonedIso(`${date}T${clock(7 * 60 + 40 + (h % 50))}`, tz) // 7:40 to 8:29
        row.checkOutAt = zonedIso(`${date}T${clock((c.age === 'toddler' ? 12 * 60 + 30 : 15 * 60) + (h % 90))}`, tz)
      } else if (status === 'excused') {
        row.notes = ['Family trip', 'Doctor appointment', 'Home with a cold'][h % 3]
      }
      attendance.push(row)
    })
    if (openToday && attendanceFor(c.att, schoolDays.length) === 'present') {
      const h = hashN(`att:${c.key}:${today}`)
      attendance.push({
        key: `${c.key}:${today}`, studentKey: c.key, date: today, status: 'present',
        checkInAt: zonedIso(`${today}T${clock(7 * 60 + 40 + (h % 50))}`, tz), checkOutAt: null, notes: null,
      })
    }
  }

  // ----- Daily feed: classroom moments (shared with families) and care logs -----
  const at = (daysBack, time) => zonedIso(`${addDays(today, -daysBack)}T${time}`, tz)
  const feed = [
    ['primary', 'chidi', 'milestone', 1, '10:20', 'Chidi built the pink tower on his own', 'Chidi carried all ten cubes to the rug and built the pink tower from largest to smallest without help.', { domain: 'sensorial', standard_title: 'Grades by size' }],
    ['primary', 'minh', 'milestone', 3, '10:05', 'Minh counted to 30 with the golden beads', 'Minh counted golden bead units to 30 and checked his count with the number cards.', { domain: 'math', standard_title: 'Counts to 30' }],
    ['primary', 'lucia', 'milestone', 6, '09:45', 'Lucia traced her first sandpaper letters', 'Lucia traced the sandpaper letters for her name and said each sound.', { domain: 'language', standard_title: 'Associates sound and symbol' }],
    ['primary', 'mateo', 'milestone', 2, '11:00', 'Mateo poured water without spilling', 'Mateo poured water between two jugs and wiped the tray when he was done.', { domain: 'practical_life', standard_title: 'Pours with control' }],
    ['toddler', 'omar', 'milestone', 4, '10:10', 'Omar put on his own shoes', 'Omar sat on the bench and put on both shoes by himself before going outside.', { domain: 'practical_life', standard_title: 'Dresses independently' }],
    ['toddler', 'zara', 'milestone', 9, '10:15', 'Zara named five fruits', 'Zara named apple, pear, banana, orange and grape during the language basket.', { domain: 'language', standard_title: 'Names familiar objects' }],
    ['primary', null, 'activity', 2, '10:30', 'Garden walk and leaf sorting', 'The Primary children walked the garden and sorted leaves by shape and color.', { category: 'outdoor_nature' }],
    ['toddler', null, 'activity', 5, '10:40', 'Snack preparation', 'Toddlers washed and cut bananas for the group snack.', { category: 'practical_life' }],
    ['primary', null, 'activity', 7, '11:15', 'Group singing and movement', 'We sang counting songs and walked on the line with a bell.', { category: 'circle_time' }],
    ['toddler', null, 'activity', 11, '10:00', 'Painting at the easel', 'Toddlers painted with two colors at the easel and described the colors they made.', { category: 'art' }],
    ['primary', null, 'photo', 3, '11:10', 'Map work', 'Photo from the puzzle map of the continents.', { caption: 'Map work', tags: ['cultural'] }],
    ['toddler', null, 'photo', 8, '10:20', 'Water play', 'Photo of the water table outside.', { caption: 'Water play', tags: ['outdoor'] }],
    // Care logs.
    ['toddler', 'zara', 'meal', 1, '11:45', 'Lunch', 'Ate most of lunch.', { meal_type: 'lunch', amount_consumed: 'most' }],
    ['toddler', 'elsa', 'meal', 2, '11:50', 'Lunch', 'Ate all of lunch.', { meal_type: 'lunch', amount_consumed: 'all' }],
    ['toddler', 'omar', 'meal', 2, '09:30', 'Morning snack', 'Had apple slices.', { meal_type: 'snack', amount_consumed: 'some' }],
    ['toddler', 'zara', 'nap', 1, '12:30', 'Nap', 'Slept for 75 minutes.', { start_time: '12:30', end_time: '13:45', duration_minutes: 75, quality: 'sound' }],
    ['toddler', 'linh', 'nap', 3, '12:30', 'Nap', 'Short nap, then quiet books.', { start_time: '12:30', end_time: '13:05', duration_minutes: 35, quality: 'short' }],
  ].map(([cls, sk, type, back, time, title, description, metadata], i) => ({
    key: `feed:${i}`, id: demoId(`feed:${i}`), classKey: cls, studentKey: sk, type, timestamp: at(back, time), title, description, metadata,
  }))

  // ----- Invoices -----
  const periodNow = `${today.slice(0, 8)}01`
  const periodPrev = firstOfPrevMonth(today)
  const kidsOf = (fk) => children.filter((c) => c.family === fk && !c.pending)
  const slidingBase = DEMO.monthlyFee * kidsOf('brookslee').length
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
  const kofi = childByKey.get('kofi')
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
    schoolId: demoId('school:maple-grove-montessori'),
    ageRanges, families, children, environments, schoolDays, attendance, feed, invoices, forms, formResponses,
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
  { templateId: 'state-voucher-consent', title: 'Childcare Subsidy Split-Pay Authorization', description: 'Authorizes the school to bill a childcare subsidy program (such as MA EEC) directly while the family pays only the remaining copay.', fields: ['Student full name', 'Parent / guardian name', 'Childcare subsidy program (MA EEC or Other)', 'Case or authorization reference number', 'Authorized monthly subsidy amount', 'I authorize the school to submit split-pay remittance claims on my behalf (type "I authorize")', 'Parent / guardian signature & date'] },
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
  return {
    accounts: plan.accounts.length,
    ageRanges: plan.ageRanges.length,
    staff: plan.staff.length,
    families: plan.families.length,
    students: plan.children.length,
    environments: plan.environments.length,
    schoolDays: plan.schoolDays.length,
    attendance: plan.attendance.length,
    absences: plan.attendance.filter((a) => a.status !== 'present').length,
    feedEntries: plan.feed.length,
    invoices: plan.invoices.length,
    forms: plan.forms.length,
    formResponses: plan.formResponses.length,
  }
}

// ---------------------------------------------------------------------------
// Row builders (pure). `userIds` maps account key -> auth user id.
// ---------------------------------------------------------------------------

export function staffIdOf(userIds, staffKey) {
  // The staff row reuses the guide's auth user id as its own id, so guide names resolve from user ids.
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
    module_visibility: { ...MONTESSORI_MODULES },
    time_zone: DEMO.timeZone, currency: DEMO.currency, monthly_fee: DEMO.monthlyFee, recurring_enabled: false,
    // Never email the demo families, even though their addresses cannot receive mail.
    invoice_reminders: false, invoice_generation_day: 25, contact_email: DEMO.contactEmail, setup_class_count: plan.environments.length,
  }
  rows.school_grades = plan.ageRanges.map((g) => ({ id: g.id, school_id: schoolId, name: g.name, sort_order: g.sortOrder, admission_fee: g.admissionFee, archived: false }))
  rows.staff_members = plan.staff.map((s) => ({
    id: staffIds[s.key], school_id: schoolId, user_id: userIds[s.account], name: s.name, email: s.email, role: 'teacher_guide', status: 'active',
  }))
  rows.families = plan.families.map((f) => ({
    id: f.id, school_id: schoolId, name: f.name, email: f.email, status: 'active', user_id: f.portal ? userIds.parent : null,
    payment_split_notes: f.sliding ? `[BILLING_PROFILE]:${JSON.stringify({ familyId: f.id, ...plan.slidingProfile, updatedAt: plan.now })}` : null,
  }))
  rows.students = plan.children.map((c) => ({
    id: c.id, school_id: schoolId, family_id: c.familyId, first_name: c.first, last_name: c.last, grade_level: c.gradeName, grade_id: c.gradeId,
    date_of_birth: c.dob, status: 'active', parent_email: c.parentEmail,
    admission_status: c.pending ? 'pending_payment' : 'admitted', admitted_at: c.pending ? null : addMinutes(plan.now, -30 * 24 * 60),
  }))
  rows.school_classes = plan.environments.map((e) => ({
    id: e.id, school_id: schoolId, name: e.name, grouping: e.grouping, grade_notes: e.gradeNotes, archived: false,
    student_ids: e.studentKeys.map((k) => demoId(`student:${k}`)), guide_ids: e.guides.map((g) => staffIds[g]),
  }))
  rows.attendance = plan.attendance.map((a) => ({
    school_id: schoolId, student_id: demoId(`student:${a.studentKey}`), date: a.date, status: a.status,
    check_in_at: a.checkInAt, check_in_by: a.checkInAt ? userIds.teacher : null,
    check_out_at: a.checkOutAt, check_out_by: a.checkOutAt ? userIds.teacher : null, notes: a.notes,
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

/**
 * Module flags for a Montessori 0-6 school: the childcare preset of src/lib/modules.ts (daily care,
 * health and safety, attendance and kiosk, environments, billing, subsidies, feed, messages, forms)
 * plus Montessori records. Kept as data so the seed never imports application code.
 */
export const MONTESSORI_MODULES = Object.freeze({
  curriculum: true, daily_care: true, health_safety: true, attendance: true, scheduling: true, billing: true,
  vouchers_esa: false, feed: true, communication: true, forms: true,
  'curriculum.montessori': true, school_model: 'childcare',
})
