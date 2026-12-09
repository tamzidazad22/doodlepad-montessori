// Domain engine for Student Portfolio Showcase & Cumulative Growth View

export type SelfReflection = {
  challenged_by?: string
  proud_of?: string
  next_goal?: string
}

export type PortfolioAttachment = {
  id?: string
  title: string
  url?: string
  file_id?: string
  media_type?: string
  bytes?: number
  is_image?: boolean
}

export type PortfolioItem = {
  id: string
  session_id: string
  subject: string
  title: string
  completed_at: string
  student_response: string
  attachments: PortfolioAttachment[]
  teacher_feedback: string
  mastery_rating: number // 0-4 rubric scale
  self_reflection: SelfReflection
  is_showcase_highlight: boolean
}

export type PortfolioSummary = {
  total_projects: number
  subjects_covered: number
  proud_moments_count: number
  milestones_reached: number
}

export const KNOWN_SUBJECTS = ['Math', 'Literacy', 'Science', 'Creative/Art', 'Project'] as const
export type KnownSubject = (typeof KNOWN_SUBJECTS)[number]

/**
 * Brand-aligned styling tokens for subject badges.
 * Follows BRAND_GUIDELINES: emerald accents, slate neutrals, restrained role colors.
 */
export const SUBJECT_BADGE_STYLES: Record<
  string,
  { bg: string; text: string; border: string; label: string }
> = {
  Math: {
    bg: 'bg-emerald-50',
    text: 'text-[var(--emerald-dark)]',
    border: 'border-emerald-200',
    label: 'Math',
  },
  Literacy: {
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    label: 'Literacy',
  },
  Science: {
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    label: 'Science',
  },
  'Creative/Art': {
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    border: 'border-purple-200',
    label: 'Creative & Art',
  },
  Project: {
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    label: 'Project & Inquiry',
  },
  General: {
    bg: 'bg-[var(--bg-soft)]',
    text: 'text-[var(--slate)]',
    border: 'border-[var(--line)]',
    label: 'General Exploration',
  },
}

export function getSubjectBadgeStyle(subject: string) {
  return SUBJECT_BADGE_STYLES[subject] || SUBJECT_BADGE_STYLES.General
}

/**
 * Infers an academic/studio subject based on activity metadata or explicit assignment.
 */
export function inferSubject(
  title: string,
  options?: {
    instructions?: string
    goals?: string[]
    explicitSubject?: string
  },
): string {
  if (options?.explicitSubject && options.explicitSubject.trim()) {
    const explicit = options.explicitSubject.trim()
    for (const s of KNOWN_SUBJECTS) {
      if (s.toLowerCase() === explicit.toLowerCase()) return s
    }
    return explicit
  }

  const combined = [
    title || '',
    options?.instructions || '',
    ...(options?.goals || []),
  ]
    .join(' ')
    .toLowerCase()

  if (
    /\b(math|mathematics|arithmetic|algebra|geometry|geometric|fraction|fractions|multiplication|division|addition|subtraction|counting|number|numbers|calculation|equation|decimal|decimals|measurement|shapes|triangle|triangles|angles|symmetry|tessellation)\b/.test(
      combined,
    )
  ) {
    return 'Math'
  }

  if (
    /\b(literacy|reading|phonics|writing|writer|literature|essay|story|stories|spelling|grammar|vocab|vocabulary|poem|poetry|comprehension|handwriting|journal|author|book)\b/.test(
      combined,
    )
  ) {
    return 'Literacy'
  }

  if (
    /\b(science|biology|chemistry|physics|ecosystem|nature|plant|plants|animal|animals|botany|zoology|experiment|lab|weather|space|planet|earth|geology|habitat|seed|solar)\b/.test(
      combined,
    )
  ) {
    return 'Science'
  }

  if (
    /\b(art|creative|drawing|painting|paint|sketch|sculpture|music|singing|drama|theater|craft|crafts|design|watercolor|collage|illustration|clay)\b/.test(
      combined,
    )
  ) {
    return 'Creative/Art'
  }

  if (
    /\b(project|robotics|maker|engineering|coding|technology|stem|steam|capstone|exhibition|inquiry|build|woodwork|invention|showcase)\b/.test(
      combined,
    )
  ) {
    return 'Project'
  }

  return 'General'
}

/**
 * Maps teacher understanding and session completion to a 0–4 mastery rubric rating.
 * 4: Mastered (secure + completed)
 * 3: Proficient / Secure (secure or completed with solid progress)
 * 2: Developing / Practicing
 * 1: Emerging / Introduced
 * 0: Not marked or not yet observed
 */
