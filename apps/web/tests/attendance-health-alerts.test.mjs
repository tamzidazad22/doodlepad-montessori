import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const health = loadTypescript(file('src/lib/attendance-health-alerts.ts'))

// ---------------------------------------------------------------------------
// Clean / Uncluttered Roster (Students with zero health notes)
// ---------------------------------------------------------------------------

test('deriveHealthAlerts returns empty list for students without health notes (zero clutter)', () => {
  const cleanStudent = {
    id: 's-1',
    first_name: 'Maya',
    last_name: 'Lin',
    grade_level: '2',
  }

  const alerts = health.deriveHealthAlerts(cleanStudent)
  assert.deepEqual(alerts, [])
  assert.equal(health.hasHealthAlerts(cleanStudent), false)
  assert.equal(health.formatHealthAlertSummary(cleanStudent), null)
})

test('deriveHealthAlerts handles null, undefined, and empty string fields cleanly', () => {
  assert.deepEqual(health.deriveHealthAlerts(null), [])
  assert.deepEqual(health.deriveHealthAlerts(undefined), [])

  const emptyStudent = {
    allergies: '   ',
    medical_notes: null,
    medicalNotes: undefined,
    special_considerations: '',
    notes: '   ',
    carries_epipen: false,
  }

  assert.deepEqual(health.deriveHealthAlerts(emptyStudent), [])
  assert.equal(health.hasHealthAlerts(emptyStudent), false)
  assert.equal(health.formatHealthAlertSummary(emptyStudent), null)
})

// ---------------------------------------------------------------------------
// Allergy Alerts & Severity Flagging
// ---------------------------------------------------------------------------

test('deriveHealthAlerts flags severe peanut allergy with critical severity pill', () => {
  const student = {
    first_name: 'Leo',
    last_name: 'Vance',
    allergies: 'Peanuts',
  }

  const alerts = health.deriveHealthAlerts(student)
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].id, 'allergy')
  assert.equal(alerts[0].label, '⚠ Allergy: Peanuts')
  assert.equal(alerts[0].severity, 'critical')
  assert.equal(alerts[0].category, 'allergy')
  assert.equal(health.hasHealthAlerts(student), true)
})

test('deriveHealthAlerts cleans repetitive prefixes in allergy labels', () => {
  const cases = [
    { input: 'Allergy: Shellfish', expected: '⚠ Allergy: Shellfish' },
    { input: 'Allergic to tree nuts', expected: '⚠ Allergy: Tree nuts' },
    { input: 'Known allergies: Dairy', expected: '⚠ Allergy: Dairy' },
    { input: 'Severe peanut allergy', expected: '⚠ Allergy: Peanuts' },
  ]

  for (const c of cases) {
    const alerts = health.deriveHealthAlerts({ allergies: c.input })
    assert.equal(alerts.length, 1)
    assert.equal(alerts[0].label, c.expected)
  }
})

test('deriveHealthAlerts flags mild allergies with warning (amber) severity', () => {
  const student = {
    allergies: 'Strawberries',
  }

  const alerts = health.deriveHealthAlerts(student)
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].label, '⚠ Allergy: Strawberries')
  assert.equal(alerts[0].severity, 'warning')
})

test('deriveHealthAlerts truncates excessively long allergy descriptions gracefully', () => {
  const longAllergy = 'Very long list of seasonal tree pollen, ragweed, dust mites, and animal dander'
  const formatted = health.formatAllergyBadgeLabel(longAllergy)
  assert.ok(formatted.length <= 35)
  assert.ok(formatted.endsWith('…'))
})

// ---------------------------------------------------------------------------
// EpiPen on File Badging
// ---------------------------------------------------------------------------

test('deriveHealthAlerts flags EpiPen on file with critical red alert', () => {
  const student = {
    first_name: 'Amara',
    last_name: 'Diallo',
    carries_epipen: true,
    epipen_location: 'Classroom First-Aid Kit',
  }

  const alerts = health.deriveHealthAlerts(student)
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].id, 'epipen')
  assert.equal(alerts[0].label, '⚠ EpiPen on file')
  assert.equal(alerts[0].severity, 'critical')
  assert.match(alerts[0].detail, /Classroom First-Aid Kit/)
})

test('deriveHealthAlerts detects carriesEpipen camelCase property from field trip roster', () => {
  const student = {
    carriesEpipen: true,
    epipenLocation: 'Front Office Red Bin',
  }

  const alerts = health.deriveHealthAlerts(student)
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].label, '⚠ EpiPen on file')
  assert.equal(alerts[0].severity, 'critical')
  assert.match(alerts[0].detail, /Front Office Red Bin/)
})

