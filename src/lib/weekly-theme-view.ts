import { addDays, isDateString, mondayOf } from '@/lib/week-calendar'
import { formatBytes } from '@/lib/weekly-theme-files'
import { htmlToPlainText, isRichTextEmpty, plainTextToHtml, sanitizeRichHtml } from '@/lib/rich-text'
import {
  MAX_FOCUS_ITEMS,
  MAX_SUBJECT_LENGTH,
  validateThemeInput,
  type SubjectFocus,
  type ThemeInput,
  type ThemeLesson,
  type WeeklyTheme,
} from '@/lib/weekly-theme'

// Pure view-model helpers for the weekly theme editor and banners (WT-2). No React, no Next, no
// Supabase: everything here is unit tested. Dates are yyyy-mm-dd school dates (Monday to Sunday).

export const SCHOOL_SCOPE = 'school'
export const SUGGESTED_SUBJECTS = ['ELA', 'Math', 'Science', 'Social studies'] as const
export const BANNER_TITLE = "This week's theme"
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

/** The week before / after the week containing `weekStart`. */
export function shiftWeek(weekStart: string, weeks: number): string {
  if (!isDateString(weekStart) || !Number.isInteger(weeks)) return weekStart
  return addDays(mondayOf(weekStart), weeks * 7)
}

export type BannerModel = {
  title: string
  question: string
  /** Safe HTML: the description, or the legacy plain summary turned into paragraphs. */
  descriptionHtml: string
  /** Plain text length decides whether the banner clamps the description. */
  summaryIsLong: boolean
  thumbnailUrl: string | null
  attachments: { name: string; url: string; size: string }[]
  items: SubjectFocus[]
}

