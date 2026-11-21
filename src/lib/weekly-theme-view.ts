import { addDays, isDateString, mondayOf } from '@/lib/week-calendar'
import {
  MAX_FOCUS_ITEMS,
  validateThemeInput,
  type SubjectFocus,
  type ThemeInput,
  type WeeklyTheme,
} from '@/lib/weekly-theme'

// Pure view-model helpers for the weekly theme editor and banners (WT-2). No React, no Next, no
// Supabase: everything here is unit tested. Dates are yyyy-mm-dd school dates (Monday to Sunday).

export const SCHOOL_SCOPE = 'school'
export const SUGGESTED_SUBJECTS = ['ELA', 'Math', 'Science', 'Social studies'] as const
export const BANNER_TITLE = "This week's inquiry"
/** Summaries longer than this get a "Read more" control in the banner. */
export const SUMMARY_CLAMP_CHARS = 180

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function dayLabel(date: string, withYear: boolean) {
  const d = new Date(`${date}T00:00:00Z`)
  const base = `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
  return withYear ? `${base} ${d.getUTCFullYear()}` : base
}

/** "Mon 24 Nov – Sun 30 Nov" for the week containing weekStart. Empty text for an invalid date. */
export function weekRangeLabel(weekStart: string, options: { includeYear?: boolean } = {}): string {
  if (!isDateString(weekStart)) return ''
  const start = mondayOf(weekStart)
  return `${dayLabel(start, false)} – ${dayLabel(addDays(start, 6), Boolean(options.includeYear))}`
}

/** The Monday of each of the next `count` weeks, beginning with the week containing `from`. */
export function upcomingWeeks(from: string, count: number): string[] {
  if (!isDateString(from) || !Number.isInteger(count) || count <= 0) return []
  const first = mondayOf(from)
  return Array.from({ length: Math.min(count, 52) }, (_, i) => addDays(first, i * 7))
}

/** The week before / after the week containing `weekStart`. */
export function shiftWeek(weekStart: string, weeks: number): string {
  if (!isDateString(weekStart) || !Number.isInteger(weeks)) return weekStart
  return addDays(mondayOf(weekStart), weeks * 7)
}

export type BannerModel = {
  title: string
  question: string
  summary: string
  /** True when the summary is long enough to be clamped with a Read more control. */
  summaryIsLong: boolean
  items: SubjectFocus[]
}

/** What the banner shows. Null (render nothing) when there is no theme or it has no question. */
export function bannerModel(theme: Partial<WeeklyTheme> | null | undefined): BannerModel | null {
  if (!theme || typeof theme.question !== 'string') return null
  const question = theme.question.replace(/\s+/g, ' ').trim()
  if (!question) return null
  const summary = typeof theme.summary === 'string' ? theme.summary.trim() : ''
  const items = (Array.isArray(theme.subject_focus) ? theme.subject_focus : [])
    .filter((s) => s && typeof s.subject === 'string' && s.subject.trim())
    .map((s) => ({ subject: s.subject.trim(), focus: typeof s.focus === 'string' ? s.focus.trim() : '' }))
  return { title: BANNER_TITLE, question, summary, summaryIsLong: summary.length > SUMMARY_CLAMP_CHARS, items }
}

export type FocusRow = { subject: string; focus: string }
export type ThemeFormState = { question: string; summary: string; rows: FocusRow[] }

export const emptyForm = (): ThemeFormState => ({ question: '', summary: '', rows: [] })

export function formStateFromTheme(theme: Partial<WeeklyTheme> | null | undefined): ThemeFormState {
  if (!theme) return emptyForm()
  return {
    question: typeof theme.question === 'string' ? theme.question : '',
    summary: typeof theme.summary === 'string' ? theme.summary : '',
    rows: (Array.isArray(theme.subject_focus) ? theme.subject_focus : []).map((s) => ({
      subject: s?.subject ?? '',
      focus: s?.focus ?? '',
    })),
  }
}

/** Rows with neither a subject nor a focus are dropped; the server checks everything else. */
export function themeInputFromForm(form: ThemeFormState, weekStart: string): ThemeInput {
  return {
    week_start: weekStart,
    question: form.question,
    summary: form.summary,
    subject_focus: form.rows
      .filter((r) => r.subject.trim() || r.focus.trim())
      .map((r) => ({ subject: r.subject, focus: r.focus })),
  }
}

/** The POST /api/weekly-themes body for this form. version is the saved theme's version, or omitted to create. */
export function requestBodyFromForm(
  form: ThemeFormState,
  options: { weekStart: string; scope: string; version?: number },
) {
  const input = themeInputFromForm(form, options.weekStart)
  return {
    ...(options.scope !== SCHOOL_SCOPE ? { classId: options.scope } : {}),
    weekStart: input.week_start,
    question: input.question,
    summary: input.summary,
    subjectFocus: input.subject_focus,
    ...(options.version ? { version: options.version } : {}),
  }
}

/** Client-side check with the same rules as the server. Returns the first message, or null when fine. */
export function formError(form: ThemeFormState, weekStart: string): string | null {
  if (form.rows.length > MAX_FOCUS_ITEMS) return `Add up to ${MAX_FOCUS_ITEMS} subjects.`
  const checked = validateThemeInput(themeInputFromForm(form, weekStart))
  return checked.ok ? null : checked.errors[0]
}

/** Whether this role may change the theme of a scope (SCHOOL_SCOPE or a class id). */
export function canEditScope(role: string, scope: string, classIds: readonly string[]): boolean {
  if (role === 'operator') return true
  if (role !== 'teacher_guide') return false
  if (!scope || scope === SCHOOL_SCOPE) return false
  return classIds.includes(scope)
}

export type ScopeOption = { value: string; label: string; editable: boolean }

/** Scope choices: the whole school first, then each class. Teachers get the school-wide entry read-only. */
export function scopeOptions(role: string, classes: readonly { id: string; name: string }[]): ScopeOption[] {
  const ids = classes.map((c) => c.id)
  return [
    { value: SCHOOL_SCOPE, label: 'Whole school', editable: canEditScope(role, SCHOOL_SCOPE, ids) },
    ...classes.map((c) => ({ value: c.id, label: c.name, editable: canEditScope(role, c.id, ids) })),
  ]
}

/** The saved theme for exactly this week and scope (a class theme is never swapped for the school-wide one). */
export function themeForScope(
  themes: readonly WeeklyTheme[] | null | undefined,
  weekStart: string,
  scope: string,
): WeeklyTheme | null {
  if (!themes?.length || !isDateString(weekStart)) return null
  const week = mondayOf(weekStart)
  const wantedClass = scope === SCHOOL_SCOPE ? null : scope
  return (
    themes.find(
      (t) => t && isDateString(t.week_start) && mondayOf(t.week_start) === week && (t.class_id ?? null) === wantedClass,
    ) ?? null
  )
}

export type WeekRow = {
  weekStart: string
  label: string
  entries: { id: string; scopeLabel: string; question: string }[]
}

/** One row per week for the at-a-glance list: school-wide first, then classes by name. */
export function weekRows(
  themes: readonly WeeklyTheme[] | null | undefined,
  weeks: readonly string[],
  classNames: Record<string, string>,
): WeekRow[] {
  return weeks.map((weekStart) => {
    const entries = (themes ?? [])
      .filter((t) => t && isDateString(t.week_start) && mondayOf(t.week_start) === weekStart)
      .map((t) => ({
        id: t.id,
        scopeLabel: t.class_id ? (classNames[t.class_id] ?? 'Class') : 'Whole school',
        question: t.question,
        isClass: Boolean(t.class_id),
      }))
      .sort((a, b) => Number(a.isClass) - Number(b.isClass) || a.scopeLabel.localeCompare(b.scopeLabel))
      .map(({ id, scopeLabel, question }) => ({ id, scopeLabel, question }))
    return { weekStart, label: weekRangeLabel(weekStart), entries }
  })
}

/** Friendly text for an API failure status; falls back to the server's own message. */
export function themeErrorMessage(status: number, serverMessage?: string | null): string {
  if (status === 503)
    return "Weekly themes aren't switched on for this school yet. Ask your Doodlepad administrator."
  if (status === 409) return serverMessage || 'This theme changed. Reload to see the latest version.'
  return serverMessage || 'Weekly themes could not be saved. Try again.'
}
