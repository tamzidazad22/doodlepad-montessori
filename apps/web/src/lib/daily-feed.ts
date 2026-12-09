export type DailyFeedEntryType = 'meal' | 'nap' | 'potty' | 'milestone' | 'activity' | 'photo'

export type MealType = 'breakfast' | 'lunch' | 'snack'
export type MealAmountConsumed = 'all' | 'most' | 'some' | 'none'

export interface MealMetadata {
  meal_type: MealType
  amount_consumed: MealAmountConsumed
  notes?: string
}

export type NapQuality = 'sound' | 'restless' | 'short'

export interface NapMetadata {
  start_time: string
  end_time: string
  duration_minutes: number
  quality: NapQuality
}

export type PottyEventType = 'toilet' | 'diaper'
export type PottyResult = 'wet' | 'bm' | 'both' | 'dry'

export interface PottyMetadata {
  event_type: PottyEventType
  result: PottyResult
  time: string
}

export type MilestoneDomain = 'practical_life' | 'sensorial' | 'language' | 'math' | 'social'

export interface MilestoneMetadata {
  domain: MilestoneDomain
  standard_title: string
  rating?: string
}

export type ActivityCategory = 'circle_time' | 'outdoor_nature' | 'art' | 'stem' | 'free_work'

export interface ActivityMetadata {
  category: ActivityCategory
}

export interface PhotoMetadata {
  caption?: string
  tags?: string[]
}

export type DailyFeedMetadata =
  | MealMetadata
  | NapMetadata
  | PottyMetadata
  | MilestoneMetadata
  | ActivityMetadata
  | PhotoMetadata
  | Record<string, unknown>

export interface DailyFeedEntry {
  id: string
  school_id: string
  class_id: string
  student_ids: string[]
  entry_type: DailyFeedEntryType
  timestamp: string
  author_id: string
  title: string
  description: string
  media_url?: string
  metadata: Record<string, any>
  created_at?: string
  updated_at?: string
}

export interface DailySummary {
  date: string
  childId?: string
  totalNapMinutes: number
  napCount: number
  mealCount: number
  meals: Array<{
    meal_type: MealType
    amount_consumed: MealAmountConsumed
    title: string
    notes?: string
    timestamp: string
  }>
  pottyCount: number
  pottyEvents: Array<{
    event_type: PottyEventType
    result: PottyResult
    time: string
  }>
  pottyResults: {
    wet: number
    bm: number
    both: number
    dry: number
  }
  activityCount: number
  activities: Array<{
    title: string
    category: ActivityCategory | string
    timestamp: string
  }>
  milestoneCount: number
  milestones: Array<{
    domain: MilestoneDomain | string
    standard_title: string
    rating?: string
    timestamp: string
  }>
  photoCount: number
  photos: string[]
  firstActivityTime?: string
  lastActivityTime?: string
  entryCount: number
}

const VALID_ENTRY_TYPES = new Set<DailyFeedEntryType>([
  'meal',
  'nap',
  'potty',
  'milestone',
  'activity',
  'photo',
])

const VALID_MEAL_TYPES = new Set<MealType>(['breakfast', 'lunch', 'snack'])
const VALID_MEAL_AMOUNTS = new Set<MealAmountConsumed>(['all', 'most', 'some', 'none'])
const VALID_NAP_QUALITIES = new Set<NapQuality>(['sound', 'restless', 'short'])
const VALID_POTTY_EVENT_TYPES = new Set<PottyEventType>(['toilet', 'diaper'])
const VALID_POTTY_RESULTS = new Set<PottyResult>(['wet', 'bm', 'both', 'dry'])
const VALID_MILESTONE_DOMAINS = new Set<MilestoneDomain>([
  'practical_life',
  'sensorial',
  'language',
  'math',
  'social',
])
const VALID_ACTIVITY_CATEGORIES = new Set<ActivityCategory>([
  'circle_time',
  'outdoor_nature',
  'art',
  'stem',
  'free_work',
])

export type ValidationResult =
  | { valid: true; value: Omit<DailyFeedEntry, 'id'> & { id?: string }; errors?: undefined }
  | { valid: false; errors: string[]; value?: undefined }

