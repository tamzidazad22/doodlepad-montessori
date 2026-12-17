import type { ModuleVisibility } from '@/lib/modules'
import type { WeeklyTheme } from '@/lib/weekly-theme'
import { htmlToPlainText } from '@/lib/rich-text'
import { addDays, formatRange, isDateString, mondayOf } from '@/lib/week-calendar'
import { DEFAULT_WEEKLY_THEME_LABEL, type NewsletterSettings } from '@/lib/newsletter-settings'

// Pure newsletter composer logic (NL-1). No server-only, no Supabase. Drafts are auto-filled from
// class-level facts only (theme, activity titles, skill names with counts). PRIVACY RULE: nothing
// about an individual child ever enters a draft, so the builders below read a small whitelist of
// fields from their inputs and ignore everything else (student names, private notes, attendance).

export const MAX_TITLE_LENGTH = 160
export const MAX_HEADING_LENGTH = 120
export const MAX_BODY_LENGTH = 5000
export const MAX_SECTIONS = 12
export const MAX_SECTION_ID_LENGTH = 64
export const MAX_IMAGE_URL_LENGTH = 700_000
export const MAX_IMAGE_CAPTION_LENGTH = 200
export const MAX_BUTTON_TEXT_LENGTH = 80
export const MAX_BUTTON_URL_LENGTH = 500
export const MAX_RANGE_DAYS = 93
export const MAX_SESSION_LINES = 20
export const MAX_SKILL_LINES = 12
const MIN_YEAR = 2000
const MAX_YEAR = 2100

export type NewsletterSectionKind = 'theme' | 'sessions' | 'skills' | 'text' | 'cta'
export const SECTION_KINDS: readonly NewsletterSectionKind[] = ['theme', 'sessions', 'skills', 'text', 'cta']
export type NewsletterSection = {
  id: string
  kind: NewsletterSectionKind
  heading: string
  body: string
  /** Optional photo: an https URL or a small base64 image data URL. */
  imageUrl?: string
  imageCaption?: string
  /** Optional Call-to-Action button for `cta` sections. */
  button_text?: string
  button_url?: string
}
export type BroadcastFormat = 'weekly_roundup' | 'campaign'
export type NewsletterStatus = 'draft' | 'scheduled' | 'sending' | 'failed' | 'sent'

export type Newsletter = {
  id: string
  school_id: string
  /** NULL = all families. */
  class_id: string | null
  title: string
  date_from: string
  date_to: string
  sections: NewsletterSection[]
  status: NewsletterStatus
  sent_at: string | null
  recipient_count: number | null
  /** Schedule send. These columns need the schedule migration and are absent until it is applied. */
  scheduled_for?: string | null
  scheduled_by?: string | null
  send_attempts?: number
  last_error?: string | null
  created_by?: string | null
  created_at?: string
  updated_at?: string
  version: number
}

export type NewsletterSummary = Omit<Newsletter, 'sections'>

export type DateRange = { from: string; to: string }

/** Newsletters ride on the communication module (messages and announcements); strictly true only. */
export function newslettersEnabled(visibility: Partial<ModuleVisibility> | null | undefined): boolean {
  return visibility?.communication === true
}

const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim()
const clamp = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value)
const IMAGE_URL = /^(https:\/\/\S+|data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+)$/i
const SAFE_CTA_URL = /^(https?:\/\/\S+|\/\S*)$/i
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const inYears = (date: string) => {
  const y = Number(date.slice(0, 4))
  return y >= MIN_YEAR && y <= MAX_YEAR
}
const daysBetween = (a: string, b: string) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000

/** A usable range: real dates, from <= to, at most 93 days. Returns an error message or null. */
export function rangeError(range: { from?: unknown; to?: unknown } | null | undefined): string | null {
  const from = range?.from
  const to = range?.to
  if (!isDateString(from) || !isDateString(to) || !inYears(from) || !inYears(to)) return 'Choose a valid date range.'
  if (from > to) return 'The range must start before it ends.'
  if (daysBetween(from, to) > MAX_RANGE_DAYS) return `Choose a range of up to ${MAX_RANGE_DAYS} days.`
  return null
}

