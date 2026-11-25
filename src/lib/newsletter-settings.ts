// Per-school newsletter section settings. Stored inside the existing schools.module_visibility JSON
// column under `newsletter_settings` (no migration). Defaults keep every existing school unchanged:
// both sections on, the weekly theme titled "Our weekly theme".

export const DEFAULT_WEEKLY_THEME_LABEL = 'Our weekly theme'
export const WEEKLY_THEME_LABEL_MAX = 60

export type NewsletterSettings = {
  weeklyThemeEnabled: boolean
  skillsEnabled: boolean
  weeklyThemeLabel: string
}

export const DEFAULT_NEWSLETTER_SETTINGS: NewsletterSettings = {
  weeklyThemeEnabled: true,
  skillsEnabled: true,
  weeklyThemeLabel: DEFAULT_WEEKLY_THEME_LABEL,
}

const clean = (value: string) => value.replace(/\s+/g, ' ').trim()

/** Reads the stored shape ({ weekly_theme_enabled, skills_enabled, weekly_theme_label }), falling back to defaults per field. */
export function parseNewsletterSettings(value: unknown): NewsletterSettings {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  const label = typeof raw.weekly_theme_label === 'string' ? clean(raw.weekly_theme_label).slice(0, WEEKLY_THEME_LABEL_MAX) : ''
  return {
    weeklyThemeEnabled: typeof raw.weekly_theme_enabled === 'boolean' ? raw.weekly_theme_enabled : true,
    skillsEnabled: typeof raw.skills_enabled === 'boolean' ? raw.skills_enabled : true,
    weeklyThemeLabel: label || DEFAULT_WEEKLY_THEME_LABEL,
  }
}

/** The JSON stored in module_visibility. Default values are omitted so untouched schools store nothing. */
export function serializeNewsletterSettings(s: NewsletterSettings): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {}
  if (!s.weeklyThemeEnabled) out.weekly_theme_enabled = false
  if (!s.skillsEnabled) out.skills_enabled = false
  if (s.weeklyThemeLabel !== DEFAULT_WEEKLY_THEME_LABEL) out.weekly_theme_label = s.weeklyThemeLabel
  return Object.keys(out).length ? out : undefined
}

export type ParsedSettingsRequest = { ok: true; value: NewsletterSettings } | { ok: false; error: string }

/** Validates a PUT body { weeklyThemeEnabled, skillsEnabled, weeklyThemeLabel }. A blank label means the default. */
export function parseSettingsRequest(body: unknown): ParsedSettingsRequest {
  const b = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  if (!b) return { ok: false, error: 'Send the newsletter settings to save.' }
  if (typeof b.weeklyThemeEnabled !== 'boolean' || typeof b.skillsEnabled !== 'boolean')
    return { ok: false, error: 'Choose on or off for each section.' }
  const rawLabel = b.weeklyThemeLabel === undefined || b.weeklyThemeLabel === null ? '' : b.weeklyThemeLabel
  if (typeof rawLabel !== 'string') return { ok: false, error: 'The section name must be text.' }
  const label = clean(rawLabel)
  if (label.length > WEEKLY_THEME_LABEL_MAX)
    return { ok: false, error: `Keep the section name to ${WEEKLY_THEME_LABEL_MAX} characters or fewer.` }
  return {
    ok: true,
    value: { weeklyThemeEnabled: b.weeklyThemeEnabled, skillsEnabled: b.skillsEnabled, weeklyThemeLabel: label || DEFAULT_WEEKLY_THEME_LABEL },
  }
}