/** What the banner and the page show. Null (render nothing) when there is no theme or it has no question. */
export function bannerModel(theme: Partial<WeeklyTheme> | null | undefined): BannerModel | null {
  if (!theme || typeof theme.question !== 'string') return null
  const question = theme.question.replace(/\s+/g, ' ').trim()
  if (!question) return null
  const fromHtml = isRichTextEmpty(theme.description_html) ? '' : sanitizeRichHtml(theme.description_html)
  const descriptionHtml = fromHtml || plainTextToHtml(theme.summary)
  const items = (Array.isArray(theme.subject_focus) ? theme.subject_focus : [])
    .filter((s) => s && typeof s.subject === 'string' && s.subject.trim())
    .map((s) => ({ subject: s.subject.trim(), focus: typeof s.focus === 'string' ? s.focus.trim() : '' }))
  const attachments = (Array.isArray(theme.attachments) ? theme.attachments : [])
    .filter((f) => f && typeof f.url === 'string' && /^https?:\/\//i.test(f.url))
    .map((f) => ({ name: f.name, url: f.url as string, size: formatBytes(f.size) }))
  const thumb = typeof theme.thumbnail_url === 'string' && /^https?:\/\//i.test(theme.thumbnail_url) ? theme.thumbnail_url : null
  return {
    title: BANNER_TITLE,
    question,
    descriptionHtml,
    summaryIsLong: htmlToPlainText(descriptionHtml).length > SUMMARY_CLAMP_CHARS,
    thumbnailUrl: thumb,
    attachments,
    items,
  }
}

export type UploadedFile = { name: string; path: string; size: number; type: string; url?: string }

export type SubjectDetail = {
  focus: string
  plan_id?: string
  unit_index?: number
  unit_title?: string
  skills: string[]
  lessons?: ThemeLesson[]
}

export type ThemeFormState = {
  question: string
  descriptionHtml: string
  subjects: string[]
  /** Per-subject focus text, unit link, and skills. Keyed by subject name. */
  subjectDetails?: Record<string, SubjectDetail>
  thumbnail: UploadedFile | null
  attachments: UploadedFile[]
}

export const emptyForm = (): ThemeFormState => ({
  question: '',
  descriptionHtml: '',
  subjects: [],
  thumbnail: null,
  attachments: [],
})

export function formStateFromTheme(theme: Partial<WeeklyTheme> | null | undefined): ThemeFormState {
  if (!theme) return emptyForm()
  const description = isRichTextEmpty(theme.description_html) ? '' : (theme.description_html ?? '')
  const sfList = Array.isArray(theme.subject_focus) ? theme.subject_focus : []
  const subjectDetails: Record<string, SubjectDetail> = {}
  for (const s of sfList) {
    if (typeof s?.subject === 'string' && s.subject) {
      subjectDetails[s.subject] = {
        focus: typeof s.focus === 'string' ? s.focus.trim() : '',
        plan_id: typeof s.plan_id === 'string' ? s.plan_id : undefined,
        unit_index: typeof s.unit_index === 'number' ? s.unit_index : undefined,
        unit_title: typeof s.unit_title === 'string' ? s.unit_title : undefined,
        skills: Array.isArray(s.skills) ? (s.skills as string[]).filter(Boolean) : [],
        lessons: Array.isArray(s.lessons) ? s.lessons : [],
      }
    }
  }
  return {
    question: typeof theme.question === 'string' ? theme.question : '',
    // An old plain summary becomes the description the first time the theme is edited.
    descriptionHtml: description || plainTextToHtml(theme.summary),
    subjects: sfList.map((s) => (typeof s?.subject === 'string' ? s.subject : '')).filter(Boolean),
    subjectDetails,
    thumbnail:
      typeof theme.thumbnail_path === 'string' && theme.thumbnail_path
        ? { name: 'Thumbnail', path: theme.thumbnail_path, size: 0, type: 'image/*', url: theme.thumbnail_url ?? undefined }
        : null,
    attachments: Array.isArray(theme.attachments) ? theme.attachments.map((f) => ({ ...f })) : [],
  }
}

/** Toggles a subject on or off (case-insensitive). Blank text is ignored and the list is capped. */
export function toggleSubject(subjects: readonly string[], subject: string): string[] {
  const name = subject.replace(/\s+/g, ' ').trim()
  if (!name) return [...subjects]
  const lower = name.toLowerCase()
  if (subjects.some((s) => s.toLowerCase() === lower)) return subjects.filter((s) => s.toLowerCase() !== lower)
  return subjects.length >= MAX_FOCUS_ITEMS ? [...subjects] : [...subjects, name.slice(0, MAX_SUBJECT_LENGTH)]
}

/** Only the question is needed. Focus text from subjectDetails takes priority; falls back to the
 *  previous theme's focus so existing data is not lost. Unit links and skills are passed through. */
export function themeInputFromForm(
  form: ThemeFormState,
  weekStart: string,
  previous?: Partial<WeeklyTheme> | null,
): ThemeInput {
  const oldFocus = new Map(
    (previous?.subject_focus ?? []).map((s) => [String(s.subject).toLowerCase(), String(s.focus ?? '')]),
  )
  return {
    week_start: weekStart,
    question: form.question,
    summary: '',
    description_html: form.descriptionHtml,
    thumbnail_path: form.thumbnail?.path ?? null,
    attachments: form.attachments.map(({ name, path, size, type }) => ({ name, path, size, type })),
    subject_focus: form.subjects.map((subject) => {
      const details = form.subjectDetails?.[subject]
      const prevSubject = (previous?.subject_focus ?? []).find(
        (s) => s.subject.toLowerCase() === subject.toLowerCase(),
      )
      const focus =
        previous !== undefined
          ? (oldFocus.get(subject.toLowerCase()) ?? details?.focus ?? '')
          : (details?.plan_id || details?.unit_title ? (details?.focus ?? '') : '')
      const lessons = details?.lessons !== undefined ? details.lessons : prevSubject?.lessons
      return {
        subject,
        focus,
        ...(details?.plan_id ? { plan_id: details.plan_id } : {}),
        ...(details?.unit_index !== undefined ? { unit_index: details.unit_index } : {}),
        ...(details?.unit_title ? { unit_title: details.unit_title } : {}),
        ...(details?.skills?.length ? { skills: details.skills } : {}),
        ...(lessons?.length ? { lessons } : {}),
      }
    }),
  }
}

/** The POST /api/weekly-themes body for this form. version is the saved theme's version, or omitted to create. */
export function requestBodyFromForm(
  form: ThemeFormState,
  options: { weekStart: string; scope: string; version?: number; previous?: Partial<WeeklyTheme> | null },
) {
  const input = themeInputFromForm(form, options.weekStart, options.previous)
  return {
    ...(options.scope !== SCHOOL_SCOPE ? { classId: options.scope } : {}),
    weekStart: input.week_start,
    question: input.question,
    summary: input.summary,
    descriptionHtml: input.description_html,
    thumbnailPath: input.thumbnail_path,
    attachments: input.attachments,
    subjectFocus: input.subject_focus,
    ...(options.version ? { version: options.version } : {}),
  }
}

/** Client-side check with the same rules as the server. Only the question can be missing. */
export function formError(form: ThemeFormState, weekStart: string): string | null {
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

/** Friendly text for an API failure status; falls back to the server's own message. */
export function themeErrorMessage(status: number, serverMessage?: string | null): string {
  if (status === 503)
    return "Weekly themes aren't switched on for this school yet. Ask your Doodlepad administrator."
  if (status === 409) return serverMessage || 'This theme changed. Reload to see the latest version.'
  return serverMessage || 'Weekly themes could not be saved. Try again.'
}
