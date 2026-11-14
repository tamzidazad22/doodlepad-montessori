// Hybrid virtual-classroom helpers (Epics 4.2, 4.3, 3.3). All pure: detect the
// meeting provider / interactive board behind a URL and pull links out of free
// text session notes, with no DB schema migration required.

export type MeetingProvider = 'google_meet' | 'zoom' | 'teams' | 'custom'

export type MeetingProviderInfo = {
  provider: MeetingProvider
  /** Human-readable name, e.g. "Google Meet". */
  label: string
  /** Short badge text for calendars / pills, e.g. "Live Meet". */
  badge: string
  /** Tailwind-friendly accent color for the provider badge. */
  color: string
  url: string
}

export type InteractiveResourceKind =
  | 'whiteboard_chat'
  | 'miro'
  | 'canva'
  | 'google_docs'
  | 'link'

export type InteractiveResourceInfo = {
  kind: InteractiveResourceKind
  label: string
  /** Whether the destination can be safely shown in an iframe preview. */
  iframeSafe: boolean
  /** Embed-friendly URL when a safe preview exists, else the original URL. */
  embedUrl: string
  url: string
}

export type ExtractedSessionLinks = {
  meetings: MeetingProviderInfo[]
  resources: InteractiveResourceInfo[]
  /** The single best meeting link, if any (first detected). */
  primaryMeeting: MeetingProviderInfo | null
}

const PROVIDER_COLORS: Record<MeetingProvider, string> = {
  google_meet: '#0E9E72',
  zoom: '#2D8CFF',
  teams: '#4B53BC',
  custom: '#0F172A',
}

const PROVIDER_LABELS: Record<MeetingProvider, { label: string; badge: string }> = {
  google_meet: { label: 'Google Meet', badge: 'Live Meet' },
  zoom: { label: 'Zoom', badge: 'Live Zoom' },
  teams: { label: 'Microsoft Teams', badge: 'Live Teams' },
  custom: { label: 'Virtual Room', badge: 'Live Room' },
}

function normalizeUrl(raw: string): URL | null {
  const trimmed = (raw || '').trim()
  if (!trimmed) return null
  try {
    return new URL(trimmed)
  } catch {
    return null
  }
}

/**
 * Classifies a meeting URL by provider, or returns null when the string is not
 * a usable http(s) meeting link.
 */
export function detectMeetingProvider(url: string): MeetingProviderInfo | null {
  const parsed = normalizeUrl(url)
  if (!parsed || !/^https?:$/.test(parsed.protocol)) return null

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
  const full = parsed.href

  let provider: MeetingProvider | null = null
  if (host === 'meet.google.com' || host.endsWith('.meet.google.com')) {
    provider = 'google_meet'
  } else if (host === 'zoom.us' || host.endsWith('.zoom.us')) {
    provider = 'zoom'
  } else if (host === 'teams.microsoft.com' || host.endsWith('.teams.microsoft.com') || host.endsWith('.teams.live.com')) {
    provider = 'teams'
  } else if (/\b(meet|join|call|room|video|webinar|live)\b/.test(`${host}${parsed.pathname}`.toLowerCase())) {
    // A self-hosted or lesser-known meeting link we still recognize as "custom".
    provider = 'custom'
  }

  if (!provider) return null

  return {
    provider,
    label: PROVIDER_LABELS[provider].label,
    badge: PROVIDER_LABELS[provider].badge,
    color: PROVIDER_COLORS[provider],
    url: full,
  }
}

/**
 * Classifies an interactive board / document URL and, when possible, returns a
 * normalized iframe-embeddable URL.
 */