// ---------------------------------------------------------------------------------------------
// Validation

export type NewsletterInput = {
  title: string
  date_from: string
  date_to: string
  class_id: string | null
  sections: NewsletterSection[]
}
export type NewsletterValidation = { ok: true; value: NewsletterInput } | { ok: false; errors: string[] }

/** Validates one section; returns the cleaned section or an error message. */
export function validateSection(raw: unknown): { ok: true; value: NewsletterSection } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'Each section needs a heading and text.' }
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || r.id.length < 1 || r.id.length > MAX_SECTION_ID_LENGTH)
    return { ok: false, error: 'Each section needs an id.' }
  if (typeof r.kind !== 'string' || !SECTION_KINDS.includes(r.kind as NewsletterSectionKind))
    return { ok: false, error: 'Each section needs a valid type.' }
  if (typeof r.heading !== 'string' || typeof r.body !== 'string') return { ok: false, error: 'Each section needs a heading and text.' }
  const heading = oneLine(r.heading)
  const body = r.body.trim()
  if (heading.length > MAX_HEADING_LENGTH) return { ok: false, error: `A heading can be up to ${MAX_HEADING_LENGTH} characters.` }
  if (body.length > MAX_BODY_LENGTH) return { ok: false, error: `A section can be up to ${MAX_BODY_LENGTH} characters.` }
  const value: NewsletterSection = { id: r.id, kind: r.kind as NewsletterSectionKind, heading, body }
  if (r.imageUrl !== undefined && r.imageUrl !== null && r.imageUrl !== '') {
    if (typeof r.imageUrl !== 'string' || r.imageUrl.length > MAX_IMAGE_URL_LENGTH || !IMAGE_URL.test(r.imageUrl))
      return { ok: false, error: 'A section photo must be an uploaded image or a secure image link.' }
    value.imageUrl = r.imageUrl
  }
  if (r.imageCaption !== undefined && r.imageCaption !== null && r.imageCaption !== '') {
    if (typeof r.imageCaption !== 'string') return { ok: false, error: 'A photo caption must be text.' }
    const caption = oneLine(r.imageCaption)
    if (caption.length > MAX_IMAGE_CAPTION_LENGTH) return { ok: false, error: `A photo caption can be up to ${MAX_IMAGE_CAPTION_LENGTH} characters.` }
    if (caption) value.imageCaption = caption
  }
  if (r.button_text !== undefined && r.button_text !== null && r.button_text !== '') {
    if (typeof r.button_text !== 'string') return { ok: false, error: 'A button label must be text.' }
    const btnText = oneLine(r.button_text)
    if (btnText.length > MAX_BUTTON_TEXT_LENGTH) return { ok: false, error: `A button label can be up to ${MAX_BUTTON_TEXT_LENGTH} characters.` }
    if (btnText) value.button_text = btnText
  }
  if (r.button_url !== undefined && r.button_url !== null && r.button_url !== '') {
    if (typeof r.button_url !== 'string') return { ok: false, error: 'A button link must be text.' }
    const btnUrl = r.button_url.trim()
    if (btnUrl.length > MAX_BUTTON_URL_LENGTH || !SAFE_CTA_URL.test(btnUrl))
      return { ok: false, error: 'A button link must start with https://, http://, or /.' }
    value.button_url = btnUrl
  }
  if (value.kind === 'cta') {
    if (!value.button_text) return { ok: false, error: 'Add a button label for the call-to-action.' }
    if (!value.button_url) return { ok: false, error: 'Add a button link for the call-to-action.' }
  }
  return { ok: true, value }
}