/**
 * Validates and sanitizes daily feed payloads before writing to the database.
 */
export function validateDailyFeedPayload(raw: unknown): ValidationResult {
  const errors: string[] = []

  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Payload must be a valid JSON object.'] }
  }

  const data = raw as Record<string, any>

  // class_id
  const classId = typeof data.class_id === 'string' ? data.class_id.trim() : ''
  if (!classId) {
    errors.push('class_id is required.')
  }

  // entry_type
  const entryType = data.entry_type as DailyFeedEntryType
  if (!entryType || !VALID_ENTRY_TYPES.has(entryType)) {
    errors.push(
      `entry_type must be one of: meal, nap, potty, milestone, activity, photo. Received: ${entryType}`,
    )
  }

  // title
  const rawTitle = typeof data.title === 'string' ? data.title.trim() : ''
  if (!rawTitle) {
    errors.push('title is required.')
  } else if (rawTitle.length > 250) {
    errors.push('title cannot exceed 250 characters.')
  }

  // description
  const description =
    typeof data.description === 'string'
      ? data.description.trim()
      : typeof data.notes === 'string'
        ? data.notes.trim()
        : ''

  // student_ids
  let studentIds: string[] = []
  if (Array.isArray(data.student_ids)) {
    studentIds = data.student_ids
      .filter((id) => typeof id === 'string' && id.trim().length > 0)
      .map((id) => id.trim())
  }

  // timestamp
  let timestamp = new Date().toISOString()
  if (data.timestamp) {
    const parsed = new Date(data.timestamp)
    if (isNaN(parsed.getTime())) {
      errors.push('timestamp must be a valid ISO date-time string.')
    } else {
      timestamp = parsed.toISOString()
    }
  }

  // school_id (optional at payload validation, stamped by route if missing)
  const schoolId = typeof data.school_id === 'string' ? data.school_id.trim() : ''

  // author_id (optional at payload validation, stamped by route if missing)
  const authorId = typeof data.author_id === 'string' ? data.author_id.trim() : ''

  // media_url
  let mediaUrl: string | undefined = undefined
  if (data.media_url && typeof data.media_url === 'string') {
    const trimmed = data.media_url.trim()
    if (trimmed.length > 0) {
      mediaUrl = trimmed
    }
  }

  // metadata validation according to entry_type
  const metadata: Record<string, any> =
    data.metadata && typeof data.metadata === 'object' ? { ...data.metadata } : {}

  if (entryType === 'meal') {
    const mealType = metadata.meal_type || data.meal_type
    const amountConsumed = metadata.amount_consumed || data.amount_consumed
    if (!mealType || !VALID_MEAL_TYPES.has(mealType)) {
      errors.push(
        `meal_type must be breakfast, lunch, or snack. Received: ${mealType}`,
      )
    } else {
      metadata.meal_type = mealType
    }

    if (!amountConsumed || !VALID_MEAL_AMOUNTS.has(amountConsumed)) {
      errors.push(
        `amount_consumed must be all, most, some, or none. Received: ${amountConsumed}`,
      )
    } else {
      metadata.amount_consumed = amountConsumed
    }

    if (typeof metadata.notes === 'string') {
      metadata.notes = metadata.notes.trim()
    }
  } else if (entryType === 'nap') {
    const quality = metadata.quality || data.quality || 'sound'
    if (!VALID_NAP_QUALITIES.has(quality)) {
      errors.push(`quality must be sound, restless, or short. Received: ${quality}`)
    } else {
      metadata.quality = quality
    }

    let durationMinutes = Number(
      metadata.duration_minutes !== undefined ? metadata.duration_minutes : data.duration_minutes,
    )
    const startTime = String(metadata.start_time || data.start_time || '').trim()
    const endTime = String(metadata.end_time || data.end_time || '').trim()

    if (isNaN(durationMinutes) || durationMinutes < 0) {
      if (startTime && endTime) {
        // Try calculating duration from start/end times (HH:MM or ISO)
        const dur = calculateDurationMinutes(startTime, endTime)
        if (dur >= 0) {
          durationMinutes = dur
        } else {
          errors.push('duration_minutes must be a non-negative number.')
        }
      } else {
        errors.push('duration_minutes must be a non-negative number.')
      }
    }
    metadata.duration_minutes = Math.max(0, Math.round(durationMinutes || 0))
    metadata.start_time = startTime
    metadata.end_time = endTime
  } else if (entryType === 'potty') {
    const eventType = metadata.event_type || data.event_type
    const result = metadata.result || data.result
    const time = String(metadata.time || data.time || '').trim()

    if (!eventType || !VALID_POTTY_EVENT_TYPES.has(eventType)) {
      errors.push(
        `event_type must be toilet or diaper. Received: ${eventType}`,
      )
    } else {
      metadata.event_type = eventType
    }

    if (!result || !VALID_POTTY_RESULTS.has(result)) {
      errors.push(
        `result must be wet, bm, both, or dry. Received: ${result}`,
      )
    } else {
      metadata.result = result
    }

    metadata.time = time || new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } else if (entryType === 'milestone') {
    const domain = metadata.domain || data.domain
    const standardTitle = String(metadata.standard_title || data.standard_title || '').trim()

    if (!domain || !VALID_MILESTONE_DOMAINS.has(domain)) {
      errors.push(
        `domain must be practical_life, sensorial, language, math, or social. Received: ${domain}`,
      )
    } else {
      metadata.domain = domain
    }

    if (!standardTitle) {
      errors.push('standard_title is required for milestones.')
    } else {
      metadata.standard_title = standardTitle
    }

    if (metadata.rating || data.rating) {
      metadata.rating = String(metadata.rating || data.rating).trim()
    }
  } else if (entryType === 'activity') {
    const category = metadata.category || data.category
    if (!category || !VALID_ACTIVITY_CATEGORIES.has(category)) {
      errors.push(
        `category must be circle_time, outdoor_nature, art, stem, or free_work. Received: ${category}`,
      )
    } else {
      metadata.category = category
    }
  } else if (entryType === 'photo') {
    if (metadata.caption && typeof metadata.caption === 'string') {
      metadata.caption = metadata.caption.trim()
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors }
  }

  const resultValue: Omit<DailyFeedEntry, 'id'> & { id?: string } = {
    school_id: schoolId,
    class_id: classId,
    student_ids: studentIds,
    entry_type: entryType,
    timestamp,
    author_id: authorId,
    title: rawTitle,
    description,
    metadata,
  }

  if (data.id && typeof data.id === 'string' && data.id.trim()) {
    resultValue.id = data.id.trim()
  }

  if (mediaUrl) {
    resultValue.media_url = mediaUrl
  }

  return {
    valid: true,
    value: resultValue,
  }
}