export function toMasteryRating(
  understanding?: string | null,
  completion?: string | null,
): number {
  const u = (understanding || '').toLowerCase().trim()
  const c = (completion || '').toLowerCase().trim()

  if (u === 'secure') {
    return c === 'completed' ? 4 : 3
  }
  if (u === 'developing') {
    return 2
  }
  if (u === 'emerging') {
    return 1
  }
  if (c === 'completed') {
    return 3
  }
  if (c === 'in_progress') {
    return 2
  }
  return 0
}

/**
 * Derives academic term name from an ISO date or Date object.
 * Fall: September - November
 * Winter: December - February
 * Spring: March - May
 * Summer: June - August
 */
export function getTermFromDate(dateInput: string | Date): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (!date || Number.isNaN(date.getTime())) return 'General'

  const month = date.getUTCMonth() // 0-indexed: 0 = Jan, 11 = Dec
  if (month === 11 || month === 0 || month === 1) {
    return 'Winter'
  }
  if (month >= 2 && month <= 4) {
    return 'Spring'
  }
  if (month >= 5 && month <= 7) {
    return 'Summer'
  }
  return 'Fall'
}

/**
 * Tests whether a resource title or media type is an image.
 */
export function isImageResource(title?: string, mediaType?: string | null): boolean {
  if (mediaType && mediaType.toLowerCase().startsWith('image/')) return true
  const lower = (title || '').toLowerCase()
  return (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.gif') ||
    lower.endsWith('.svg') ||
    lower.includes('photo') ||
    lower.includes('drawing') ||
    lower.includes('canvas') ||
    lower.includes('screenshot')
  )
}

/**
 * Aggregates raw sessions, teacher records, and student work into unified PortfolioItem objects.
 */
export function buildPortfolioItems(input: {
  sessions: Array<{
    id: string
    starts_at?: string
    ends_at?: string
    status?: string
    activity_snapshot?: {
      title?: string
      instructions?: string
      goals?: string[]
      materials?: string
      resources?: any[]
      subject?: string
    } | null
    activity?: {
      title?: string
      instructions?: string
      goals?: string[]
      materials?: string
      resources?: any[]
      subject?: string
    } | null
  }>
  records?: Array<{
    session_id: string
    completion?: string
    understanding?: string
    student_feedback?: string
    family_update?: string
    goal_refs?: string[]
  }>
  work?: Array<{
    id?: string
    session_id: string
    response?: string
    resources?: any[]
    submitted_at?: string
    self_reflection?: SelfReflection
    is_showcase_highlight?: boolean
    status?: string
  }>
  highlights?: string[]
}): PortfolioItem[] {
  const sessionMap = new Map(input.sessions.map((s) => [s.id, s]))
  const recordMap = new Map((input.records || []).map((r) => [r.session_id, r]))
  const highlightSet = new Set(input.highlights || [])

  // Collect candidate session IDs: sessions that have student work or teacher records with feedback
  const candidateSessionIds = new Set<string>()

  for (const w of input.work || []) {
    if (w.session_id) candidateSessionIds.add(w.session_id)
  }

  for (const r of input.records || []) {
    if (r.session_id && (r.completion === 'completed' || r.student_feedback || r.understanding)) {
      candidateSessionIds.add(r.session_id)
    }
  }

  const items: PortfolioItem[] = []

  for (const sessionId of candidateSessionIds) {
    const session = sessionMap.get(sessionId)
    if (session && session.status === 'cancelled') continue

    const record = recordMap.get(sessionId)
    const workItems = (input.work || []).filter((w) => w.session_id === sessionId)
    const work = workItems[0]

    const snapshot = session?.activity || session?.activity_snapshot
    const title = snapshot?.title?.trim() || 'Class Exploration'
    const instructions = snapshot?.instructions || ''
    const goals = snapshot?.goals || []
    const explicitSubject = snapshot?.subject

    const subject = inferSubject(title, {
      instructions,
      goals,
      explicitSubject,
    })

    const masteryRating = toMasteryRating(record?.understanding, record?.completion)
    const completedAt =
      work?.submitted_at || session?.ends_at || session?.starts_at || new Date().toISOString()

    // Aggregate attachments from work resources and session resources
    const attachments: PortfolioAttachment[] = []
    const seenResourceKeys = new Set<string>()

    const rawResources = [
      ...(Array.isArray(work?.resources) ? work.resources : []),
      ...(Array.isArray(snapshot?.resources) ? snapshot.resources : []),
    ]

    for (const r of rawResources) {
      if (!r || typeof r !== 'object') continue
      const resTitle = String(r.title || r.name || 'Artifact')
      const fileId = r.file_id ? String(r.file_id) : undefined
      const key = `${fileId || r.url || resTitle}`
      if (seenResourceKeys.has(key)) continue
      seenResourceKeys.add(key)

      const isImg = isImageResource(resTitle, r.media_type)
      attachments.push({
        id: fileId || `${sessionId}-att-${attachments.length}`,
        title: resTitle,
        url: r.url || (fileId ? `/api/learning-files/${fileId}` : undefined),
        file_id: fileId,
        media_type: r.media_type,
        bytes: typeof r.bytes === 'number' ? r.bytes : undefined,
        is_image: isImg,
      })
    }

    const selfReflection: SelfReflection = {
      challenged_by: work?.self_reflection?.challenged_by?.trim() || undefined,
      proud_of: work?.self_reflection?.proud_of?.trim() || undefined,
      next_goal: work?.self_reflection?.next_goal?.trim() || undefined,
    }

    const teacherFeedback =
      record?.student_feedback?.trim() || record?.family_update?.trim() || ''

    const isHighlight = Boolean(
      work?.is_showcase_highlight ||
        highlightSet.has(sessionId) ||
        (work?.id && highlightSet.has(work.id)) ||
        (selfReflection.proud_of && masteryRating >= 3),
    )

    items.push({
      id: work?.id || `portfolio-${sessionId}`,
      session_id: sessionId,
      subject,
      title,
      completed_at: completedAt,
      student_response: work?.response || '',
      attachments,
      teacher_feedback: teacherFeedback,
      mastery_rating: masteryRating,
      self_reflection: selfReflection,
      is_showcase_highlight: isHighlight,
    })
  }

  // Sort newest first
  return items.sort((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at))
}

