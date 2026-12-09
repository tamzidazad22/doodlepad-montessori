import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const df = loadTypescript(fileURLToPath(new URL('../src/lib/daily-feed.ts', import.meta.url)))

test('validateDailyFeedPayload accepts valid meal entry', () => {
  const result = df.validateDailyFeedPayload({
    class_id: 'class_sunflowers',
    entry_type: 'meal',
    title: 'Morning Snack',
    student_ids: ['child_maya', 'child_leo'],
    metadata: {
      meal_type: 'snack',
      amount_consumed: 'all',
      notes: 'Organic blueberries and oat cookies',
    },
  })

  assert.equal(result.valid, true)
  assert.equal(result.value.class_id, 'class_sunflowers')
  assert.equal(result.value.entry_type, 'meal')
  assert.equal(result.value.title, 'Morning Snack')
  assert.deepEqual(result.value.student_ids, ['child_maya', 'child_leo'])
  assert.equal(result.value.metadata.meal_type, 'snack')
  assert.equal(result.value.metadata.amount_consumed, 'all')
})

test('validateDailyFeedPayload accepts valid nap entry', () => {
  const result = df.validateDailyFeedPayload({
    class_id: 'class_sunflowers',
    entry_type: 'nap',
    title: 'Afternoon Rest Period',
    metadata: {
      start_time: '12:45',
      end_time: '14:15',
      duration_minutes: 90,
      quality: 'sound',
    },
  })

  assert.equal(result.valid, true)
  assert.equal(result.value.entry_type, 'nap')
  assert.equal(result.value.metadata.duration_minutes, 90)
  assert.equal(result.value.metadata.quality, 'sound')
})

test('validateDailyFeedPayload accepts valid potty entry', () => {
  const result = df.validateDailyFeedPayload({
    class_id: 'class_sunflowers',
    entry_type: 'potty',
    title: 'Routine Toilet Visit',
    student_ids: ['child_maya'],
    metadata: {
      event_type: 'toilet',
      result: 'bm',
      time: '10:30 AM',
    },
  })

  assert.equal(result.valid, true)
  assert.equal(result.value.metadata.event_type, 'toilet')
  assert.equal(result.value.metadata.result, 'bm')
})

test('validateDailyFeedPayload accepts valid milestone entry', () => {
  const result = df.validateDailyFeedPayload({
    class_id: 'class_sunflowers',
    entry_type: 'milestone',
    title: 'Poured liquid with ceramic pitcher without spilling',
    student_ids: ['child_maya'],
    metadata: {
      domain: 'practical_life',
      standard_title: 'Pouring Exercises',
      rating: 'mastered',
    },
  })

  assert.equal(result.valid, true)
  assert.equal(result.value.metadata.domain, 'practical_life')
  assert.equal(result.value.metadata.standard_title, 'Pouring Exercises')
})

test('validateDailyFeedPayload accepts valid activity and photo entries', () => {
  const activityResult = df.validateDailyFeedPayload({
    class_id: 'class_sunflowers',
    entry_type: 'activity',
    title: 'Nature Walk & Pinecone Collection',
    metadata: {
      category: 'outdoor_nature',
    },
  })
  assert.equal(activityResult.valid, true)
  assert.equal(activityResult.value.metadata.category, 'outdoor_nature')

  const photoResult = df.validateDailyFeedPayload({
    class_id: 'class_sunflowers',
    entry_type: 'photo',
    title: 'Building Geometric Solids Tower',
    media_url: 'https://images.unsplash.com/photo-1587654780291-39c9404d746b?auto=format&fit=crop&w=1200&q=80',
    metadata: {
      caption: 'Focused concentration on balancing cubes',
    },
  })
  assert.equal(photoResult.valid, true)
  assert.equal(photoResult.value.media_url.includes('unsplash'), true)
})