function calculateDurationMinutes(startStr: string, endStr: string): number {
  if (startStr.includes(':') && endStr.includes(':') && !startStr.includes('T') && !endStr.includes('T')) {
    const [startH, startM] = startStr.split(':').map(Number)
    const [endH, endM] = endStr.split(':').map(Number)
    if (!isNaN(startH) && !isNaN(startM) && !isNaN(endH) && !isNaN(endM)) {
      const startTotal = startH * 60 + startM
      const endTotal = endH * 60 + endM
      return endTotal >= startTotal ? endTotal - startTotal : 1440 - startTotal + endTotal
    }
  }
  const s = new Date(startStr).getTime()
  const e = new Date(endStr).getTime()
  if (!isNaN(s) && !isNaN(e) && e >= s) {
    return Math.round((e - s) / 60000)
  }
  return 0
}

/**
 * Filters feed entries to only those relevant to a specific child.
 * An entry is relevant if:
 * 1. The child's ID is directly listed in entry.student_ids
 * 2. entry.student_ids contains 'all'
 * 3. entry.student_ids is empty (meaning the entire class)
 * If no childId is passed, or if childId is empty or 'all', all entries are returned.
 */
export function filterDailyFeedForChild(
  entries: DailyFeedEntry[],
  childId?: string | null,
): DailyFeedEntry[] {
  if (!Array.isArray(entries)) return []
  if (!childId || childId === 'all') return [...entries]

  const cleanChildId = childId.trim()
  return entries.filter((entry) => {
    if (!entry.student_ids || entry.student_ids.length === 0) return true
    if (entry.student_ids.includes('all')) return true
    return entry.student_ids.includes(cleanChildId)
  })
}