test('deriveHealthAlerts creates distinct badges for student with both EpiPen and Allergy', () => {
  const student = {
    allergies: 'Severe peanut and walnut allergy',
    carries_epipen: true,
    epipen_location: 'Backpack side pouch',
  }

  const alerts = health.deriveHealthAlerts(student)
  assert.equal(alerts.length, 2)

  const epipenAlert = alerts.find((a) => a.category === 'epipen')
  const allergyAlert = alerts.find((a) => a.category === 'allergy')

  assert.ok(epipenAlert)
  assert.equal(epipenAlert.label, '⚠ EpiPen on file')
  assert.equal(epipenAlert.severity, 'critical')

  assert.ok(allergyAlert)
  assert.equal(allergyAlert.severity, 'critical')
  assert.match(allergyAlert.label, /⚠ Allergy:/)
})

// ---------------------------------------------------------------------------
// Medical Notes & Special Considerations
// ---------------------------------------------------------------------------

test('deriveHealthAlerts flags asthma with specific Medical: Asthma pill', () => {
  const student = {
    medical_notes: 'Childhood asthma, carries rescue albuterol inhaler',
  }

  const alerts = health.deriveHealthAlerts(student)
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].id, 'medical-note')
  assert.equal(alerts[0].label, '⚠ Medical: Asthma')
  assert.equal(alerts[0].severity, 'critical') // 'rescue inhaler' keyword triggers critical
})

test('deriveHealthAlerts flags general medical notes with warning severity', () => {
  const student = {
    medical_notes: 'Requires ear drops after swimming lessons',
  }

  const alerts = health.deriveHealthAlerts(student)
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].label, 'Medical note')
  assert.equal(alerts[0].severity, 'warning')
  assert.equal(alerts[0].detail, 'Requires ear drops after swimming lessons')
})

test('deriveHealthAlerts handles special_considerations cleanly', () => {
  const student = {
    special_considerations: 'Sensory sensitivity to loud indoor bell',
  }

  const alerts = health.deriveHealthAlerts(student)
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].label, 'Medical note')
  assert.equal(alerts[0].category, 'special_consideration')
})

// ---------------------------------------------------------------------------
// Fallback Extraction from Free-form Student Notes
// ---------------------------------------------------------------------------

test('deriveHealthAlerts extracts allergy note from free-form student notes field', () => {
  const student = {
    notes: 'Admitted Nov 2026. Allergy: Dairy. Pickup by aunt on Thursdays.',
  }

  const alerts = health.deriveHealthAlerts(student)
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].id, 'allergy')
  assert.equal(alerts[0].label, '⚠ Allergy: Dairy')
})

test('deriveHealthAlerts flags medical notes from general notes when dedicated field is empty', () => {
  const student = {
    notes: 'Takes daily medication at lunchtime with water.',
  }

  const alerts = health.deriveHealthAlerts(student)
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].label, 'Medical note')
  assert.equal(alerts[0].category, 'medical')
})

test('deriveHealthAlerts does NOT trigger health alert for general administrative or onboarding notes', () => {
  const cases = [
    'Loves building blocks and LEGO',
    'Transitioning from Montessori environment',
    'Sibling enrolled in Grade 3',
    'Arrives by bicycle with older brother',
    'Enjoys quiet reading corner and drawing',
    'Parent requested extra math worksheets',
  ]

  for (const note of cases) {
    const student = {
      id: 'stu-non-med',
      first_name: 'Alex',
      last_name: 'Rivera',
      notes: note,
      medical_notes: null,
    }
    const alerts = health.deriveHealthAlerts(student)
    assert.deepEqual(alerts, [], `General note "${note}" should not trigger health alerts`)
    assert.equal(health.hasHealthAlerts(student), false)
  }
})

test('deriveHealthAlerts ignores general notes when medical_notes is null and notes has no medical keywords', () => {
  const student = {
    first_name: 'Sam',
    last_name: 'Taylor',
    notes: 'Transferred from previous campus. Very enthusiastic about science.',
    medical_notes: null,
    allergies: null,
  }
  const alerts = health.deriveHealthAlerts(student)
  assert.deepEqual(alerts, [])
})

// ---------------------------------------------------------------------------
// Summary Formatting for Screen Readers / Tooltips
// ---------------------------------------------------------------------------

test('formatHealthAlertSummary combines multiple alerts into single readable string', () => {
  const student = {
    allergies: 'Tree nuts',
    carries_epipen: true,
    medical_notes: 'Mild asthma',
  }

  const summary = health.formatHealthAlertSummary(student)
  assert.ok(summary)
  assert.match(summary, /Epinephrine auto-injector/)
  assert.match(summary, /Tree nuts/)
  assert.match(summary, /Mild asthma/)
})
