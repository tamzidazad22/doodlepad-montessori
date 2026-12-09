import type { ModuleVisibility } from '@/lib/modules'
import { addDays, isDateString, mondayOf, todayIn } from '@/lib/week-calendar'
import { htmlToPlainText, isRichTextEmpty, sanitizeRichHtml } from '@/lib/rich-text'
import { normalizeAttachments, type ThemeAttachment } from '@/lib/weekly-theme-files'

// Pure weekly inquiry theme logic (WT-1). No server-only, no Supabase. A week is the school week
// defined in week-calendar.ts (Monday to Sunday); this file reuses mondayOf and never re-defines it.

export const MAX_QUESTION_LENGTH = 200
export const MAX_SUMMARY_LENGTH = 1500
export const MAX_DESCRIPTION_LENGTH = 20000
export const MAX_SUBJECT_LENGTH = 60
export const MAX_FOCUS_LENGTH = 300
export const MAX_FOCUS_ITEMS = 8
export const MAX_SKILLS_PER_SUBJECT = 15
export const MAX_SKILL_LENGTH = 160
export const THEME_LESSON_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const
export type ThemeLessonDay = (typeof THEME_LESSON_DAYS)[number]

export type ThemeLesson = {
  id: string
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday'
  title: string
  skills: string[]
  notes?: string
}

const MIN_YEAR = 2000
const MAX_YEAR = 2100

export type SubjectFocus = {
  subject: string
  focus: string
  plan_id?: string
  unit_index?: number
  unit_title?: string
  skills?: string[]
  lessons?: ThemeLesson[]
}

export type WeeklyTheme = {
  id: string
  school_id: string
  /** NULL = school-wide. */
  class_id: string | null
  /** Monday of the school week, yyyy-mm-dd. */
  week_start: string
  question: string
  /** Legacy plain text. Shown only when there is no description. */
  summary: string
  /** Sanitized rich text (see rich-text.ts). */
  description_html?: string
  thumbnail_path?: string | null
  attachments?: ThemeAttachment[]
  /** Added at read time by weekly-theme-server (short-lived signed link). Never stored. */
  thumbnail_url?: string | null
  subject_focus: SubjectFocus[]
  created_by?: string | null
  created_at?: string
  updated_at?: string
  version: number
}

/** Weekly themes ride on the curriculum module (units and inquiry planning); strictly true only. */
export function weeklyThemesEnabled(visibility: Partial<ModuleVisibility> | null | undefined): boolean {
  if (!visibility) return false
  if (typeof visibility['curriculum.weekly_themes'] === 'boolean') {
    return visibility['curriculum.weekly_themes']
  }
  return visibility.curriculum === true
}

export type ThemeInput = {
  week_start: string
  question: string
  summary: string
  description_html: string
  thumbnail_path: string | null
  attachments: ThemeAttachment[]
  subject_focus: SubjectFocus[]
}

export type ThemeValidation = { ok: true; value: ThemeInput } | { ok: false; errors: string[] }

const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim()

function inRange(date: string) {
  const year = Number(date.slice(0, 4))
  return year >= MIN_YEAR && year <= MAX_YEAR
}

/**
 * Validates a theme request. Question is trimmed to one line (1-200), summary trimmed (max 1500),
 * focus items are {subject (1-60), focus (max 300)} with at most 8 items and no repeated subject
 * (case-insensitive). week_start must be a real yyyy-mm-dd date and is moved to the Monday of its week.
 */
