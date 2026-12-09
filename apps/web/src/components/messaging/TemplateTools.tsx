'use client'

import { useCallback, useEffect, useState } from 'react'
import { BookOpenText, Bookmark, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  TEMPLATE_NAME_MAX,
  TEMPLATE_TITLE_MAX,
  bodyMaxFor,
  fillPlaceholders,
  startersFor,
  unfilledPlaceholders,
  type MessageTemplate,
  type TemplateAudience,
  type TemplateKind,
} from '@/lib/message-templates'

export type AppliedTemplate = { title: string; body: string; audience: TemplateAudience | null }

interface Props {
  kind: TemplateKind
  /** What the composer holds now, used by "Save as template". */
  current: { title?: string; body: string }
  /** Placeholder values we already know, such as the recipient's first name. */
  values?: Record<string, string | null | undefined>
  /** Audience to remember with a saved announcement template. */
  audience?: TemplateAudience
  onApply: (applied: AppliedTemplate) => void
}

type Mode = 'closed' | 'list' | 'save' | 'edit'

const field = 'block text-sm font-medium text-gray-700 mb-1'

/** "Use a template" and "Save as template" for a composer, with a small manage view for saved ones. */
export default function TemplateTools({ kind, current, values = {}, audience, onApply }: Props) {
  const [mode, setMode] = useState<Mode>('closed')
  const [saved, setSaved] = useState<MessageTemplate[]>([])
  const [available, setAvailable] = useState(true)
  const [schoolName, setSchoolName] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<MessageTemplate | null>(null)
  const isAnnouncement = kind === 'announcement'

  const applyList = useCallback(
    (res: Response | null, data: { templates?: MessageTemplate[]; available?: boolean; schoolName?: string }) => {
      if (res?.ok) {
        setSaved((data.templates ?? []).filter((t) => t.kind === kind))
        setAvailable(data.available !== false)
        setSchoolName(data.schoolName ?? '')
      } else {
        setAvailable(false)
      }
      setLoaded(true)
    },
    [kind],
  )

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/message-templates')
      applyList(res, await res.json().catch(() => ({})))
    } catch {
      applyList(null, {})
    }
  }, [applyList])

  useEffect(() => {
    let cancelled = false
    fetch('/api/message-templates')
      .then(async (res) => ({ res, data: await res.json().catch(() => ({})) }))
      .catch(() => ({ res: null, data: {} }))
      .then(({ res, data }) => {
        if (!cancelled) applyList(res, data)
      })
    return () => {
      cancelled = true
    }
  }, [applyList])

  const open = (next: Mode) => {
    setError('')
    setNote('')
    setMode(next)
  }

  const apply = (t: MessageTemplate) => {
    const all = { school_name: schoolName, ...values }
    const title = fillPlaceholders(t.title ?? '', all)
    const body = fillPlaceholders(t.body, all)
    onApply({ title, body, audience: t.audience })
    setMode('closed')
  }

  const request = async (url: string, method: string, payload?: unknown) => {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'That did not work. Please try again.')
        return false
      }
      await load()
      return true
    } catch {
      setError('That did not work. Check your connection and try again.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const saveCurrent = async (e: React.FormEvent) => {
    e.preventDefault()
    e.stopPropagation() // the dialog sits inside the composer's own form
    const ok = await request('/api/message-templates', 'POST', {
      kind,
      name,
      title: isAnnouncement ? current.title : undefined,
      body: current.body,
      audience: isAnnouncement ? audience : undefined,
    })
    if (ok) {
      setName('')
      setMode('list')
      setNote('Saved. You will find it in your templates.')
    }
  }

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    e.stopPropagation() // the dialog sits inside the composer's own form
    if (!editing) return
    const ok = await request(`/api/message-templates?id=${editing.id}`, 'PATCH', {
      name: editing.name,
      title: isAnnouncement ? editing.title : undefined,
      body: editing.body,
    })
    if (ok) {
      setEditing(null)
      setMode('list')
    }
  }

  const remove = async (t: MessageTemplate) => {
    if (!window.confirm(`Delete the template "${t.name}"? This cannot be undone.`)) return
    await request(`/api/message-templates?id=${t.id}`, 'DELETE')
  }

  const left = unfilledPlaceholders(current.title, current.body)
  const canSave = loaded && available && current.body.trim().length > 0

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => open('list')}>
          <BookOpenText className="mr-1.5 h-4 w-4" aria-hidden />
          Use a template
        </Button>
        {canSave && (
          <Button type="button" variant="ghost" size="sm" onClick={() => open('save')}>
            <Bookmark className="mr-1.5 h-4 w-4" aria-hidden />
            Save as template
          </Button>
        )}
      </div>
      {/* Only shown for custom templates that contain unfilled curly-bracket placeholders */}
      {left.length > 0 && (
        <p className="text-xs text-amber-700">
          Fill in the parts in double curly brackets before sending: {left.map((p) => `{{${p}}}`).join(', ')}
        </p>
      )}

      <Dialog open={mode !== 'closed'} onOpenChange={(o) => !o && setMode('closed')}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {mode === 'save' ? 'Save as template' : mode === 'edit' ? 'Edit template' : 'Use a template'}
            </DialogTitle>
          </DialogHeader>

          {mode === 'list' && (
            <div className="space-y-5">
              <p className="text-sm text-[var(--slate)]">
                Pick one to fill in your {isAnnouncement ? 'announcement' : 'message'}. You can change anything before you send it.
              </p>
              <section>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--slate)]">Starter templates</h3>
                <ul className="space-y-2">
                  {startersFor(kind).map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 rounded-[11px] border border-[var(--line)] p-3">
                      <span className="text-sm font-semibold text-[var(--navy)]">{t.name}</span>
                      <Button type="button" size="sm" onClick={() => apply(t)}>Use</Button>
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--slate)]">Your templates</h3>
                {!available ? (
                  <p className="text-sm text-[var(--slate)]">Saving your own templates is not available yet. The starters above still work.</p>
                ) : saved.length === 0 ? (
                  <p className="text-sm text-[var(--slate)]">
                    Nothing saved yet. Write a {isAnnouncement ? 'announcement' : 'message'} and choose Save as template to reuse it.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {saved.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-2 rounded-[11px] border border-[var(--line)] p-3">
                        <span className="min-w-0 truncate text-sm font-semibold text-[var(--navy)]">{t.name}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          <Button type="button" size="sm" onClick={() => apply(t)}>Use</Button>
                          <Button type="button" size="sm" variant="ghost" aria-label={`Edit ${t.name}`} onClick={() => { setEditing(t); open('edit') }}>
                            <Pencil className="h-4 w-4" aria-hidden />
                          </Button>
                          <Button type="button" size="sm" variant="ghost" aria-label={`Delete ${t.name}`} disabled={busy} onClick={() => remove(t)}>
                            <Trash2 className="h-4 w-4" aria-hidden />
                          </Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {note && <p className="text-sm text-emerald-700">{note}</p>}
            </div>
          )}

          {mode === 'save' && (
            <form onSubmit={saveCurrent} className="space-y-4">
              <div>
                <label htmlFor="template-name" className={field}>Template name</label>
                <Input
                  id="template-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={TEMPLATE_NAME_MAX}
                  placeholder="e.g. Welcome message for new families"
                  required
                  autoFocus
                />
              </div>
              <p className="text-sm text-[var(--slate)]">
                Saves the current {isAnnouncement ? 'title and message' : 'message'} so you can reuse and edit it later. Leave a
                {' {{name}}'} in the text wherever the details change.
              </p>
              <div className="flex gap-3">
                <Button type="button" variant="outline" className="flex-1" onClick={() => open('list')}>Back</Button>
                <Button type="submit" className="flex-1" disabled={busy || !name.trim()}>{busy ? 'Saving...' : 'Save template'}</Button>
              </div>
            </form>
          )}

          {mode === 'edit' && editing && (
            <form onSubmit={saveEdit} className="space-y-4">
              <div>
                <label htmlFor="edit-template-name" className={field}>Template name</label>
                <Input id="edit-template-name" value={editing.name} maxLength={TEMPLATE_NAME_MAX} required
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </div>
              {isAnnouncement && (
                <div>
                  <label htmlFor="edit-template-title" className={field}>Title</label>
                  <Input id="edit-template-title" value={editing.title ?? ''} maxLength={TEMPLATE_TITLE_MAX}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
                </div>
              )}
              <div>
                <label htmlFor="edit-template-body" className={field}>Message</label>
                <Textarea id="edit-template-body" value={editing.body} className="h-40" maxLength={bodyMaxFor(kind)} required
                  onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
              </div>
              <div className="flex gap-3">
                <Button type="button" variant="outline" className="flex-1" onClick={() => { setEditing(null); open('list') }}>Cancel</Button>
                <Button type="submit" className="flex-1" disabled={busy || !editing.name.trim() || !editing.body.trim()}>
                  {busy ? 'Saving...' : 'Save changes'}
                </Button>
              </div>
            </form>
          )}

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </DialogContent>
      </Dialog>
    </>
  )
}