test('validateDailyFeedPayload rejects missing or malformed inputs', () => {
  assert.equal(df.validateDailyFeedPayload(null).valid, false)
  assert.equal(df.validateDailyFeedPayload('string').valid, false)

  // Missing class_id and title
  const missingFields = df.validateDailyFeedPayload({
    entry_type: 'meal',
    meal_type: 'lunch',
    amount_consumed: 'all',
  })
  assert.equal(missingFields.valid, false)
  assert.ok(missingFields.errors.some((e) => e.includes('class_id')))
  assert.ok(missingFields.errors.some((e) => e.includes('title')))

  // Invalid entry_type
  const invalidType = df.validateDailyFeedPayload({
    class_id: 'class_1',
    title: 'Testing',
    entry_type: 'unknown_type',
  })
  assert.equal(invalidType.valid, false)
  assert.ok(invalidType.errors.some((e) => e.includes('entry_type')))

  // Invalid meal enum
  const invalidMeal = df.validateDailyFeedPayload({
    class_id: 'class_1',
    title: 'Snack Time',
    entry_type: 'meal',
    metadata: {
      meal_type: 'midnight_feast',
      amount_consumed: 'excessive',
    },
  })
  assert.equal(invalidMeal.valid, false)

  // Invalid potty enum
  const invalidPotty = df.validateDailyFeedPayload({
    class_id: 'class_1',
    title: 'Potty check',
    entry_type: 'potty',
    metadata: {
      event_type: 'bush',
      result: 'unknown',
    },
  })
  assert.equal(invalidPotty.valid, false)

  // Missing standard_title for milestone
  const invalidMilestone = df.validateDailyFeedPayload({
    class_id: 'class_1',
    title: 'Milestone observation',
    entry_type: 'milestone',
    metadata: {
      domain: 'practical_life',
    },
  })
  assert.equal(invalidMilestone.valid, false)
  assert.ok(invalidMilestone.errors.some((e) => e.includes('standard_title')))
})

test('filterDailyFeedForChild returns appropriate entries', () => {
  const sampleEntries = [
    {
      id: 'entry_class_wide',
      student_ids: [],
      title: 'Class Morning Circle',
      entry_type: 'activity',
      timestamp: '2026-11-21T09:00:00Z',
    },
    {
      id: 'entry_maya_only',
      student_ids: ['child_maya'],
      title: 'Maya Nap',
      entry_type: 'nap',
      timestamp: '2026-11-21T13:00:00Z',
    },
    {
      id: 'entry_leo_only',
      student_ids: ['child_leo'],
      title: 'Leo Milestone',
      entry_type: 'milestone',
      timestamp: '2026-11-21T10:00:00Z',
    },
    {
      id: 'entry_group',
      student_ids: ['child_maya', 'child_leo'],
      title: 'Duo art project',
      entry_type: 'activity',
      timestamp: '2026-11-21T11:00:00Z',
    },
    {
      id: 'entry_all_tag',
      student_ids: ['all'],
      title: 'All class photo',
      entry_type: 'photo',
      timestamp: '2026-11-21T15:00:00Z',
    },
  ]

  // Filtering for Maya should include class_wide, maya_only, group, and all_tag
  const mayaFeed = df.filterDailyFeedForChild(sampleEntries, 'child_maya')
  const mayaIds = mayaFeed.map((e) => e.id)
  assert.deepEqual(mayaIds, ['entry_class_wide', 'entry_maya_only', 'entry_group', 'entry_all_tag'])

  // Filtering for Leo should include class_wide, leo_only, group, and all_tag
  const leoFeed = df.filterDailyFeedForChild(sampleEntries, 'child_leo')
  const leoIds = leoFeed.map((e) => e.id)
  assert.deepEqual(leoIds, ['entry_class_wide', 'entry_leo_only', 'entry_group', 'entry_all_tag'])

  // Unspecified child or 'all' returns all entries
  assert.equal(df.filterDailyFeedForChild(sampleEntries, 'all').length, 5)
  assert.equal(df.filterDailyFeedForChild(sampleEntries, null).length, 5)
})

