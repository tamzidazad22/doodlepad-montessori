'use client'

import { useId, useState } from 'react'
import { WEEKLY_THEME_LABEL_MAX, type NewsletterSettings } from '@/lib/newsletter-settings'

const field =
  'w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]'
const btnSecondary =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--line)] bg-white px-4 py-2 text-sm font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'

/** School-wide choices for which automatic sections a new newsletter draft starts with. */
export default function NewsletterSectionSettings({
  settings,
  onSaved,
}: {
  settings: NewsletterSettings
  onSaved: (next: NewsletterSettings) => void
}) {
  const uid = useId()
  const [weeklyThemeEnabled, setWeeklyThemeEnabled] = useState(settings.weeklyThemeEnabled)
  const [skillsEnabled, setSkillsEnabled] = useState(settings.skillsEnabled)
  const [label, setLabel] = useState(settings.weeklyThemeLabel)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  async function save() {
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch('/api/newsletters/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weeklyThemeEnabled, skillsEnabled, weeklyThemeLabel: label }),
      })
      const body = (await res.json().catch(() => null)) as { error?: string; settings?: NewsletterSettings } | null
      if (!res.ok || !body?.settings) {
        setMessage({ tone: 'error', text: body?.error || 'Your settings could not be saved. Try again.' })
        return
      }
      setLabel(body.settings.weeklyThemeLabel)
      onSaved(body.settings)
      setMessage({ tone: 'ok', text: 'Saved. New drafts will use these choices.' })
    } catch {
      setMessage({ tone: 'error', text: 'You appear to be offline. Check your connection and try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="mt-4 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/50 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-[var(--navy)]">Sections for your school</summary>
      <div className="mt-3 space-y-4">
        <p className="text-xs text-[var(--slate)]">
          These choices apply to every new draft. Drafts you have already saved are not changed.
        </p>
        <div>
          <label className="flex items-start gap-2 text-sm font-medium text-[var(--navy)]">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4"
              checked={weeklyThemeEnabled}
              onChange={(e) => setWeeklyThemeEnabled(e.target.checked)}
            />
            <span>
              Include a weekly theme section
              <span className="mt-0.5 block text-xs font-normal text-[var(--slate)]">
                Shares the theme you set for the week (on the Weekly Theme page), such as a big question the whole class explores. Turn it off if your school does not use one.
              </span>
            </span>
          </label>
          {weeklyThemeEnabled && (
            <label className="mt-3 block pl-6 text-sm font-medium text-[var(--navy)]" htmlFor={`${uid}-label`}>
              Section name
              <input
                id={`${uid}-label`}
                className={`${field} mt-1`}
                value={label}
                maxLength={WEEKLY_THEME_LABEL_MAX}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Our weekly theme"
              />
              <span className="mt-1 block text-xs font-normal text-[var(--slate)]">
                Rename it to fit how you use it, for example This week&apos;s activity, Cooking or Field trip.
              </span>
            </label>
          )}
        </div>
        <label className="flex items-start gap-2 text-sm font-medium text-[var(--navy)]">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4"
            checked={skillsEnabled}
            onChange={(e) => setSkillsEnabled(e.target.checked)}
          />
          <span>
            Include a skills practised section
            <span className="mt-0.5 block text-xs font-normal text-[var(--slate)]">
              Lists the skills and goals the class worked on, with how often. Turn it off if learning is individual and you do not track skills for the whole group.
            </span>
          </span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btnSecondary} onClick={() => void save()} disabled={busy}>
            {busy ? 'Saving...' : 'Save sections'}
          </button>
          {message && (
            <p role={message.tone === 'error' ? 'alert' : 'status'} className={`text-sm ${message.tone === 'error' ? 'text-red-700' : 'text-emerald-700'}`}>
              {message.text}
            </p>
          )}
        </div>
      </div>
    </details>
  )
}