export function detectInteractiveResource(url: string): InteractiveResourceInfo | null {
  const parsed = normalizeUrl(url)
  if (!parsed || !/^https?:$/.test(parsed.protocol)) return null

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
  const href = parsed.href

  if (host === 'whiteboard.chat' || host.endsWith('.whiteboard.chat')) {
    return { kind: 'whiteboard_chat', label: 'Whiteboard.chat', iframeSafe: true, embedUrl: href, url: href }
  }

  if (host === 'miro.com' || host.endsWith('.miro.com')) {
    // Miro live-embed uses /app/live-embed/<boardId>/.
    const match = parsed.pathname.match(/\/app\/board\/([^/]+)/)
    const embedUrl = match
      ? `https://miro.com/app/live-embed/${match[1]}/`
      : href
    return { kind: 'miro', label: 'Miro', iframeSafe: true, embedUrl, url: href }
  }

  if (host === 'canva.com' || host.endsWith('.canva.com')) {
    // Canva design links embed by appending ?embed.
    const embedUrl = parsed.pathname.includes('/design/')
      ? `${parsed.origin}${parsed.pathname.replace(/\/(edit|view)\/?$/, '/view')}?embed`
      : href
    return { kind: 'canva', label: 'Canva', iframeSafe: true, embedUrl, url: href }
  }

  if (host === 'docs.google.com' || host.endsWith('.docs.google.com')) {
    return { kind: 'google_docs', label: 'Google Docs', iframeSafe: true, embedUrl: href, url: href }
  }

  return { kind: 'link', label: 'Link', iframeSafe: false, embedUrl: href, url: href }
}

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"')]+/gi

/**
 * Pulls meeting links and interactive-board links out of free-form session
 * descriptions / notes, so teachers can keep pasting links into existing text
 * fields without any schema change. De-duplicates by URL, preserving order.
 */
export function extractSessionLinksFromNotes(text: string | null | undefined): ExtractedSessionLinks {
  const meetings: MeetingProviderInfo[] = []
  const resources: InteractiveResourceInfo[] = []
  if (!text) return { meetings, resources, primaryMeeting: null }

  const seenMeetings = new Set<string>()
  const seenResources = new Set<string>()

  for (const rawMatch of text.match(URL_PATTERN) ?? []) {
    // Strip common trailing punctuation that regexes tend to swallow.
    const candidate = rawMatch.replace(/[.,;:]+$/, '')

    const meeting = detectMeetingProvider(candidate)
    if (meeting) {
      if (!seenMeetings.has(meeting.url)) {
        seenMeetings.add(meeting.url)
        meetings.push(meeting)
      }
      continue
    }

    const resource = detectInteractiveResource(candidate)
    // Only surface recognized interactive boards/docs from notes, not every link.
    if (resource && resource.kind !== 'link') {
      if (!seenResources.has(resource.url)) {
        seenResources.add(resource.url)
        resources.push(resource)
      }
    }
  }

  return { meetings, resources, primaryMeeting: meetings[0] ?? null }
}

export type SessionBadge = {
  label: string
  color: string
  kind: 'meeting' | 'skill' | 'homeroom'
}

/**
 * Derives subtle, non-intrusive timetable pill badges from whatever text a
 * calendar event already exposes (title / class name). No prop changes needed.
 */
export function deriveSessionBadges(text: string): SessionBadge[] {
  const badges: SessionBadge[] = []
  const haystack = (text || '').toLowerCase()

  const meeting = extractSessionLinksFromNotes(text).primaryMeeting
  if (meeting) {
    badges.push({ label: meeting.badge, color: meeting.color, kind: 'meeting' })
  } else if (/\b(online|virtual|remote|hybrid)\b/.test(haystack)) {
    badges.push({ label: 'Live Online', color: PROVIDER_COLORS.google_meet, kind: 'meeting' })
  }

  if (/\[tutoring\]|\btutoring\b|\bskill\b|\bskills\b/.test(haystack)) {
    badges.push({ label: 'Skill Group', color: '#7C3AED', kind: 'skill' })
  } else if (/\[homeroom\]|\bhomeroom\b/.test(haystack)) {
    badges.push({ label: 'Homeroom', color: '#0F172A', kind: 'homeroom' })
  }

  return badges
}