export function validateThemeInput(raw: unknown): ThemeValidation {
  const errors: string[] = []
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['Send the theme details.'] }
  const r = raw as Record<string, unknown>

  let weekStart = ''
  const ws = r.week_start
  if (typeof ws !== 'string' || !isDateString(ws) || !inRange(ws)) errors.push('Choose a valid week.')
  else weekStart = mondayOf(ws)

  const question = typeof r.question === 'string' ? oneLine(r.question) : ''
  if (!question) errors.push('Add the weekly question.')
  else if (question.length > MAX_QUESTION_LENGTH) errors.push(`The question can be up to ${MAX_QUESTION_LENGTH} characters.`)

  let summary = ''
  if (r.summary !== undefined && r.summary !== null) {
    if (typeof r.summary !== 'string') errors.push('The summary must be text.')
    else {
      summary = r.summary.trim()
      if (summary.length > MAX_SUMMARY_LENGTH) errors.push(`The summary can be up to ${MAX_SUMMARY_LENGTH} characters.`)
    }
  }

  let descriptionHtml = ''
  if (r.description_html !== undefined && r.description_html !== null) {
    if (typeof r.description_html !== 'string') errors.push('The description must be text.')
    else {
      descriptionHtml = isRichTextEmpty(r.description_html) ? '' : sanitizeRichHtml(r.description_html)
      if (descriptionHtml.length > MAX_DESCRIPTION_LENGTH)
        errors.push(`The description can be up to ${MAX_DESCRIPTION_LENGTH} characters.`)
    }
  }

  let thumbnailPath: string | null = null
  if (r.thumbnail_path !== undefined && r.thumbnail_path !== null && r.thumbnail_path !== '') {
    if (typeof r.thumbnail_path !== 'string' || r.thumbnail_path.length > 400) errors.push('The thumbnail is not valid.')
    else thumbnailPath = r.thumbnail_path
  }

  const files = normalizeAttachments(r.attachments)
  if (!files.ok) errors.push(files.error)

  const focusOut: SubjectFocus[] = []
  const rawFocus = r.subject_focus ?? []
  if (!Array.isArray(rawFocus)) errors.push('Subject focus must be a list.')
  else if (rawFocus.length > MAX_FOCUS_ITEMS) errors.push(`Add up to ${MAX_FOCUS_ITEMS} subjects.`)
  else {
    const seen = new Set<string>()
    for (const item of rawFocus) {
      const it = item && typeof item === 'object' && !Array.isArray(item) ? (item as Record<string, unknown>) : null
      if (!it || typeof it.subject !== 'string' || (it.focus !== undefined && typeof it.focus !== 'string')) {
        errors.push('Each subject needs a name.')
        break
      }
      const subject = oneLine(it.subject)
      const focus = typeof it.focus === 'string' ? it.focus.trim() : ''
      if (!subject || subject.length > MAX_SUBJECT_LENGTH) {
        errors.push(`Subject names need 1 to ${MAX_SUBJECT_LENGTH} characters.`)
        break
      }
      if (focus.length > MAX_FOCUS_LENGTH) {
        errors.push(`A subject focus can be up to ${MAX_FOCUS_LENGTH} characters.`)
        break
      }
      if (seen.has(subject.toLowerCase())) {
        errors.push('Each subject can only appear once.')
        break
      }
      seen.add(subject.toLowerCase())

      const planId = typeof it.plan_id === 'string' && it.plan_id ? it.plan_id : undefined
      const unitIndex =
        typeof it.unit_index === 'number' && Number.isInteger(it.unit_index) && it.unit_index >= 0
          ? it.unit_index
          : undefined
      const unitTitle =
        typeof it.unit_title === 'string' && it.unit_title.trim() ? it.unit_title.trim().slice(0, 160) : undefined

      let skills: string[] | undefined
      const rawSkills = it.skills
      if (Array.isArray(rawSkills)) {
        if (rawSkills.length > MAX_SKILLS_PER_SUBJECT) {
          errors.push(`Add up to ${MAX_SKILLS_PER_SUBJECT} skills per subject.`)
          break
        }
        const normalised = rawSkills
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, MAX_SKILL_LENGTH))
        if (normalised.length) skills = normalised
      }

      let lessons: ThemeLesson[] | undefined
      const rawLessons = it.lessons
      if (Array.isArray(rawLessons)) {
        const normalisedLessons: ThemeLesson[] = []
        for (const l of rawLessons) {
          if (!l || typeof l !== 'object' || Array.isArray(l)) continue
          const obj = l as Record<string, unknown>
          const day = typeof obj.day === 'string' ? obj.day.trim() : ''
          if (!THEME_LESSON_DAYS.includes(day as ThemeLessonDay)) continue
          const rawTitle = typeof obj.title === 'string' ? obj.title.trim() : ''
          const title = rawTitle.slice(0, 160)
          if (!title) continue
          const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : Math.random().toString(36).slice(2, 10)
          const rawLessonSkills = Array.isArray(obj.skills) ? obj.skills : []
          const lessonSkills = rawLessonSkills
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 160))
          const notes = typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim().slice(0, 500) : undefined

          normalisedLessons.push({
            id,
            day: day as ThemeLessonDay,
            title,
            skills: lessonSkills,
            ...(notes !== undefined ? { notes } : {}),
          })
        }
        if (normalisedLessons.length) lessons = normalisedLessons
      }

      focusOut.push({
        subject,
        focus,
        ...(planId !== undefined ? { plan_id: planId } : {}),
        ...(unitIndex !== undefined ? { unit_index: unitIndex } : {}),
        ...(unitTitle !== undefined ? { unit_title: unitTitle } : {}),
        ...(skills !== undefined ? { skills } : {}),
        ...(lessons !== undefined ? { lessons } : {}),
      })
    }
  }

  if (errors.length) return { ok: false, errors }
  return {
    ok: true,
    value: {
      week_start: weekStart,
      question,
      summary,
      description_html: descriptionHtml,
      thumbnail_path: thumbnailPath,
      attachments: files.ok ? files.value : [],
      subject_focus: focusOut,
    },
  }
}

function toDateString(date: string | Date, timeZone: string): string | null {
  if (date instanceof Date) {
    if (Number.isNaN(date.getTime())) return null
    try {
      return todayIn(timeZone, date)
    } catch {
      return null
    }
  }
  return isDateString(date) ? date : null
}

/**
 * First day of the school week containing `date` (yyyy-mm-dd, or a Date read in `timeZone`).
 * Default week starts Monday (the shared school week). Returns null for an invalid date.
 * Pure date arithmetic, so DST and month or year boundaries cannot shift the result.
 */
