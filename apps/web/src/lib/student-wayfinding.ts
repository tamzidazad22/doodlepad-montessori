// Domain logic for Student Wayfinding & Reassuring Work Submission

export type WayfindingSession = {
  id: string
  status: string
  starts_at: string
  ends_at: string
  timezone?: string
  activity: {
    title: string
    instructions?: string
    goals?: string[]
    materials?: string
    resources?: any[]
    subject?: string
  }
}

export type WayfindingWork = {
  session_id: string
  status?: string | null
  response?: string
  revision_note?: string | null
  resources?: any[]
}

export type WayfindingRecord = {
  session_id: string
  completion?: string
  understanding?: string
  student_feedback?: string
}

export type WayfindingWorkspace = {
  sessions: WayfindingSession[]
  records?: WayfindingRecord[]
  work?: WayfindingWork[]
}

export type NextUpItem = {
  session: WayfindingSession
  status: 'needs_revision' | 'todo' | 'submitted' | 'reviewed'
  priority: 'high' | 'normal' | 'low'
  title: string
  instructions: string
  subject: string
  startsAt: string
  isOverdue: boolean
  ctaLabel: 'Continue Work' | 'Start Session' | 'View Activity'
  ctaHref: string
  badgeText: string
  revisionNote?: string | null
}

export const SUBMISSION_CONFIRMATION_LABEL = 'Work submitted · Sent to guide'

export function inferWayfindingSubject(
  title: string,
  options?: { instructions?: string; goals?: string[]; explicitSubject?: string },
): string {
  if (options?.explicitSubject && options.explicitSubject.trim()) {
    return options.explicitSubject.trim()
  }

  const combined = [
    title || '',
    options?.instructions || '',
    ...(options?.goals || []),
  ]
    .join(' ')
    .toLowerCase()

  if (
    /\b(project|robotics|robot|maker|engineering|coding|technology|stem|steam|capstone|exhibition|inquiry|build|woodwork|woodworking|invention|showcase|arduino|circuit|breadboard)\b/.test(
      combined,
    )
  ) {
    return 'Project'
  }

  if (
    /\b(art|creative|drawing|painting|paint|sketch|sculpture|music|singing|drama|theater|craft|crafts|design|watercolor|collage|illustration|clay|pottery|glaze|glazing)\b/.test(
      combined,
    )
  ) {
    return 'Creative/Art'
  }

  if (
    /\b(science|biology|chemistry|physics|ecosystem|nature|plant|plants|animal|animals|botany|botanical|leaf|leaves|vein|veins|zoology|experiment|lab|weather|space|planet|earth|geology|habitat|seed|solar|microscope|microscopic|pond)\b/.test(
      combined,
    )
  ) {
    return 'Science'
  }

  if (
    /\b(literacy|reading|phonics|writing|writer|literature|essay|story|stories|spelling|grammar|vocab|vocabulary|poem|poetry|rhyme|haiku|comprehension|handwriting|journal|author|book)\b/.test(
      combined,
    )
  ) {
    return 'Literacy'
  }

  if (
    /\b(math|mathematics|arithmetic|algebra|geometry|geometric|fraction|fractions|multiplication|division|addition|subtraction|counting|number|numbers|calculation|equation|decimal|decimals|measurement|shapes|triangle|triangles|angles|symmetry|bead|beads|checkerboard|insets)\b/.test(
      combined,
    )
  ) {
    return 'Math'
  }

  return 'General'
}

/**
 * Determines the Next Up priority activity for a student.
 * Priority order:
 * 1. Revision requested (needs_revision) -> High priority, guide gave feedback ("Continue Work")
 * 2. Uncompleted / upcoming assignments (todo) -> Earliest scheduled first ("Start Session")
 * 3. All completed / submitted -> Latest submitted ("View Activity")
 */