/**
 * Validates a newsletter body: { title, date_from, date_to, class_id?, sections }. Title is one line
 * (1-160), the range is real and at most 93 days, there are at most 12 sections with unique ids,
 * headings up to 120 and bodies up to 5000 characters.
 */
export function validateNewsletterInput(raw: unknown): NewsletterValidation {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['Send the newsletter details.'] }
  const r = raw as Record<string, unknown>
  const errors: string[] = []

  const title = typeof r.title === 'string' ? oneLine(r.title) : ''
  if (!title) errors.push('Add a title.')
  else if (title.length > MAX_TITLE_LENGTH) errors.push(`The title can be up to ${MAX_TITLE_LENGTH} characters.`)

  const range = rangeError({ from: r.date_from, to: r.date_to })
  if (range) errors.push(range)

  let classId: string | null = null
  if (r.class_id !== undefined && r.class_id !== null && r.class_id !== '') {
    if (typeof r.class_id !== 'string' || !UUID.test(r.class_id)) errors.push('Choose a class.')
    else classId = r.class_id
  }

  const sections: NewsletterSection[] = []
  const rawSections = r.sections ?? []
  if (!Array.isArray(rawSections)) errors.push('Sections must be a list.')
  else if (rawSections.length > MAX_SECTIONS) errors.push(`A newsletter can have up to ${MAX_SECTIONS} sections.`)
  else {
    const seen = new Set<string>()
    for (const item of rawSections) {
      const s = validateSection(item)
      if (!s.ok) {
        errors.push(s.error)
        break
      }
      if (seen.has(s.value.id)) {
        errors.push('Each section needs its own id.')
        break
      }
      seen.add(s.value.id)
      sections.push(s.value)
    }
  }

  if (errors.length) return { ok: false, errors }
  return { ok: true, value: { title, date_from: r.date_from as string, date_to: r.date_to as string, class_id: classId, sections } }
}

// ---------------------------------------------------------------------------------------------
// Range presets

const lastDayOfMonth = (year: number, month0: number) => new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate()
const pad = (n: number) => String(n).padStart(2, '0')

/** Presets used by the UI. `today` is the school's local yyyy-mm-dd. Returns null for an invalid today. */
export function presetRange(preset: 'this_week' | 'last_week' | 'this_month', today: string): DateRange | null {
  if (!isDateString(today) || !inYears(today)) return null
  if (preset === 'this_week') {
    const from = mondayOf(today)
    return { from, to: addDays(from, 6) }
  }
  if (preset === 'last_week') {
    const from = addDays(mondayOf(today), -7)
    return { from, to: addDays(from, 6) }
  }
  const year = Number(today.slice(0, 4))
  const month0 = Number(today.slice(5, 7)) - 1
  return { from: `${year}-${pad(month0 + 1)}-01`, to: `${year}-${pad(month0 + 1)}-${pad(lastDayOfMonth(year, month0))}` }
}

// ---------------------------------------------------------------------------------------------
// Draft building

/** The only session facts a draft may use. Extra fields on the input are ignored on purpose. */
export type DraftSession = { date: string; className?: string; title: string }
/** The only skill facts a draft may use: a skill or goal name and how often it was practised. */
export type DraftSkill = { name: string; count: number }
type ThemeFacts = Pick<WeeklyTheme, 'week_start' | 'question' | 'summary' | 'subject_focus'> & {
  class_id?: string | null
  description_html?: string
}