/**
 * Aggregates a 1-day summary card from feed entries for a child or class on a specified date.
 */
export function aggregateDailySummary(
  entries: DailyFeedEntry[],
  childId?: string | null,
  date?: string | null,
): DailySummary {
  const targetDate = date ? date.slice(0, 10) : new Date().toISOString().slice(0, 10)

  // Filter by child relevance
  const childEntries = filterDailyFeedForChild(entries, childId)

  // Filter by target date
  const dayEntries = childEntries.filter((entry) => {
    if (!entry.timestamp) return false
    return entry.timestamp.slice(0, 10) === targetDate
  })

  // Sort chronologically ascending for timeline flow
  dayEntries.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())

  let totalNapMinutes = 0
  let napCount = 0
  const meals: DailySummary['meals'] = []
  const pottyEvents: DailySummary['pottyEvents'] = []
  const pottyResults = { wet: 0, bm: 0, both: 0, dry: 0 }
  const activities: DailySummary['activities'] = []
  const milestones: DailySummary['milestones'] = []
  const photos: string[] = []

  let firstActivityTime: string | undefined = undefined
  let lastActivityTime: string | undefined = undefined

  if (dayEntries.length > 0) {
    firstActivityTime = dayEntries[0].timestamp
    lastActivityTime = dayEntries[dayEntries.length - 1].timestamp
  }

  for (const entry of dayEntries) {
    if (entry.media_url) {
      photos.push(entry.media_url)
    }

    switch (entry.entry_type) {
      case 'nap': {
        napCount++
        const mins = Number(entry.metadata?.duration_minutes) || 0
        totalNapMinutes += mins
        break
      }
      case 'meal': {
        const mealType = (entry.metadata?.meal_type || 'snack') as MealType
        const amount = (entry.metadata?.amount_consumed || 'all') as MealAmountConsumed
        meals.push({
          meal_type: mealType,
          amount_consumed: amount,
          title: entry.title,
          notes: entry.metadata?.notes || entry.description,
          timestamp: entry.timestamp,
        })
        break
      }
      case 'potty': {
        const evt = (entry.metadata?.event_type || 'toilet') as PottyEventType
        const res = (entry.metadata?.result || 'dry') as PottyResult
        const time = entry.metadata?.time || new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        pottyEvents.push({
          event_type: evt,
          result: res,
          time,
        })
        if (res in pottyResults) {
          pottyResults[res]++
        }
        break
      }
      case 'activity': {
        activities.push({
          title: entry.title,
          category: entry.metadata?.category || 'circle_time',
          timestamp: entry.timestamp,
        })
        break
      }
      case 'milestone': {
        milestones.push({
          domain: entry.metadata?.domain || 'practical_life',
          standard_title: entry.metadata?.standard_title || entry.title,
          rating: entry.metadata?.rating,
          timestamp: entry.timestamp,
        })
        break
      }
      case 'photo': {
        // photo media_url already handled above
        break
      }
    }
  }

  return {
    date: targetDate,
    childId: childId || undefined,
    totalNapMinutes,
    napCount,
    mealCount: meals.length,
    meals,
    pottyCount: pottyEvents.length,
    pottyEvents,
    pottyResults,
    activityCount: activities.length,
    activities,
    milestoneCount: milestones.length,
    milestones,
    photoCount: photos.length,
    photos,
    firstActivityTime,
    lastActivityTime,
    entryCount: dayEntries.length,
  }
}

/**
 * Realistic sample entries for previewing, offline fallback, and unit testing.
 */