export function determineNextUpActivity(
  dataOrSessions: WayfindingWorkspace | WayfindingSession[],
  recordsOrNow?: WayfindingRecord[] | Date,
  workArg?: WayfindingWork[],
  maybeNow?: Date,
): NextUpItem | null {
  let sessions: WayfindingSession[] = []
  let records: WayfindingRecord[] = []
  let work: WayfindingWork[] = []
  let now = new Date()

  if (Array.isArray(dataOrSessions)) {
    sessions = dataOrSessions
    if (Array.isArray(recordsOrNow)) {
      records = recordsOrNow
    } else if (recordsOrNow instanceof Date) {
      now = recordsOrNow
    }
    if (Array.isArray(workArg)) {
      work = workArg
    }
    if (maybeNow instanceof Date) {
      now = maybeNow
    }
  } else if (dataOrSessions && typeof dataOrSessions === 'object') {
    sessions = dataOrSessions.sessions || []
    records = dataOrSessions.records || []
    work = dataOrSessions.work || []
    if (recordsOrNow instanceof Date) {
      now = recordsOrNow
    }
  }

  // Filter out cancelled sessions
  const activeSessions = sessions.filter((s) => s.status !== 'cancelled')
  if (activeSessions.length === 0) return null

  const workMap = new Map<string, WayfindingWork>()
  for (const w of work) {
    workMap.set(w.session_id, w)
  }
  const recordSet = new Set(records.map((r) => r.session_id))

  // 1. Check for revision requested work (Highest priority)
  const revisionSession = activeSessions.find((s) => {
    const w = workMap.get(s.id)
    return w?.status === 'revision_requested'
  })

  if (revisionSession) {
    const w = workMap.get(revisionSession.id)
    const title = revisionSession.activity?.title || 'Learning Activity'
    const instructions = revisionSession.activity?.instructions || ''
    const subject = inferWayfindingSubject(title, {
      instructions,
      goals: revisionSession.activity?.goals,
      explicitSubject: revisionSession.activity?.subject,
    })

    return {
      session: revisionSession,
      status: 'needs_revision',
      priority: 'high',
      title,
      instructions,
      subject,
      startsAt: revisionSession.starts_at,
      isOverdue: false,
      ctaLabel: 'Continue Work',
      ctaHref: `/student-home?session=${revisionSession.id}`,
      badgeText: 'Revision requested',
      revisionNote: w?.revision_note || null,
    }
  }

  // 2. Check for todo sessions (unsubmitted, unreviewed)
  const todoSessions = activeSessions
    .filter((s) => !workMap.has(s.id) && !recordSet.has(s.id))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))

  if (todoSessions.length > 0) {
    const nextSession = todoSessions[0]
    const title = nextSession.activity?.title || 'Learning Activity'
    const instructions = nextSession.activity?.instructions || ''
    const subject = inferWayfindingSubject(title, {
      instructions,
      goals: nextSession.activity?.goals,
      explicitSubject: nextSession.activity?.subject,
    })

    const endTime = Date.parse(nextSession.ends_at || nextSession.starts_at)
    const isOverdue = !Number.isNaN(endTime) && endTime < now.getTime()

    return {
      session: nextSession,
      status: 'todo',
      priority: isOverdue ? 'high' : 'normal',
      title,
      instructions,
      subject,
      startsAt: nextSession.starts_at,
      isOverdue,
      ctaLabel: 'Start Session',
      ctaHref: `/student-home?session=${nextSession.id}`,
      badgeText: isOverdue ? 'Past due' : 'Next up',
    }
  }

  // 3. Fallback: all sessions have been submitted
  const submittedSessions = activeSessions
    .filter((s) => workMap.has(s.id) && !recordSet.has(s.id))
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))

  if (submittedSessions.length > 0) {
    const lastSubmitted = submittedSessions[0]
    const title = lastSubmitted.activity?.title || 'Learning Activity'
    const instructions = lastSubmitted.activity?.instructions || ''
    const subject = inferWayfindingSubject(title, {
      instructions,
      goals: lastSubmitted.activity?.goals,
      explicitSubject: lastSubmitted.activity?.subject,
    })

    return {
      session: lastSubmitted,
      status: 'submitted',
      priority: 'low',
      title,
      instructions,
      subject,
      startsAt: lastSubmitted.starts_at,
      isOverdue: false,
      ctaLabel: 'View Activity',
      ctaHref: `/student-home?session=${lastSubmitted.id}`,
      badgeText: SUBMISSION_CONFIRMATION_LABEL,
    }
  }

  return null
}

/**
 * Returns tactile submission badge metadata when work is in submitted or resubmitted state.
 */
export function getSubmissionBadge(work?: WayfindingWork | null) {
  if (!work) return null
  if (work.status === 'revision_requested') return null

  return {
    label: SUBMISSION_CONFIRMATION_LABEL,
    icon: 'CheckCircle2',
    color: 'emerald',
    className:
      'inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-[var(--emerald-tint)] px-3 py-1 text-xs font-semibold text-[var(--emerald-dark)] shadow-sm',
    reassuringFeedback: 'Work submitted · Sent to guide. Your guide will review your work.',
  }
}