export function weekStartFor(date: string | Date, weekStartsOn: number = 1, timeZone = 'UTC'): string | null {
  const day = toDateString(date, timeZone)
  if (!day) return null
  if (weekStartsOn === 1) return mondayOf(day)
  if (!Number.isInteger(weekStartsOn) || weekStartsOn < 0 || weekStartsOn > 6) return null
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay()
  return addDays(day, -((dow - weekStartsOn + 7) % 7))
}

/** Start of the week `weeks` after (or before, if negative) the week containing `date`. */
export function nextWeekStart(date: string | Date, weeks = 1, timeZone = 'UTC'): string | null {
  const start = weekStartFor(date, 1, timeZone)
  if (!start || !Number.isInteger(weeks)) return null
  return addDays(start, weeks * 7)
}

/** Deterministic order among duplicate rows: newest update, then highest version, then id. */
function preferred(a: WeeklyTheme, b: WeeklyTheme) {
  return (
    (b.updated_at ?? '').localeCompare(a.updated_at ?? '') ||
    (b.version ?? 0) - (a.version ?? 0) ||
    String(a.id).localeCompare(String(b.id))
  )
}

/**
 * The theme for the week containing `date`. A theme for `classId` wins over the school-wide one.
 * Without a classId only the school-wide theme can match. Null when nothing matches or the date is invalid.
 */
export function themeForDate(
  themes: readonly WeeklyTheme[] | null | undefined,
  date: string | Date,
  options: { classId?: string | null; timeZone?: string } = {},
): WeeklyTheme | null {
  const week = weekStartFor(date, 1, options.timeZone ?? 'UTC')
  if (!week || !themes?.length) return null
  const inWeek = themes.filter((t) => t && weekStartFor(t.week_start) === week)
  if (options.classId) {
    const own = inWeek.filter((t) => t.class_id === options.classId).sort(preferred)
    if (own.length) return own[0]
  }
  const wide = inWeek.filter((t) => !t.class_id).sort(preferred)
  return wide[0] ?? null
}

/** Themes whose week overlaps from..to (inclusive), school-wide first within a week. Invalid or reversed range gives []. */
export function themesForRange(
  themes: readonly WeeklyTheme[] | null | undefined,
  from: string,
  to: string,
): WeeklyTheme[] {
  if (!themes?.length || !isDateString(from) || !isDateString(to) || from > to) return []
  const seen = new Set<string>()
  return themes
    .filter((t) => {
      const start = t ? weekStartFor(t.week_start) : null
      if (!start || start > to || addDays(start, 6) < from || seen.has(t.id)) return false
      seen.add(t.id)
      return true
    })
    .sort(
      (a, b) =>
        (weekStartFor(a.week_start) ?? '').localeCompare(weekStartFor(b.week_start) ?? '') ||
        Number(Boolean(a.class_id)) - Number(Boolean(b.class_id)) ||
        String(a.class_id ?? '').localeCompare(String(b.class_id ?? '')) ||
        String(a.id).localeCompare(String(b.id)),
    )
}

/** What this theme asks of one subject (case-insensitive). Null when the subject has no focus or is blank. */
export function subjectFocusFor(theme: WeeklyTheme | null | undefined, subject: string): string | null {
  const wanted = typeof subject === 'string' ? oneLine(subject).toLowerCase() : ''
  if (!theme || !wanted || !Array.isArray(theme.subject_focus)) return null
  const hit = theme.subject_focus.find((s) => s && oneLine(s.subject ?? '').toLowerCase() === wanted)
  const focus = hit?.focus?.trim()
  return focus ? focus : null
}

const SUMMARY_LINE_MAX = 160

function firstSentence(text: string) {
  const flat = oneLine(text)
  if (!flat) return ''
  const m = flat.match(/^.*?[.!?](?=\s|$)/)
  const sentence = m ? m[0] : flat
  return sentence.length > SUMMARY_LINE_MAX ? `${sentence.slice(0, SUMMARY_LINE_MAX - 1).trimEnd()}…` : sentence
}

/** Plain text of the description, or of the legacy summary when there is no description. */
export function themeDescriptionText(
  theme: { summary?: string; description_html?: string } | null | undefined,
): string {
  const fromHtml = htmlToPlainText(theme?.description_html)
  if (fromHtml) return fromHtml
  return typeof theme?.summary === 'string' ? theme.summary.trim() : ''
}

/** Short text for banners and emails: the question, then the first sentence of the summary if there is one. */
export function themeSummaryLine(
  theme: (Pick<WeeklyTheme, 'question' | 'summary'> & { description_html?: string }) | null | undefined,
): string {
  const question = typeof theme?.question === 'string' ? oneLine(theme.question) : ''
  if (!question) return ''
  const text = themeDescriptionText(theme)
  const sentence = text ? firstSentence(text) : ''
  if (!sentence) return question
  return /[?.!]$/.test(question) ? `${question} ${sentence}` : `${question}: ${sentence}`
}
