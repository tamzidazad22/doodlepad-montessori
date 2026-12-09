'use client'
import { useEffect, useRef, useState } from 'react'
import { Check, Link as LinkIcon, Mail } from 'lucide-react'

type Target = { kind: 'teacher'; staffId: string } | { kind: 'parent'; familyId: string }

const small =
  'inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg)] disabled:opacity-50'

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * Email the invitation, or copy its link. Each click makes a fresh link and cancels the previous
 * one. If the email cannot be sent the link is copied instead, so the operator is never stuck.
 */
export default function InviteActions({
  target,
  invited = false,
  onInvited,
}: {
  target: Target
  /** An unexpired invitation already exists, so the main action reads "Resend". */
  invited?: boolean
  onInvited?: () => void
}) {
  const [busy, setBusy] = useState<'email' | 'link' | null>(null)
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null)
  // Success is shown on the button itself for a moment so the row layout does not jump.
  const [done, setDone] = useState<'email' | 'link' | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])
  const confirm = (which: 'email' | 'link') => {
    setDone(which)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setDone(null), 3000)
  }

  const run = async (send: boolean) => {
    setBusy(send ? 'email' : 'link')
    setMessage(null)
    setDone(null)
    try {
      const res = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...target, send }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.path) {
        if (
          res.status === 429 ||
          (typeof data.error === 'string' && data.error.toLowerCase().includes('just emailed'))
        ) {
          onInvited?.()
        }
        setMessage({ text: data.error || 'The invitation could not be created.', tone: 'warn' })
        return
      }
      onInvited?.()
      const url = `${window.location.origin}${data.path}`
      if (send && data.emailed) {
        setMessage({ text: `Invitation emailed to ${data.to}.`, tone: 'ok' })
        confirm('email')
      } else if (send) {
        const copied = await copy(url)
        setMessage({
          text: `${data.emailError || 'The email could not be sent.'} ${copied ? 'The link was copied instead.' : 'Use "Copy link" to get it.'}`,
          tone: 'warn',
        })
      } else {
        if (await copy(url)) {
          setMessage({ text: 'Link copied.', tone: 'ok' })
          confirm('link')
        } else setMessage({ text: 'Could not copy. Try again.', tone: 'warn' })
      }
    } catch {
      setMessage({ text: 'The invitation could not be created. Check your connection.', tone: 'warn' })
    } finally {
      setBusy(null)
    }
  }

  const isInvited = invited || done === 'email' || done === 'link'

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={small} disabled={busy !== null} onClick={() => run(true)}>
          {done === 'email' ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Mail className="h-3.5 w-3.5" aria-hidden />}
          {busy === 'email' ? 'Sending…' : done === 'email' ? 'Sent' : isInvited ? 'Resend invite' : 'Email invite'}
        </button>
        <button type="button" className={small} disabled={busy !== null} onClick={() => run(false)}>
          {done === 'link' ? <Check className="h-3.5 w-3.5" aria-hidden /> : <LinkIcon className="h-3.5 w-3.5" aria-hidden />}
          {busy === 'link' ? 'Copying…' : done === 'link' ? 'Copied' : 'Copy link'}
        </button>
      </div>
      <p role="status" className="sr-only">
        {message?.tone === 'ok' ? message.text : ''}
      </p>
      {message?.tone === 'warn' && (
        <p role="alert" className="max-w-xs text-xs text-red-700">
          {message.text}
        </p>
      )}
    </div>
  )
}
