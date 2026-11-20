import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SHOWCASE_FEATURES,
  SHOWCASE_SEGMENT_SECONDS,
  getShowcaseFeature,
  getAdjacentShowcaseFeature,
  formatShowcaseTimecode,
} from '../src/lib/marketing-showcase.ts'

const REQUIRED_FIELDS = [
  'id',
  'number',
  'tabLabel',
  'shortLabel',
  'route',
  'pageTitle',
  'pageDescription',
  'valueRibbon',
  'sidebarLabel',
  'accent',
]

test('SHOWCASE_FEATURES has exactly 4 modules', () => {
  assert.equal(SHOWCASE_FEATURES.length, 4)
})

test('SHOWCASE_FEATURES contains the 4 expected module ids in order', () => {
  const ids = SHOWCASE_FEATURES.map((f) => f.id)
  assert.deepEqual(ids, ['attendance', 'billing', 'schedule', 'copilot'])
})

test('all modules have required fields with non-empty values', () => {
  for (const feature of SHOWCASE_FEATURES) {
    for (const field of REQUIRED_FIELDS) {
      assert.ok(
        feature[field] !== undefined && feature[field] !== '',
        `feature "${feature.id}" must have a non-empty "${field}"`,
      )
    }
  }
})

test('all module routes are relative paths matching /id', () => {
  for (const feature of SHOWCASE_FEATURES) {
    assert.match(feature.route, /^\/[a-z]+$/, `route for "${feature.id}" must be a relative path`)
    assert.equal(feature.route, `/${feature.id}`)
  }
})

test('all module accent values are valid', () => {
  const valid = new Set(['emerald', 'blue', 'violet'])
  for (const feature of SHOWCASE_FEATURES) {
    assert.ok(valid.has(feature.accent), `feature "${feature.id}" accent must be emerald|blue|violet`)
  }
})

test('getShowcaseFeature returns the correct feature by id', () => {
  for (const feature of SHOWCASE_FEATURES) {
    const found = getShowcaseFeature(feature.id)
    assert.ok(found, `getShowcaseFeature("${feature.id}") must return a feature`)
    assert.equal(found.id, feature.id)
  }
})

test('getShowcaseFeature returns undefined for an invalid id', () => {
  assert.equal(getShowcaseFeature('nonexistent'), undefined)
  assert.equal(getShowcaseFeature(''), undefined)
  assert.equal(getShowcaseFeature('dashboard'), undefined)
})

test('getAdjacentShowcaseFeature navigates forward through all modules', () => {
  assert.equal(getAdjacentShowcaseFeature('attendance', 1), 'billing')
  assert.equal(getAdjacentShowcaseFeature('billing', 1), 'schedule')
  assert.equal(getAdjacentShowcaseFeature('schedule', 1), 'copilot')
})

test('getAdjacentShowcaseFeature wraps forward from last to first', () => {
  assert.equal(getAdjacentShowcaseFeature('copilot', 1), 'attendance')
})

test('getAdjacentShowcaseFeature navigates backward through all modules', () => {
  assert.equal(getAdjacentShowcaseFeature('copilot', -1), 'schedule')
  assert.equal(getAdjacentShowcaseFeature('schedule', -1), 'billing')
  assert.equal(getAdjacentShowcaseFeature('billing', -1), 'attendance')
})

test('getAdjacentShowcaseFeature wraps backward from first to last', () => {
  assert.equal(getAdjacentShowcaseFeature('attendance', -1), 'copilot')
})

test('SHOWCASE_SEGMENT_SECONDS is 7', () => {
  assert.equal(SHOWCASE_SEGMENT_SECONDS, 7)
})

test('formatShowcaseTimecode formats timecode for first segment at 0s', () => {
  const result = formatShowcaseTimecode(0, 0)
  assert.equal(result, '0:00 / 0:28')
})

test('formatShowcaseTimecode formats timecode mid-first segment', () => {
  const result = formatShowcaseTimecode(0, 4)
  assert.equal(result, '0:04 / 0:28')
})

test('formatShowcaseTimecode formats timecode at start of second segment', () => {
  const result = formatShowcaseTimecode(1, 0)
  assert.equal(result, '0:07 / 0:28')
})

test('formatShowcaseTimecode formats timecode mid-second segment', () => {
  const result = formatShowcaseTimecode(1, 3)
  assert.equal(result, '0:10 / 0:28')
})

test('formatShowcaseTimecode formats timecode at start of last segment', () => {
  const result = formatShowcaseTimecode(3, 0)
  assert.equal(result, '0:21 / 0:28')
})

test('formatShowcaseTimecode clamps elapsed to total duration', () => {
  const result = formatShowcaseTimecode(3, 100)
  assert.equal(result, '0:28 / 0:28')
})

test('formatShowcaseTimecode clamps negative elapsed to 0', () => {
  const result = formatShowcaseTimecode(0, -5)
  assert.equal(result, '0:00 / 0:28')
})

test('total tour duration equals 4 segments × 7 seconds = 28 seconds', () => {
  assert.equal(SHOWCASE_FEATURES.length * SHOWCASE_SEGMENT_SECONDS, 28)
})