test('aggregateDailySummary tallies naps, meals, potty, activities, and photos accurately', () => {
  const targetDate = '2026-11-21'
  const entries = [
    {
      id: '1',
      student_ids: ['child_maya'],
      entry_type: 'meal',
      title: 'Morning Breakfast',
      timestamp: '2026-11-21T08:30:00Z',
      metadata: { meal_type: 'breakfast', amount_consumed: 'all', notes: 'Avocado toast' },
    },
    {
      id: '2',
      student_ids: ['child_maya'],
      entry_type: 'nap',
      title: 'Morning Snooze',
      timestamp: '2026-11-21T10:00:00Z',
      metadata: { start_time: '10:00', end_time: '10:45', duration_minutes: 45, quality: 'sound' },
    },
    {
      id: '3',
      student_ids: ['child_maya'],
      entry_type: 'nap',
      title: 'Afternoon Rest',
      timestamp: '2026-11-21T13:00:00Z',
      metadata: { start_time: '13:00', end_time: '14:30', duration_minutes: 90, quality: 'sound' },
    },
    {
      id: '4',
      student_ids: ['child_maya'],
      entry_type: 'potty',
      title: 'Bathroom Visit',
      timestamp: '2026-11-21T11:00:00Z',
      metadata: { event_type: 'toilet', result: 'bm', time: '11:00' },
    },
    {
      id: '5',
      student_ids: ['child_maya'],
      entry_type: 'potty',
      title: 'Afternoon Potty',
      timestamp: '2026-11-21T15:00:00Z',
      metadata: { event_type: 'diaper', result: 'wet', time: '15:00' },
    },
    {
      id: '6',
      student_ids: ['child_maya'],
      entry_type: 'activity',
      title: 'Sensorial Sound Cylinders',
      timestamp: '2026-11-21T11:30:00Z',
      metadata: { category: 'free_work' },
    },
    {
      id: '7',
      student_ids: ['child_maya'],
      entry_type: 'milestone',
      title: 'Letter recognition M and S',
      timestamp: '2026-11-21T14:45:00Z',
      metadata: { domain: 'language', standard_title: 'Sandpaper Letters' },
    },
    {
      id: '8',
      student_ids: ['child_maya'],
      entry_type: 'photo',
      title: 'Reading Corner Joy',
      timestamp: '2026-11-21T16:00:00Z',
      media_url: 'https://images.unsplash.com/sample.jpg',
      metadata: {},
    },
    // Another date (should be excluded)
    {
      id: '9',
      student_ids: ['child_maya'],
      entry_type: 'nap',
      title: 'Yesterday Nap',
      timestamp: '2026-11-20T13:00:00Z',
      metadata: { duration_minutes: 120 },
    },
  ]

  const summary = df.aggregateDailySummary(entries, 'child_maya', targetDate)

  assert.equal(summary.date, '2026-11-21')
  assert.equal(summary.entryCount, 8)
  assert.equal(summary.napCount, 2)
  assert.equal(summary.totalNapMinutes, 135) // 45 + 90
  assert.equal(summary.mealCount, 1)
  assert.equal(summary.meals[0].meal_type, 'breakfast')
  assert.equal(summary.meals[0].amount_consumed, 'all')
  assert.equal(summary.pottyCount, 2)
  assert.equal(summary.pottyResults.bm, 1)
  assert.equal(summary.pottyResults.wet, 1)
  assert.equal(summary.pottyResults.dry, 0)
  assert.equal(summary.activityCount, 1)
  assert.equal(summary.milestoneCount, 1)
  assert.equal(summary.photoCount, 1)
  assert.equal(summary.photos.length, 1)
  assert.equal(summary.firstActivityTime, '2026-11-21T08:30:00Z')
  assert.equal(summary.lastActivityTime, '2026-11-21T16:00:00Z')
})

test('all DEMO_DAILY_FEED_ENTRIES pass validation', () => {
  assert.ok(Array.isArray(df.DEMO_DAILY_FEED_ENTRIES))
  assert.ok(df.DEMO_DAILY_FEED_ENTRIES.length >= 5)

  for (const entry of df.DEMO_DAILY_FEED_ENTRIES) {
    const res = df.validateDailyFeedPayload(entry)
    assert.equal(res.valid, true, `Demo entry ${entry.id} failed validation: ${res.errors?.join(', ')}`)
  }
})
