/**
 * Sage compliance: print packets & schedules.
 *
 * Consolidated coverage for three shipped compliance features:
 *   (1) Emergency packet data structure + print media styles
 *       - buildEmergencySheet / buildEmergencyBinder shape, age + consent
 *         helpers, medical-alert detection, and the EmergencySheet print
 *         component (print media styles, binder page breaks, allergy alert).
 *   (2) Wall schedule rendering
 *       - buildWallSchedule classroom/staff views, block templating, clock
 *         and staff formatting, and the WallSchedule print component
 *         (landscape @page, print isolation).
 *   (3) Audience tag filtering + export
 *       - AUDIENCE_TAGS labels/values, audienceLabel resolution,
 *         filterByAudience, and exportContactsCsv quoting/filtering.
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

// ============================================================================
// (1) Emergency sheet: compliance packet data + print component
// ============================================================================

const es = loadTypescript(file('src/lib/emergency-sheet.ts'))

const SCHOOL_TODAY = '2026-11-18'

// A rich raw record like loadEmergencySheetRoster assembles from enrolment data.
const makeSource = (overrides = {}) => ({
  id: 'stu_1',
  firstName: 'Maya',
  lastName: 'Rivera',
  preferredName: 'May',
  birthDate: '2018-06-01',
  grade: '3rd grade',
  classroom: 'Oak room',
  photoUrl: 'https://cdn.test/maya.jpg',
  guardians: [
    { name: 'Elena Rivera', relationship: 'Mother', phone: '555-0101', email: 'elena@x.test', address: '12 Pine St' },
    { name: 'Marco Rivera', relationship: 'Father', phone: '555-0102', email: 'marco@x.test', address: '12 Pine St' },
  ],
  emergencyContacts: [{ name: 'Grandma Alice', relationship: 'Grandparent', phone: '555-0192' }],
  pickupPeople: [{ name: 'Uncle Ben', relationship: 'Uncle', phone: '555-0150' }],
  allergies: 'Peanuts',
  dietaryRestrictions: 'No pork',
  dailyMedications: 'Inhaler at noon',
  medicalConditions: 'Mild asthma',
  carriesEpipen: true,
  epipenLocation: 'Front pocket of backpack',
  pediatricianName: 'Dr. Okafor',
  pediatricianPhone: '555-0133',
  hospitalPreference: 'County General',
  consentSignedBy: 'Elena Rivera',
  consentSignedAt: '2026-08-15T14:30:00.000Z',
  emergencyCareOk: true,
  ...overrides,
})

test('emergency sheet: emergencySheetAge computes whole years at the school day', () => {
  assert.equal(es.emergencySheetAge('2018-06-01', SCHOOL_TODAY), 8)
  assert.equal(es.emergencySheetAge('2018-11-19', SCHOOL_TODAY), 7) // birthday not reached yet
  assert.equal(es.emergencySheetAge(null, SCHOOL_TODAY), null)
  assert.equal(es.emergencySheetAge('not-a-date', SCHOOL_TODAY), null)
  assert.equal(es.emergencySheetAge('2030-01-01', SCHOOL_TODAY), null)
})

test('emergency sheet: buildEmergencySheet builds the full compliance packet shape', () => {
  const data = es.buildEmergencySheet(makeSource(), SCHOOL_TODAY)

  assert.equal(data.id, 'stu_1')
  assert.equal(data.fullName, 'Maya Rivera')
  assert.equal(data.preferredName, 'May')
  assert.equal(data.birthDate, '2018-06-01')
  assert.equal(data.age, 8)
  assert.equal(data.grade, '3rd grade')
  assert.equal(data.classroom, 'Oak room')
  assert.equal(data.photoUrl, 'https://cdn.test/maya.jpg')

  // Guardians: primary, secondary, and a combined list.
  assert.equal(data.primaryGuardian.name, 'Elena Rivera')
  assert.equal(data.primaryGuardian.email, 'elena@x.test')
  assert.equal(data.primaryGuardian.address, '12 Pine St')
  assert.equal(data.secondaryGuardian.name, 'Marco Rivera')
  assert.equal(data.guardians.length, 2)

  // Emergency contacts + pickups.
  assert.equal(data.emergencyContacts.length, 1)
  assert.equal(data.emergencyContacts[0].name, 'Grandma Alice')
  assert.equal(data.emergencyContacts[0].phone, '555-0192')
  assert.equal(data.pickupPeople[0].name, 'Uncle Ben')

  // Medical fields.
  assert.equal(data.medical.allergies, 'Peanuts')
  assert.equal(data.medical.dietaryRestrictions, 'No pork')
  assert.equal(data.medical.dailyMedications, 'Inhaler at noon')
  assert.equal(data.medical.carriesEpipen, true)
  assert.equal(data.medical.epipenLocation, 'Front pocket of backpack')
  assert.equal(data.medical.pediatricianName, 'Dr. Okafor')
  assert.equal(data.medical.pediatricianPhone, '555-0133')
  assert.equal(data.medical.hospitalPreference, 'County General')

  // Consent.
  assert.equal(data.consent.emergencyCareAuthorized, true)
  assert.equal(data.consent.signedBy, 'Elena Rivera')
  assert.equal(data.consent.signedAt, '2026-08-15T14:30:00.000Z')
})

test('emergency sheet: buildEmergencySheet is defensive about missing fields', () => {
  const data = es.buildEmergencySheet({ id: 'stu_bare' }, SCHOOL_TODAY)
  assert.equal(data.fullName, 'Learner')
  assert.equal(data.age, null)
  assert.equal(data.birthDate, null)
  assert.equal(data.primaryGuardian, null)
  assert.equal(data.secondaryGuardian, null)
  assert.deepEqual(data.guardians, [])
  assert.deepEqual(data.emergencyContacts, [])
  assert.equal(data.medical.allergies, null)
  assert.equal(data.medical.carriesEpipen, false)
  assert.equal(data.consent.emergencyCareAuthorized, false)
  assert.equal(data.consent.signedBy, null)
})

test('emergency sheet: normalizeContacts drops blanks and de-duplicates by name+phone', () => {
  const data = es.buildEmergencySheet(
    makeSource({
      emergencyContacts: [
        { name: 'Grandma Alice', relationship: 'Grandparent', phone: '555-0192' },
        { name: '', relationship: '', phone: '' },
        { name: 'Grandma Alice', relationship: 'Grandparent', phone: '555-0192' },
      ],
    }),
    SCHOOL_TODAY,
  )
  assert.equal(data.emergencyContacts.length, 1)
})

test('emergency sheet: hasMedicalAlert flags allergies, medications, dietary restrictions or epipen', () => {
  const base = es.buildEmergencySheet(makeSource(), SCHOOL_TODAY)
  assert.equal(es.hasMedicalAlert(base), true)

  assert.equal(
    es.hasMedicalAlert(es.buildEmergencySheet(makeSource({ allergies: 'Dairy', dailyMedications: null, dietaryRestrictions: null, medicalConditions: null, carriesEpipen: false }), SCHOOL_TODAY)),
    true,
  )
  assert.equal(
    es.hasMedicalAlert(es.buildEmergencySheet(makeSource({ allergies: null, dailyMedications: 'Insulin', dietaryRestrictions: null, medicalConditions: null, carriesEpipen: false }), SCHOOL_TODAY)),
    true,
  )
  assert.equal(
    es.hasMedicalAlert(es.buildEmergencySheet(makeSource({ allergies: null, dailyMedications: null, dietaryRestrictions: 'Gluten-free', medicalConditions: null, carriesEpipen: false }), SCHOOL_TODAY)),
    true,
  )

  const clear = es.buildEmergencySheet(
    makeSource({ allergies: null, dailyMedications: null, dietaryRestrictions: null, medicalConditions: null, carriesEpipen: false }),
    SCHOOL_TODAY,
  )
  assert.equal(es.hasMedicalAlert(clear), false)
})

test('emergency sheet: buildEmergencyBinder maps a whole class in order', () => {
  const binder = es.buildEmergencyBinder(
    [makeSource({ id: 'a', firstName: 'Ann' }), makeSource({ id: 'b', firstName: 'Bob' })],
    SCHOOL_TODAY,
  )
  assert.equal(binder.length, 2)
  assert.deepEqual(binder.map((b) => b.id), ['a', 'b'])
})

test('emergency sheet: formatConsentTimestamp renders a human date and falls back gracefully', () => {
  assert.equal(es.formatConsentTimestamp('2026-08-15T14:30:00.000Z'), 'August 15, 2026')
  assert.equal(es.formatConsentTimestamp(null), null)
  assert.equal(es.formatConsentTimestamp(''), null)
})

// --- The print component must carry the required print styles and no forbidden icons -------------
const emergencyComponentSource = fs.readFileSync(file('src/components/students/EmergencySheet.tsx'), 'utf8')

test('emergency sheet: EmergencySheet component has print media styles and binder page breaks', () => {
  assert.ok(emergencyComponentSource.includes('@media print'), 'has @media print block')
  assert.ok(
    /break-after:\s*page|page-break-after:\s*always/.test(emergencyComponentSource),
    'has a binder page-break rule',
  )
  assert.ok(emergencyComponentSource.includes('window.print()'), 'has a print button')
  assert.ok(emergencyComponentSource.includes('print:hidden'), 'suppresses chrome on print')
})

test('emergency sheet: EmergencySheet renders a highlighted allergy alert box', () => {
  assert.ok(emergencyComponentSource.includes('hasMedicalAlert'), 'uses the medical alert helper')
  assert.ok(emergencyComponentSource.includes('AlertTriangle'), 'shows an AlertTriangle in the alert box')
  assert.ok(/border-red-500|border-red-600/.test(emergencyComponentSource), 'alert box has a red border')
})

test('emergency sheet: code contains no forbidden sparkle/wand strings', () => {
  const forbidden = /Sparkles|Sparkle|Wand2|Wand|✨/
  assert.equal(forbidden.test(emergencyComponentSource), false, 'component is sparkle-free')
  assert.equal(
    forbidden.test(fs.readFileSync(file('src/lib/emergency-sheet.ts'), 'utf8')),
    false,
    'lib is sparkle-free',
  )
})

// ============================================================================
// (2) Wall schedule: schedule building + print component
// ============================================================================

const w = loadTypescript(file('src/lib/wall-schedule.ts'))

const session = (id, over = {}) => ({
  id,
  classroom: 'Explorers',
  title: 'Reading circle',
  staff: [],
  date: '2026-11-16',
  startMin: 9 * 60,
  endMin: 10 * 60,
  ...over,
})

test('wall schedule: the default block template is contiguous and spans the school day', () => {
  const blocks = w.DEFAULT_WALL_BLOCKS
  assert.deepEqual(
    blocks.map((b) => b.name),
    ['Arrival', 'Morning Work Cycle', 'Snack / Outdoor', 'Afternoon Work Cycle', 'Dismissal'],
  )
  assert.equal(blocks[0].startMin, 8 * 60)
  assert.equal(blocks[blocks.length - 1].endMin, 15 * 60 + 30)
  for (let i = 1; i < blocks.length; i++) {
    assert.equal(blocks[i].startMin, blocks[i - 1].endMin, 'blocks must be contiguous')
  }
})

test('wall schedule: blockIndexFor maps a start minute to the owning block and clamps late times', () => {
  assert.equal(w.blockIndexFor(7 * 60, w.DEFAULT_WALL_BLOCKS), 0) // Arrival
  assert.equal(w.blockIndexFor(9 * 60, w.DEFAULT_WALL_BLOCKS), 1) // Morning Work Cycle
  assert.equal(w.blockIndexFor(11 * 60 + 30, w.DEFAULT_WALL_BLOCKS), 2) // Snack / Outdoor
  assert.equal(w.blockIndexFor(13 * 60, w.DEFAULT_WALL_BLOCKS), 3) // Afternoon Work Cycle
  assert.equal(w.blockIndexFor(16 * 60, w.DEFAULT_WALL_BLOCKS), 4) // Dismissal
  assert.equal(w.blockIndexFor(23 * 60 + 59, w.DEFAULT_WALL_BLOCKS), 4) // clamps to last
})

test('wall schedule: formatClock and block time ranges read in 12-hour clock with am/pm', () => {
  assert.equal(w.formatClock(0), '12:00 am')
  assert.equal(w.formatClock(8 * 60 + 5), '8:05 am')
  assert.equal(w.formatClock(12 * 60), '12:00 pm')
  assert.equal(w.formatClock(14 * 60 + 30), '2:30 pm')
  // Shared meridiem drops the first one; crossing noon shows both.
  assert.equal(w.formatBlockTimeRange(8 * 60 + 30, 11 * 60), '8:30 – 11:00 am')
  assert.equal(w.formatBlockTimeRange(11 * 60, 12 * 60 + 30), '11:00 am – 12:30 pm')
})

test('wall schedule: formatStaffNames joins names and falls back to Unassigned', () => {
  assert.equal(w.formatStaffNames([]), 'Unassigned')
  assert.equal(w.formatStaffNames(['Ms. Lopez']), 'Ms. Lopez')
  assert.equal(w.formatStaffNames(['Ms. Lopez', 'Mr. Chen']), 'Ms. Lopez & Mr. Chen')
  assert.equal(w.formatStaffNames(['A', 'B', 'C']), 'A, B & C')
})

test('wall schedule: classroom view groups sessions into named blocks with staff and real time ranges', () => {
  const schedule = w.buildWallSchedule(
    [
      session('a', { startMin: 8 * 60, endMin: 8 * 60 + 20, title: 'Welcome' }), // Arrival
      session('b', { startMin: 9 * 60, endMin: 10 * 60 + 30, staff: ['Ms. Lopez'] }), // Morning
      session('c', { startMin: 9 * 60 + 15, endMin: 10 * 60, staff: ['Mr. Chen'] }), // Morning
      session('d', { startMin: 13 * 60, endMin: 14 * 60, title: 'Geography', staff: ['Ms. Lopez'] }), // Afternoon
    ],
    { date: '2026-11-16' },
  )
  assert.equal(schedule.view, 'classroom')
  assert.equal(schedule.columns.length, 1)
  const column = schedule.columns[0]
  assert.equal(column.label, 'Explorers')
  assert.deepEqual(
    column.blocks.map((b) => b.name),
    ['Arrival', 'Morning Work Cycle', 'Snack / Outdoor', 'Afternoon Work Cycle', 'Dismissal'],
  )

  const arrival = column.blocks[0]
  assert.equal(arrival.empty, false)
  assert.deepEqual(arrival.sessions.map((s) => s.id), ['a'])

  const morning = column.blocks[1]
  assert.deepEqual(morning.sessions.map((s) => s.id), ['b', 'c'])
  // Real span: earliest start 9:00 to latest end 10:30.
  assert.equal(morning.timeRange, '9:00 – 10:30 am')
  // Distinct staff in first-seen order.
  assert.deepEqual(morning.staff, ['Ms. Lopez', 'Mr. Chen'])
  assert.equal(morning.staffLabel, 'Ms. Lopez & Mr. Chen')

  // Snack block has nothing: it still appears, marked empty with its template range.
  const snack = column.blocks[2]
  assert.equal(snack.empty, true)
  assert.equal(snack.sessions.length, 0)
  assert.equal(snack.staffLabel, 'Unassigned')
  assert.equal(snack.timeRange, '11:00 am – 12:00 pm')

  assert.equal(column.blocks[3].empty, false)
})

test('wall schedule: staff view makes one column per staff member and shares a session across guides', () => {
  const schedule = w.buildWallSchedule(
    [
      session('b', { startMin: 9 * 60, endMin: 10 * 60, staff: ['Ms. Lopez', 'Mr. Chen'] }),
      session('e', { startMin: 13 * 60, endMin: 14 * 60, staff: ['Mr. Chen'], classroom: 'Builders' }),
      session('f', { startMin: 8 * 60, endMin: 8 * 60 + 15, staff: [] }), // no guide
    ],
    { view: 'staff', date: '2026-11-16' },
  )
  assert.equal(schedule.view, 'staff')
  const keys = schedule.columns.map((c) => c.key)
  assert.deepEqual(keys, ['Mr. Chen', 'Ms. Lopez', 'Unassigned'])

  const chen = schedule.columns.find((c) => c.key === 'Mr. Chen')
  // Chen appears in the shared morning session and his own afternoon one.
  assert.deepEqual(chen.blocks[1].sessions.map((s) => s.id), ['b'])
  assert.deepEqual(chen.blocks[3].sessions.map((s) => s.id), ['e'])

  const lopez = schedule.columns.find((c) => c.key === 'Ms. Lopez')
  assert.deepEqual(lopez.blocks[1].sessions.map((s) => s.id), ['b'])

  const unassigned = schedule.columns.find((c) => c.key === 'Unassigned')
  assert.deepEqual(unassigned.blocks[0].sessions.map((s) => s.id), ['f'])
})

test('wall schedule: a date filter keeps only the chosen day', () => {
  const schedule = w.buildWallSchedule(
    [
      session('a', { date: '2026-11-16' }),
      session('b', { date: '2026-11-17' }),
    ],
    { date: '2026-11-17' },
  )
  assert.equal(schedule.date, '2026-11-17')
  assert.equal(schedule.columns.length, 1)
  assert.deepEqual(
    schedule.columns[0].blocks.flatMap((b) => b.sessions.map((s) => s.id)),
    ['b'],
  )
})

test('wall schedule: empty input yields no columns but still carries the block names', () => {
  const schedule = w.buildWallSchedule([])
  assert.deepEqual(schedule.columns, [])
  assert.deepEqual(schedule.blockNames, [
    'Arrival',
    'Morning Work Cycle',
    'Snack / Outdoor',
    'Afternoon Work Cycle',
    'Dismissal',
  ])
  const blank = w.emptyWallSchedule({ view: 'staff' })
  assert.equal(blank.view, 'staff')
  assert.deepEqual(blank.columns, [])
  assert.equal(blank.blockNames.length, 5)
})

test('wall schedule: the component is print-ready, landscape, and sparkle-free', () => {
  const source = fs.readFileSync(file('src/components/schedule/WallSchedule.tsx'), 'utf8')
  assert.match(source, /@media print/, 'needs a print stylesheet')
  assert.match(source, /@page\s*\{[^}]*size:\s*letter\s+landscape/, 'needs a landscape @page rule')
  assert.match(source, /print:hidden/, 'chrome must be hidden on print')
  assert.match(source, /visibility:\s*hidden/, 'visibility-based print isolation')
  assert.match(source, /window\.print\(\)/, 'has a print trigger')
  assert.doesNotMatch(source, /Sparkles|Sparkle|Wand2|Wand|✨/, 'no forbidden sparkle/wand icons')
})

// ============================================================================
// (3) Audience tags: filtering + CSV export
// ============================================================================

const at = loadTypescript(file('src/lib/audience-tags.ts'))

const makeContact = (overrides = {}) => ({
  name: overrides.name ?? 'Maya Rivera',
  email: overrides.email ?? 'maya@example.test',
  phone: overrides.phone ?? '555-0192',
  audience: overrides.audience ?? 'current_family',
  ...overrides,
})

test('audience tags: AUDIENCE_TAGS exposes all five labels in display order', () => {
  assert.deepEqual(Object.values(at.AUDIENCE_TAGS), [
    'Current Family',
    'Prospective',
    'Alumni',
    'Grant / Donor',
    'Community Partner',
  ])
  assert.deepEqual(at.AUDIENCE_TAG_VALUES, [
    'current_family',
    'prospective',
    'alumni',
    'grant_donor',
    'community_partner',
  ])
  assert.equal(at.AUDIENCE_TAGS.current_family, 'Current Family')
  assert.equal(at.AUDIENCE_TAGS.grant_donor, 'Grant / Donor')
  assert.equal(at.AUDIENCE_TAGS.community_partner, 'Community Partner')
})

test('audience tags: audienceLabel resolves known values and falls back to Current Family', () => {
  assert.equal(at.audienceLabel('prospective'), 'Prospective')
  assert.equal(at.audienceLabel('alumni'), 'Alumni')
  assert.equal(at.audienceLabel('spaceship'), 'Current Family')
  assert.equal(at.audienceLabel(null), 'Current Family')
  assert.equal(at.audienceLabel(undefined), 'Current Family')
})

test('audience tags: filterByAudience returns all for null/undefined/all', () => {
  const list = [
    makeContact({ audience: 'current_family' }),
    makeContact({ audience: 'alumni' }),
  ]
  assert.equal(at.filterByAudience(list, null).length, 2)
  assert.equal(at.filterByAudience(list, undefined).length, 2)
  assert.equal(at.filterByAudience(list, 'all').length, 2)
})

test('audience tags: filterByAudience filters by tag and treats missing audience as current_family', () => {
  const list = [
    makeContact({ name: 'Current', audience: 'current_family' }),
    makeContact({ name: 'Untagged', audience: undefined }),
    makeContact({ name: 'Alum', audience: 'alumni' }),
    makeContact({ name: 'Donor', audience: 'grant_donor' }),
  ]
  const current = at.filterByAudience(list, 'current_family')
  assert.deepEqual(
    current.map((c) => c.name).sort(),
    ['Current', 'Untagged'],
  )
  const alumni = at.filterByAudience(list, 'alumni')
  assert.equal(alumni.length, 1)
  assert.equal(alumni[0].name, 'Alum')
})

test('audience tags: exportContactsCsv writes a header and one row per contact', () => {
  const csv = at.exportContactsCsv([
    makeContact({ name: 'Maya Rivera', email: 'maya@example.test', phone: '555-0192', audience: 'current_family' }),
    makeContact({ name: 'Leo Patel', email: 'leo@example.test', phone: '555-0007', audience: 'alumni' }),
  ])
  const lines = csv.split('\n')
  assert.equal(lines[0], 'Name,Email,Phone,Audience')
  assert.equal(lines[1], 'Maya Rivera,maya@example.test,555-0192,Current Family')
  assert.equal(lines[2], 'Leo Patel,leo@example.test,555-0007,Alumni')
})

test('audience tags: exportContactsCsv filters by tag before emitting rows', () => {
  const csv = at.exportContactsCsv(
    [
      makeContact({ name: 'Keep', audience: 'prospective' }),
      makeContact({ name: 'Drop', audience: 'alumni' }),
    ],
    'prospective',
  )
  const lines = csv.split('\n')
  assert.equal(lines.length, 2)
  assert.ok(lines[1].startsWith('Keep,'))
  assert.ok(lines[1].endsWith(',Prospective'))
})

test('audience tags: exportContactsCsv quotes fields with commas, quotes and newlines', () => {
  const csv = at.exportContactsCsv([
    makeContact({ name: 'Smith, Jr.', email: 'Say "hi"\nthen call', phone: '555' }),
  ])
  const row = csv.split('\n').slice(1).join('\n')
  assert.ok(row.includes('"Smith, Jr."'), 'name with comma is quoted')
  assert.ok(row.includes('"Say ""hi""\nthen call"'), 'field with quote + newline is escaped')
})

test('audience tags: exportContactsCsv returns just the header for an empty list', () => {
  assert.equal(at.exportContactsCsv([]), 'Name,Email,Phone,Audience')
})
