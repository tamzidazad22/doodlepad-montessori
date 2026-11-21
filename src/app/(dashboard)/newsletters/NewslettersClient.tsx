'use client'

import { useCallback, useEffect, useId, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from 'lucide-react'
import {
  MAX_BODY_LENGTH,
  MAX_HEADING_LENGTH,
  MAX_SECTIONS,
  MAX_TITLE_LENGTH,
  presetRange,
  rangeError,
  renderNewsletterText,
  sectionOps,
  type Newsletter,
  type NewsletterSummary,
  type NewsletterSection,
} from '@/lib/newsletter'
import { formatRange } from '@/lib/week-calendar'

type ClassOption = { id: string; name: string }
type Editing = {
  id: string | null
  version: number
  status: 'draft' | 'sent'
  title: string
  dateFrom: string
  dateTo: string
  classId: string
  sections: NewsletterSection[]
  notes: string[]
}
type Screen = { kind: 'list' } | { kind: 'setup' } | { kind: 'edit' }
type Status = { tone: 'ok' | 'error'; text: string } | null

const NOT_ON = "Newsletters aren't switched on for this school yet. Ask your Doodlepad administrator."

const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--navy-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
const btnSecondary =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--line)] bg-white px-4 py-2 text-sm font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
const btnIcon =
  'inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] disabled:cursor-not-allowed disabled:opacity-40'
const field =
  'w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]'
const card = 'rounded-[12px] border border-[var(--line)] bg-white p-4 sm:p-5'

type Reply<T> = { ok: true; data: T } | { ok: false; status: number; error: string }

async function request<T>(url: string, init?: RequestInit): Promise<Reply<T>> {
  let res: Response
  try {
    res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } })
  } catch {
    return { ok: false, status: 0, error: 'You appear to be offline. Check your connection and try again.' }
  }
  let body: unknown = null
  try {
    body = await res.json()
  } catch {
    body = null
  }
  if (!res.ok) {
    const message = (body as { error?: string } | null)?.error
    return { ok: false, status: res.status, error: res.status === 503 ? NOT_ON : message || 'Something went wrong. Try again.' }
  }
  return { ok: true, data: body as T }
}

function Counter({ value, max }: { value: number; max: number }) {
  const over = value > max
  return (
    <span className={`text-xs ${over ? 'font-semibold text-red-700' : 'text-[var(--slate)]'}`}>
      {value} / {max}
      {over ? ' (too long)' : ''}
    </span>
  )
}