export const DEMO_DAILY_FEED_ENTRIES: DailyFeedEntry[] = [
  {
    id: 'demo_meal_breakfast',
    school_id: 'school_demo',
    class_id: 'class_sunflowers',
    student_ids: ['child_maya', 'child_leo'],
    entry_type: 'meal',
    timestamp: '2026-11-21T08:45:00Z',
    author_id: 'guide_elena',
    title: 'Morning Breakfast & Fresh Fruit',
    description: 'Fresh sliced organic bananas, rolled oat porridge, and warm chamomile tea.',
    metadata: {
      meal_type: 'breakfast',
      amount_consumed: 'all',
      notes: 'Asked for a second helping of sliced bananas.',
    },
  },
  {
    id: 'demo_activity_circle',
    school_id: 'school_demo',
    class_id: 'class_sunflowers',
    student_ids: [],
    entry_type: 'activity',
    timestamp: '2026-11-21T09:30:00Z',
    author_id: 'guide_elena',
    title: 'Morning Circle: Winter Bird Migration Song',
    description: 'Gathered on the wool rug to practice bird calls and listen to the chickadee winter song.',
    metadata: {
      category: 'circle_time',
    },
  },
  {
    id: 'demo_milestone_pouring',
    school_id: 'school_demo',
    class_id: 'class_sunflowers',
    student_ids: ['child_maya'],
    entry_type: 'milestone',
    timestamp: '2026-11-21T10:15:00Z',
    author_id: 'guide_elena',
    title: 'Mastered independent water pouring with ceramic pitcher',
    description: 'Poured colored water between three glass carafes with careful concentration and no spills.',
    metadata: {
      domain: 'practical_life',
      standard_title: 'Pouring Exercises (Dry & Wet)',
      rating: 'mastered',
    },
  },
  {
    id: 'demo_potty_morning',
    school_id: 'school_demo',
    class_id: 'class_sunflowers',
    student_ids: ['child_maya'],
    entry_type: 'potty',
    timestamp: '2026-11-21T11:00:00Z',
    author_id: 'guide_elena',
    title: 'Potty Break Before Outdoor Work',
    description: 'Used the toilet independently and washed hands thoroughly.',
    metadata: {
      event_type: 'toilet',
      result: 'wet',
      time: '11:00 AM',
    },
  },
  {
    id: 'demo_meal_lunch',
    school_id: 'school_demo',
    class_id: 'class_sunflowers',
    student_ids: ['child_maya', 'child_leo'],
    entry_type: 'meal',
    timestamp: '2026-11-21T12:00:00Z',
    author_id: 'guide_elena',
    title: 'Farm-to-Table Lunch: Lentil Stew & Sourdough',
    description: 'Warm vegetable lentil stew, sourdough bread with butter, and steamed carrot rounds.',
    metadata: {
      meal_type: 'lunch',
      amount_consumed: 'most',
      notes: 'Ate all carrots and bread; left a spoonful of lentils.',
    },
  },
  {
    id: 'demo_nap_afternoon',
    school_id: 'school_demo',
    class_id: 'class_sunflowers',
    student_ids: ['child_maya'],
    entry_type: 'nap',
    timestamp: '2026-11-21T12:45:00Z',
    author_id: 'guide_elena',
    title: 'Afternoon Rest on Cot',
    description: 'Fell asleep quickly with soft lullaby harp music playing. Woke up refreshed and smiling.',
    metadata: {
      start_time: '12:45',
      end_time: '14:15',
      duration_minutes: 90,
      quality: 'sound',
    },
  },
  {
    id: 'demo_photo_garden',
    school_id: 'school_demo',
    class_id: 'class_sunflowers',
    student_ids: ['child_maya'],
    entry_type: 'photo',
    timestamp: '2026-11-21T15:00:00Z',
    author_id: 'guide_elena',
    title: 'Harvesting Rosemary in the Raised Garden Beds',
    description: 'Snipping fresh winter herbs for sensory botanical sachets.',
    media_url: 'https://images.unsplash.com/photo-1502086223501-7ea6ecd79368?auto=format&fit=crop&w=1200&q=80',
    metadata: {
      caption: 'Carefully using child-safe brass herb scissors.',
    },
  },
]