/**
 * Calculates aggregate stats for the showcase summary strip.
 */
export function calculatePortfolioSummary(items: PortfolioItem[]): PortfolioSummary {
  const subjects = new Set<string>()
  let proudCount = 0
  let milestonesCount = 0

  for (const item of items) {
    if (item.subject) subjects.add(item.subject)
    if (item.self_reflection?.proud_of && item.self_reflection.proud_of.trim().length > 0) {
      proudCount += 1
    }
    // Milestones reached are projects reaching level 3 (Proficient) or 4 (Mastered)
    if (item.mastery_rating >= 3) {
      milestonesCount += 1
    }
  }

  return {
    total_projects: items.length,
    subjects_covered: subjects.size,
    proud_moments_count: proudCount,
    milestones_reached: milestonesCount,
  }
}

/**
 * Filter portfolio items by subject name (case-insensitive).
 */
export function filterPortfolioBySubject(
  items: PortfolioItem[],
  subject: string,
): PortfolioItem[] {
  if (!subject || subject.toLowerCase() === 'all') return items
  const lower = subject.toLowerCase()
  return items.filter((item) => item.subject.toLowerCase() === lower)
}

/**
 * Filter portfolio items by date range.
 */
export function filterPortfolioByDateRange(
  items: PortfolioItem[],
  startDate?: string | Date | null,
  endDate?: string | Date | null,
): PortfolioItem[] {
  const startMs = startDate ? new Date(startDate).getTime() : -Infinity
  const endMs = endDate ? new Date(endDate).getTime() : Infinity

  return items.filter((item) => {
    const itemMs = new Date(item.completed_at).getTime()
    if (Number.isNaN(itemMs)) return true
    return itemMs >= startMs && itemMs <= endMs
  })
}

/**
 * Filter portfolio items by academic term.
 */
export function filterPortfolioByTerm(
  items: PortfolioItem[],
  term: string,
  customRanges?: Record<string, { start: string; end: string }>,
): PortfolioItem[] {
  if (!term || term.toLowerCase() === 'all') return items

  if (customRanges && customRanges[term]) {
    return filterPortfolioByDateRange(
      items,
      customRanges[term].start,
      customRanges[term].end,
    )
  }

  const lower = term.toLowerCase()
  return items.filter((item) => getTermFromDate(item.completed_at).toLowerCase() === lower)
}

/**
 * Multi-criteria filter helper for portfolio queries.
 */
export function filterPortfolioItems(
  items: PortfolioItem[],
  filters: {
    subject?: string
    term?: string
    startDate?: string | Date | null
    endDate?: string | Date | null
    highlightOnly?: boolean
  },
): PortfolioItem[] {
  let result = items

  if (filters.subject) {
    result = filterPortfolioBySubject(result, filters.subject)
  }

  if (filters.term) {
    result = filterPortfolioByTerm(result, filters.term)
  }

  if (filters.startDate || filters.endDate) {
    result = filterPortfolioByDateRange(result, filters.startDate, filters.endDate)
  }

  if (filters.highlightOnly) {
    result = result.filter((item) => item.is_showcase_highlight)
  }

  return result
}
