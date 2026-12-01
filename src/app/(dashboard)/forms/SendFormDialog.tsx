'use client'

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type PickerFamily = { id: string; name: string | null; hasEmail: boolean; lastSentAt: string | null }
type SendFailure = { familyId: string; name: string; reason: string }
type Summary = {
  emailed: number
  portalOnly: number
  skipped: number
  failures: SendFailure[]
  note?: string
}

const BATCH = 25

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** Lets staff send a published form to all families or a chosen few, and shows who it reached. */
export function SendFormDialog({
  form,
  onClose,
}: {
  form: { id: string; title: string } | null
  onClose: () => void
}) {
  const [families, setFamilies] = useState<PickerFamily[]>([])
  const [tracking, setTracking] = useState(true)
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [resend, setResend] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState<Summary | null>(null)

  const formId = form?.id
  useEffect(() => {
    if (!formId) return
    let cancelled = false
    setLoading(true)
    setError('')
    setSummary(null)
    setResend(false)
    fetch(`/api/forms/send?formId=${encodeURIComponent(formId)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Families could not be loaded.')
        if (cancelled) return
        const list = (data.families || []) as PickerFamily[]
        setFamilies(list)
        setTracking(data.trackingAvailable !== false)
        setSelected(new Set(list.filter((f) => !f.lastSentAt).map((f) => f.id)))
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Families could not be loaded.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [formId])

  const alreadySent = useMemo(() => families.filter((f) => f.lastSentAt).length, [families])
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const chosenCount = families.filter((f) => selected.has(f.id) && (resend || !f.lastSentAt)).length

  const send = async () => {
    if (!form) return
    const ids = families.filter((f) => selected.has(f.id) && (resend || !f.lastSentAt)).map((f) => f.id)
    if (ids.length === 0) return
    setSending(true)
    setError('')
    setSummary(null)
    const total: Summary = { emailed: 0, portalOnly: 0, skipped: 0, failures: [] }
    try {
      for (let i = 0; i < ids.length; i += BATCH) {
        const res = await fetch('/api/forms/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            formId: form.id,
            familyIds: ids.slice(i, i + BATCH),
            force: resend,
            notifyPortal: i === 0,
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Could not send the form.')
        total.emailed += data.emailed ?? 0
        total.portalOnly += data.portalOnly ?? 0
        total.skipped += data.skippedCount ?? 0
        total.failures.push(...(data.failures || []))
        if (data.emailNote) total.note = data.emailNote
        setSummary({ ...total })
      }
      const now = new Date().toISOString()
      const failed = new Set(total.failures.map((f) => f.familyId))
      setFamilies((current) =>
        current.map((f) => (ids.includes(f.id) && !failed.has(f.id) ? { ...f, lastSentAt: now } : f)),
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message}${total.emailed ? ` ${total.emailed} sent before this stopped.` : ''}`
          : 'Could not send the form.',
      )
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={Boolean(form)} onOpenChange={(open) => !open && !sending && onClose()}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Send to families</DialogTitle>
          <DialogDescription>
            Email families a link to {form ? `“${form.title}”` : 'this form'}. Families without an email are
            notified in their portal.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="text-sm text-[var(--slate)]">Loading families…</p>
        ) : families.length === 0 && !error ? (
          <p className="text-sm text-[var(--slate)]">There are no active families to send this form to yet.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--slate)]">
              <span>
                {chosenCount} of {families.length} selected
                {tracking && alreadySent > 0 ? ` · ${alreadySent} already sent` : ''}
              </span>
              <span className="flex gap-3">
                <button
                  type="button"
                  className="font-medium text-[var(--navy)] underline"
                  onClick={() => setSelected(new Set(families.map((f) => f.id)))}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="font-medium text-[var(--navy)] underline"
                  onClick={() => setSelected(new Set())}
                >
                  Clear
                </button>
              </span>
            </div>
            {!tracking && (
              <p className="text-xs text-[var(--slate)]">
                Send history is not available yet, so families may receive the form more than once.
              </p>
            )}
            <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200">
              {families.map((f) => {
                const blocked = Boolean(f.lastSentAt) && !resend
                return (
                  <li key={f.id}>
                    <label
                      className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-sm ${blocked ? 'opacity-60' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={selected.has(f.id) && !blocked}
                        disabled={blocked || sending}
                        onChange={() => toggle(f.id)}
                        className="h-4 w-4 accent-[var(--emerald)]"
                      />
                      <span className="flex-1 truncate text-[var(--navy)]">{f.name || 'Family'}</span>
                      <span className="text-xs text-[var(--slate)]">
                        {f.lastSentAt ? `Sent ${formatDate(f.lastSentAt)}` : f.hasEmail ? '' : 'Portal only'}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
            {alreadySent > 0 && (
              <label className="flex items-center gap-2 text-xs text-[var(--slate)]">
                <input
                  type="checkbox"
                  checked={resend}
                  onChange={(e) => setResend(e.target.checked)}
                  disabled={sending}
                  className="h-4 w-4 accent-[var(--emerald)]"
                />
                Send again to families who already received it
              </label>
            )}
          </div>
        )}

        {summary && (
          <div role="status" className="space-y-1 text-sm">
            <p className="font-medium text-[var(--emerald-dark)]">
              Emailed {summary.emailed} {summary.emailed === 1 ? 'family' : 'families'}
              {summary.portalOnly ? `, notified ${summary.portalOnly} in the portal` : ''}
              {summary.skipped ? `, skipped ${summary.skipped} already sent` : ''}.
            </p>
            {summary.note && <p className="text-xs text-[var(--slate)]">{summary.note}</p>}
            {summary.failures.length > 0 && (
              <div className="text-red-600">
                <p className="font-medium">
                  {summary.failures.length} {summary.failures.length === 1 ? 'email' : 'emails'} could not be sent:
                </p>
                <ul className="list-disc pl-5 text-xs">
                  {summary.failures.map((f) => (
                    <li key={f.familyId}>
                      {f.name}: {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-red-600">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={sending}>
            Close
          </Button>
          <Button type="button" onClick={send} disabled={sending || loading || chosenCount === 0}>
            {sending ? 'Sending…' : `Send to ${chosenCount} ${chosenCount === 1 ? 'family' : 'families'}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