export default function NewslettersClient({ classes, today }: { classes: ClassOption[]; today: string }) {
  const uid = useId()
  const [screen, setScreen] = useState<Screen>({ kind: 'list' })
  const [list, setList] = useState<NewsletterSummary[] | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [tab, setTab] = useState<'edit' | 'preview'>('edit')

  // Setup form
  const [preset, setPreset] = useState<'this_week' | 'last_week' | 'this_month' | 'custom'>('this_week')
  const initial = presetRange('this_week', today) ?? { from: today, to: today }
  const [from, setFrom] = useState(initial.from)
  const [to, setTo] = useState(initial.to)
  const [audience, setAudience] = useState('')

  const className = useCallback((id: string | null) => (id ? (classes.find((c) => c.id === id)?.name ?? 'A class') : 'All families'), [classes])

  const loadList = useCallback(async () => {
    const res = await request<{ newsletters: NewsletterSummary[] }>('/api/newsletters')
    if (res.ok) {
      setList(res.data.newsletters)
      setUnavailable(false)
    } else if (res.status === 503) {
      setUnavailable(true)
      setList([])
    } else {
      setList([])
      setStatus({ tone: 'error', text: res.error })
    }
  }, [])

  useEffect(() => {
    void loadList()
  }, [loadList])

  function choosePreset(next: typeof preset) {
    setPreset(next)
    if (next !== 'custom') {
      const r = presetRange(next, today)
      if (r) {
        setFrom(r.from)
        setTo(r.to)
      }
    }
  }

  async function buildDraft() {
    const problem = rangeError({ from, to })
    if (problem) return setStatus({ tone: 'error', text: problem })
    setBusy(true)
    setStatus(null)
    const res = await request<{
      draft: { title: string; sections: NewsletterSection[]; notes: string[] }
    }>('/api/newsletters/draft', { method: 'POST', body: JSON.stringify({ from, to, classId: audience || undefined }) })
    setBusy(false)
    if (!res.ok) {
      if (res.status === 503) setUnavailable(true)
      return setStatus({ tone: 'error', text: res.error })
    }
    setEditing({
      id: null,
      version: 0,
      status: 'draft',
      title: res.data.draft.title,
      dateFrom: from,
      dateTo: to,
      classId: audience,
      sections: res.data.draft.sections,
      notes: res.data.draft.notes,
    })
    setTab('edit')
    setScreen({ kind: 'edit' })
    setStatus({ tone: 'ok', text: 'Draft built from your school data. Edit it, then save. It has not been saved yet.' })
  }

  async function open(id: string) {
    setBusy(true)
    setStatus(null)
    const res = await request<{ newsletter: Newsletter }>(`/api/newsletters?id=${encodeURIComponent(id)}`)
    setBusy(false)
    if (!res.ok) return setStatus({ tone: 'error', text: res.error })
    const n = res.data.newsletter
    setEditing({
      id: n.id,
      version: n.version,
      status: n.status,
      title: n.title,
      dateFrom: n.date_from,
      dateTo: n.date_to,
      classId: n.class_id ?? '',
      sections: n.sections,
      notes: [],
    })
    setTab('edit')
    setScreen({ kind: 'edit' })
  }

  async function save() {
    if (!editing || editing.status !== 'draft') return
    setBusy(true)
    setStatus(null)
    const res = await request<{ newsletter: Newsletter }>('/api/newsletters', {
      method: 'POST',
      body: JSON.stringify({
        id: editing.id ?? undefined,
        version: editing.id ? editing.version : undefined,
        classId: editing.classId || undefined,
        title: editing.title,
        dateFrom: editing.dateFrom,
        dateTo: editing.dateTo,
        sections: editing.sections,
      }),
    })
    setBusy(false)
    if (!res.ok) {
      return setStatus({
        tone: 'error',
        text: res.status === 409 ? 'Someone else changed this newsletter. Reopen it from the list to get the latest version, then redo your edits.' : res.error,
      })
    }
    const n = res.data.newsletter
    setEditing({ ...editing, id: n.id, version: n.version, title: n.title, sections: n.sections })
    setStatus({ tone: 'ok', text: 'Draft saved. It has not been sent.' })
    void loadList()
  }

  async function remove() {
    if (!editing?.id || editing.status !== 'draft') return
    if (!window.confirm('Delete this draft? This cannot be undone.')) return
    setBusy(true)
    const res = await request<{ deleted: boolean }>(`/api/newsletters?id=${encodeURIComponent(editing.id)}`, { method: 'DELETE' })
    setBusy(false)
    if (!res.ok) return setStatus({ tone: 'error', text: res.error })
    setEditing(null)
    setScreen({ kind: 'list' })
    setStatus({ tone: 'ok', text: 'Draft deleted.' })
    void loadList()
  }

  const patch = (changes: Partial<Editing>) => setEditing((e) => (e ? { ...e, ...changes } : e))
  const readOnly = editing?.status === 'sent'

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--navy)]">Newsletters</h1>
          <p className="mt-1 text-sm text-[var(--slate)]">
            Build a family newsletter from your inquiry theme, lessons and skills, then edit it your way.
          </p>
        </div>
        {screen.kind === 'list' && (
          <button
            type="button"
            className={btnPrimary}
            disabled={unavailable}
            onClick={() => {
              setStatus(null)
              setScreen({ kind: 'setup' })
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> New newsletter
          </button>
        )}
      </header>

      <div role="status" aria-live="polite" className={status ? '' : 'sr-only'}>
        {status && (
          <p
            className={`rounded-[12px] border px-4 py-3 text-sm ${
              status.tone === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-[var(--emerald-tint)] text-emerald-900'
            }`}
          >
            {status.tone === 'error' ? 'Problem: ' : ''}
            {status.text}
          </p>
        )}
      </div>

      {unavailable && screen.kind === 'list' && (
        <div className={card}>
          <h2 className="text-base font-bold text-[var(--navy)]">Newsletters are not available yet</h2>
          <p className="mt-1 text-sm text-[var(--slate)]">{NOT_ON}</p>
        </div>
      )}

      {screen.kind === 'list' && !unavailable && (
        <section className={card} aria-labelledby={`${uid}-list`}>
          <h2 id={`${uid}-list`} className="text-base font-bold text-[var(--navy)]">
            Your newsletters
          </h2>
          {list === null ? (
            <p className="mt-3 text-sm text-[var(--slate)]">Loading your newsletters...</p>
          ) : list.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--slate)]">
              No newsletters yet. Choose New newsletter to build your first draft from this week of learning.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--line)]">
              {list.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => void open(n.id)}
                    disabled={busy}
                    className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-3 text-left hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]"
                  >
                    <span>
                      <span className="block text-sm font-semibold text-[var(--navy)]">{n.title}</span>
                      <span className="block text-xs text-[var(--slate)]">
                        {formatRange(n.date_from, n.date_to)} · {className(n.class_id)}
                        {n.updated_at ? ` · Updated ${new Date(n.updated_at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
                      </span>
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        n.status === 'sent'
                          ? 'border-emerald-200 bg-[var(--emerald-tint)] text-emerald-900'
                          : 'border-[var(--line)] bg-[var(--bg-soft)] text-slate-700'
                      }`}
                    >
                      {n.status === 'sent' ? 'Sent' : 'Draft'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {screen.kind === 'setup' && (
        <section className={card} aria-labelledby={`${uid}-setup`}>
          <h2 id={`${uid}-setup`} className="text-base font-bold text-[var(--navy)]">
            Build a draft
          </h2>
          <fieldset className="mt-4">
            <legend className="text-sm font-semibold text-[var(--navy)]">Dates to cover</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(
                [
                  ['this_week', 'This week'],
                  ['last_week', 'Last week'],
                  ['this_month', 'This month'],
                  ['custom', 'Custom'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={preset === key}
                  onClick={() => choosePreset(key)}
                  className={`rounded-lg border px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] ${
                    preset === key
                      ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-emerald-900'
                      : 'border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium text-[var(--navy)]">
                From
                <input
                  type="date"
                  className={`${field} mt-1`}
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value)
                    setPreset('custom')
                  }}
                />
              </label>
              <label className="block text-sm font-medium text-[var(--navy)]">
                To
                <input
                  type="date"
                  className={`${field} mt-1`}
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value)
                    setPreset('custom')
                  }}
                />
              </label>
            </div>
            <p className="mt-2 text-xs text-[var(--slate)]">Up to 93 days, so a weekly or a monthly newsletter both work.</p>
          </fieldset>
          <label className="mt-4 block text-sm font-medium text-[var(--navy)]">
            Who is it for?
            <select className={`${field} mt-1`} value={audience} onChange={(e) => setAudience(e.target.value)}>
              <option value="">All families</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-3 text-xs text-[var(--slate)]">
            Drafts only use whole-class facts: the theme, activity titles and skills practised. No child names, notes or attendance.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} onClick={() => void buildDraft()} disabled={busy}>
              {busy ? 'Building...' : 'Build draft'}
            </button>
            <button type="button" className={btnSecondary} onClick={() => setScreen({ kind: 'list' })} disabled={busy}>
              Cancel
            </button>
          </div>
        </section>
      )}

      {screen.kind === 'edit' && editing && (
        <section aria-label="Newsletter editor" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={btnSecondary}
              onClick={() => {
                setScreen({ kind: 'list' })
                setEditing(null)
                setStatus(null)
              }}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to newsletters
            </button>
            <span className="text-sm text-[var(--slate)]">
              {formatRange(editing.dateFrom, editing.dateTo)} · {className(editing.classId || null)} ·{' '}
              <strong className="text-[var(--navy)]">{readOnly ? 'Sent (read only)' : editing.id ? 'Draft' : 'Unsaved draft'}</strong>
            </span>
          </div>

          <p className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-soft)] px-4 py-3 text-sm text-[var(--navy)]">
            Sending comes next: this draft is saved but not sent.
          </p>

          {editing.notes.length > 0 && (
            <ul className="list-disc space-y-1 rounded-[12px] border border-[var(--line)] bg-white py-3 pl-8 pr-4 text-sm text-[var(--slate)]">
              {editing.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}

          <div className="flex gap-2 lg:hidden" role="tablist" aria-label="Editor or preview">
            {(['edit', 'preview'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] ${
                  tab === t ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-emerald-900' : 'border-[var(--line)] bg-white text-[var(--navy)]'
                }`}
              >
                {t === 'edit' ? 'Edit' : 'Preview'}
              </button>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={`${tab === 'edit' ? 'block' : 'hidden'} space-y-4 lg:block`}>
              <div className={card}>
                <div className="flex items-center justify-between">
                  <label htmlFor={`${uid}-title`} className="text-sm font-semibold text-[var(--navy)]">
                    Title
                  </label>
                  <Counter value={editing.title.length} max={MAX_TITLE_LENGTH} />
                </div>
                <input
                  id={`${uid}-title`}
                  className={`${field} mt-1`}
                  value={editing.title}
                  readOnly={readOnly}
                  onChange={(e) => patch({ title: e.target.value })}
                />
              </div>

              {editing.sections.map((s, i) => (
                <div key={s.id} className={card}>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`${uid}-h-${s.id}`} className="text-sm font-semibold text-[var(--navy)]">
                      Section {i + 1} heading
                    </label>
                    <Counter value={s.heading.length} max={MAX_HEADING_LENGTH} />
                  </div>
                  <input
                    id={`${uid}-h-${s.id}`}
                    className={`${field} mt-1`}
                    value={s.heading}
                    readOnly={readOnly}
                    onChange={(e) => patch({ sections: sectionOps.updateSection(editing.sections, s.id, { heading: e.target.value }) })}
                  />
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <label htmlFor={`${uid}-b-${s.id}`} className="text-sm font-semibold text-[var(--navy)]">
                      Section {i + 1} text
                    </label>
                    <Counter value={s.body.length} max={MAX_BODY_LENGTH} />
                  </div>
                  <textarea
                    id={`${uid}-b-${s.id}`}
                    rows={s.kind === 'text' ? 5 : 7}
                    className={`${field} mt-1`}
                    value={s.body}
                    readOnly={readOnly}
                    onChange={(e) => patch({ sections: sectionOps.updateSection(editing.sections, s.id, { body: e.target.value }) })}
                  />
                  {!readOnly && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={btnIcon}
                        aria-label={`Move section ${i + 1} up`}
                        disabled={i === 0}
                        onClick={() => patch({ sections: sectionOps.moveSection(editing.sections, s.id, -1) })}
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={btnIcon}
                        aria-label={`Move section ${i + 1} down`}
                        disabled={i === editing.sections.length - 1}
                        onClick={() => patch({ sections: sectionOps.moveSection(editing.sections, s.id, 1) })}
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={btnSecondary}
                        onClick={() => patch({ sections: sectionOps.removeSection(editing.sections, s.id) })}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove section
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {!readOnly && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={btnSecondary}
                    disabled={editing.sections.length >= MAX_SECTIONS}
                    onClick={() => patch({ sections: sectionOps.addTextSection(editing.sections, 'A note') })}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" /> Add text section
                  </button>
                  <button type="button" className={btnPrimary} onClick={() => void save()} disabled={busy}>
                    {busy ? 'Saving...' : 'Save draft'}
                  </button>
                  {editing.id && (
                    <button type="button" className={btnSecondary} onClick={() => void remove()} disabled={busy}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete draft
                    </button>
                  )}
                </div>
              )}
              {editing.sections.length >= MAX_SECTIONS && !readOnly && (
                <p className="text-xs text-[var(--slate)]">A newsletter can have up to {MAX_SECTIONS} sections.</p>
              )}
            </div>

            <div className={`${tab === 'preview' ? 'block' : 'hidden'} lg:block`}>
              <div className={`${card} lg:sticky lg:top-4`}>
                <h2 className="text-sm font-semibold text-[var(--navy)]">Preview</h2>
                <pre
                  aria-label="Newsletter preview"
                  className="mt-2 max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[var(--bg-soft)] p-4 font-sans text-sm leading-relaxed text-[var(--navy)]"
                >
                  {renderNewsletterText({
                    title: editing.title,
                    date_from: editing.dateFrom,
                    date_to: editing.dateTo,
                    sections: editing.sections,
                  })}
                </pre>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