export type NewsletterDraft = {
  title: string
  sections: NewsletterSection[]
  /** Plain explanations of anything that could not be filled, for the editor to show. */
  notes: string[]
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const shortDate = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * Themes that belong in a newsletter for the range and audience: one per school week (Monday), in date
 * order. A class theme wins over the school-wide theme of the same week; with no audience class only
 * school-wide themes apply, since a class theme is not for every family.
 */
export function pickThemes<T extends ThemeFacts>(themes: readonly T[] | null | undefined, range: DateRange, classId?: string | null): T[] {
  if (rangeError(range)) return []
  const byWeek = new Map<string, T>()
  for (const t of themes ?? []) {
    if (!t || typeof t.week_start !== 'string' || !isDateString(t.week_start) || typeof t.question !== 'string') continue
    if (addDays(t.week_start, 6) < range.from || t.week_start > range.to) continue
    const own = t.class_id ?? null
    if (own !== null && own !== (classId ?? null)) continue
    const current = byWeek.get(t.week_start)
    if (!current || ((current.class_id ?? null) === null && own !== null)) byWeek.set(t.week_start, t)
  }
  return [...byWeek.values()].sort((a, b) => byText(a.week_start, b.week_start))
}

function themeSection(theme: ThemeFacts, index: number, multiple: boolean, label: string): NewsletterSection {
  const lines: string[] = [oneLine(theme.question)]
  const summary = htmlToPlainText(theme.description_html) || (typeof theme.summary === 'string' ? theme.summary.trim() : '')
  if (summary) lines.push('', summary)
  const focus = (Array.isArray(theme.subject_focus) ? theme.subject_focus : []).filter(
    (f) => f && typeof f.subject === 'string' && oneLine(f.subject),
  )
  if (focus.length) {
    lines.push('', 'Subject focus')
    for (const f of focus) {
      const text = typeof f.focus === 'string' ? oneLine(f.focus) : ''
      lines.push(text ? `- ${oneLine(f.subject)}: ${text}` : `- ${oneLine(f.subject)}`)
    }
  }
  return {
    id: `theme-${index + 1}`,
    kind: 'theme',
    heading: multiple ? `${label === DEFAULT_WEEKLY_THEME_LABEL ? 'Weekly theme' : label}: week of ${shortDate(theme.week_start)}` : label,
    body: clamp(lines.join('\n'), MAX_BODY_LENGTH),
  }
}

function sessionsSection(sessions: readonly DraftSession[] | null | undefined): NewsletterSection | null {
  const seen = new Set<string>()
  const items: { className: string; date: string; title: string }[] = []
  for (const s of sessions ?? []) {
    if (!s || typeof s.title !== 'string' || typeof s.date !== 'string' || !isDateString(s.date)) continue
    const title = clamp(oneLine(s.title), 160)
    if (!title) continue
    const className = typeof s.className === 'string' ? oneLine(s.className) : ''
    const key = `${className.toLowerCase()}|${s.date}|${title.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    items.push({ className, date: s.date, title })
  }
  if (!items.length) return null
  items.sort(
    (a, b) =>
      byText(a.className.toLowerCase(), b.className.toLowerCase()) ||
      byText(a.date, b.date) ||
      byText(a.title.toLowerCase(), b.title.toLowerCase()),
  )
  const shown = items.slice(0, MAX_SESSION_LINES)
  const grouped = new Set(shown.map((i) => i.className)).size > 1
  const lines: string[] = []
  let current: string | null = null
  for (const i of shown) {
    if (grouped && i.className !== current) {
      if (current !== null) lines.push('')
      lines.push(i.className || 'Whole school')
      current = i.className
    }
    lines.push(`- ${shortDate(i.date)}: ${i.title}`)
  }
  const more = items.length - shown.length
  if (more > 0) lines.push('', `And ${more} more ${more === 1 ? 'activity' : 'activities'}.`)
  return { id: 'sessions', kind: 'sessions', heading: 'What we worked on', body: clamp(lines.join('\n'), MAX_BODY_LENGTH) }
}

function skillsSection(skills: readonly DraftSkill[] | null | undefined): NewsletterSection | null {
  const counts = new Map<string, { name: string; count: number }>()
  for (const s of skills ?? []) {
    if (!s || typeof s.name !== 'string' || typeof s.count !== 'number' || !Number.isFinite(s.count) || s.count < 1) continue
    const name = clamp(oneLine(s.name), 160)
    if (!name) continue
    const key = name.toLowerCase()
    const prior = counts.get(key)
    if (prior) prior.count += Math.floor(s.count)
    else counts.set(key, { name, count: Math.floor(s.count) })
  }
  if (!counts.size) return null
  const sorted = [...counts.values()].sort((a, b) => b.count - a.count || byText(a.name.toLowerCase(), b.name.toLowerCase()))
  const lines = sorted.slice(0, MAX_SKILL_LINES).map((s) => `- ${s.name} (${s.count} ${s.count === 1 ? 'time' : 'times'})`)
  return { id: 'skills', kind: 'skills', heading: 'Skills we practised', body: clamp(lines.join('\n'), MAX_BODY_LENGTH) }
}

/**
 * Composes an editable newsletter draft from class-level facts. Sections with nothing to say are
 * left out (and explained in `notes`); the "From the teacher" section is always present and empty.
 * Order and content are deterministic for the same inputs. Never throws on bad input.
 */
export function buildNewsletterDraft(input: {
  range: DateRange
  theme?: ThemeFacts | readonly ThemeFacts[] | null
  sessions?: readonly DraftSession[] | null
  skills?: readonly DraftSkill[] | null
  schoolName?: string | null
  classId?: string | null
  /** Per-school section settings (newsletter-settings.ts). Omitted means everything on with the default title. */
  settings?: Partial<NewsletterSettings> | null
}): NewsletterDraft {
  const weeklyThemeOn = input.settings?.weeklyThemeEnabled !== false
  const skillsOn = input.settings?.skillsEnabled !== false
  const themeLabel = oneLine(input.settings?.weeklyThemeLabel ?? '') || DEFAULT_WEEKLY_THEME_LABEL
  const valid = rangeError(input.range) === null
  const name = typeof input.schoolName === 'string' ? oneLine(input.schoolName) : ''
  const label = valid ? formatRange(input.range.from, input.range.to) : ''
  const base = name || 'Family newsletter'
  const title = clamp(label ? `${base}: ${label}` : base, MAX_TITLE_LENGTH)
  const notes: string[] = []
  const sections: NewsletterSection[] = []
  if (!valid) {
    notes.push('The dates were not valid, so nothing could be filled in. Choose a date range and build again.')
  } else {
    if (weeklyThemeOn) {
      const list = input.theme == null ? [] : Array.isArray(input.theme) ? (input.theme as readonly ThemeFacts[]) : [input.theme as ThemeFacts]
      const themes = pickThemes(list, input.range, input.classId).slice(0, 6)
      themes.forEach((t, i) => sections.push(themeSection(t, i, themes.length > 1, themeLabel)))
      if (!themes.length) notes.push('No weekly theme was set for these dates.')
    }
    const sessions = sessionsSection(input.sessions)
    if (sessions) sections.push(sessions)
    else notes.push('No sessions were recorded for these dates.')
    if (skillsOn) {
      const skills = skillsSection(input.skills)
      if (skills) sections.push(skills)
      else notes.push('No skills were recorded for these dates.')
    }
  }
  sections.push({ id: 'teacher', kind: 'text', heading: 'From the teacher', body: '' })
  return { title, sections, notes }
}

// ---------------------------------------------------------------------------------------------
// Plain-text rendering

/** Plain-text rendering used for the preview now and the email text later. Empty sections are skipped. */
export function renderNewsletterText(newsletter: {
  title: string
  date_from?: string
  date_to?: string
  sections: readonly NewsletterSection[]
}): string {
  const out: string[] = [newsletter.title.trim()]
  if (newsletter.date_from && newsletter.date_to && rangeError({ from: newsletter.date_from, to: newsletter.date_to }) === null)
    out.push(formatRange(newsletter.date_from, newsletter.date_to))
  for (const s of newsletter.sections) {
    const heading = s.heading.trim()
    const body = s.body.trim()
    const btnText = s.button_text?.trim() ?? ''
    const btnUrl = s.button_url?.trim() ?? ''
    if (!heading && !body && !(btnText && btnUrl)) continue
    out.push('')
    if (heading) out.push(heading.toUpperCase())
    if (body) out.push(body)
    if (btnText && btnUrl) out.push(`${btnText}: ${btnUrl}`)
  }
  return `${out.join('\n')}\n`
}

// ---------------------------------------------------------------------------------------------
// Section operations (pure and immutable)

export const sectionOps = {
  /** Moves a section one place up (-1) or down (1). Out-of-range moves leave the order unchanged. */
  moveSection(sections: readonly NewsletterSection[], id: string, direction: -1 | 1): NewsletterSection[] {
    const next = sections.map((s) => ({ ...s }))
    const i = next.findIndex((s) => s.id === id)
    const j = i + direction
    if (i < 0 || j < 0 || j >= next.length) return next
    const held = next[i]
    next[i] = next[j]
    next[j] = held
    return next
  },
  removeSection(sections: readonly NewsletterSection[], id: string): NewsletterSection[] {
    return sections.filter((s) => s.id !== id).map((s) => ({ ...s }))
  },
  /** Adds an empty text section at the end with an id not used yet. At the 12 section limit nothing is added. */
  addTextSection(sections: readonly NewsletterSection[], heading = ''): NewsletterSection[] {
    const next = sections.map((s) => ({ ...s }))
    if (next.length >= MAX_SECTIONS) return next
    const used = new Set(next.map((s) => s.id))
    let n = 1
    while (used.has(`text-${n}`)) n++
    next.push({ id: `text-${n}`, kind: 'text', heading, body: '' })
    return next
  },
  /** Adds a Call-to-Action button section at the end with an id not used yet. */
  addCtaSection(
    sections: readonly NewsletterSection[],
    heading = 'Take the next step',
    buttonText = 'Learn more',
    buttonUrl = 'https://',
  ): NewsletterSection[] {
    const next = sections.map((s) => ({ ...s }))
    if (next.length >= MAX_SECTIONS) return next
    const used = new Set(next.map((s) => s.id))
    let n = 1
    while (used.has(`cta-${n}`)) n++
    next.push({ id: `cta-${n}`, kind: 'cta', heading, body: '', button_text: buttonText, button_url: buttonUrl })
    return next
  },
  /** Sets (or with undefined clears, along with the caption) a section photo. */
  setSectionImage(sections: readonly NewsletterSection[], id: string, imageUrl: string | undefined): NewsletterSection[] {
    return sections.map((s) => {
      if (s.id !== id) return { ...s }
      const { imageUrl: _old, imageCaption: _cap, ...rest } = s
      void _old
      void _cap
      return imageUrl ? { ...rest, imageUrl, ...(s.imageCaption ? { imageCaption: s.imageCaption } : {}) } : rest
    })
  },
  updateSection(
    sections: readonly NewsletterSection[],
    id: string,
    patch: Partial<Pick<NewsletterSection, 'heading' | 'body' | 'imageUrl' | 'imageCaption' | 'button_text' | 'button_url'>>,
  ): NewsletterSection[] {
    return sections.map((s) =>
      s.id === id
        ? {
            ...s,
            ...(typeof patch.heading === 'string' ? { heading: patch.heading } : {}),
            ...(typeof patch.body === 'string' ? { body: patch.body } : {}),
            ...(typeof patch.imageCaption === 'string' ? { imageCaption: patch.imageCaption } : {}),
            ...(typeof patch.button_text === 'string' ? { button_text: patch.button_text } : {}),
            ...(typeof patch.button_url === 'string' ? { button_url: patch.button_url } : {}),
          }
        : { ...s },
    )
  },
}
export const { moveSection, removeSection, addTextSection, addCtaSection, updateSection, setSectionImage } = sectionOps
