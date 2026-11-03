'use client'
import { useState } from 'react'
import { Check, Link as LinkIcon, Mail } from 'lucide-react'

type Target = { kind: 'guide'; staffId: string } | { kind: 'parent'; familyId: string }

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
  email,
  invited = false,
}: {
  target: Target
  email: string
  /** An unexpired invitation already exists, so the main action reads "Resend". */
  invited?: boolean
}) {
  const [busy, setBusy] = useState<'email' | 'link' | null>(null)
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null)

  const run = async (send: boolean) => {
    setBusy(send ? 'email' : 'link')
    setMessage(null)
    try {
      const res = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...target, send }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.path) {
        setMessage({ text: data.error || 'The invitation could not be created.', tone: 'warn' })
        return
      }
      const url = `${window.location.origin}${data.path}`
      if (send && data.emailed) {
        setMessage({ text: `Invitation emailed to ${data.to}.`, tone: 'ok' })
      } else if (send) {
        const copied = await copy(url)
        setMessage({
          text: `${data.emailError || 'The email could not be sent.'} ${copied ? 'The link was copied instead.' : 'Use "Copy link" to get it.'}`,
          tone: 'warn',
        })
      } else {
        setMessage({
          text: (await copy(url)) ? 'Link copied.' : 'Could not copy. Try again.',
          tone: 'ok',
        })
      }
    } catch {
      setMessage({ text: 'The invitation could not be created. Check your connection.', tone: 'warn' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={small} disabled={busy !== null} onClick={() => run(true)}>
          <Mail className="h-3.5 w-3.5" aria-hidden />
          {busy === 'email' ? 'Sending…' : invited ? 'Resend invite' : 'Email invite'}
        </button>
        <button type="button" className={small} disabled={busy !== null} onClick={() => run(false)}>
          {message?.text === 'Link copied.' ? (
            <Check className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <LinkIcon className="h-3.5 w-3.5" aria-hidden />
          )}
          {busy === 'link' ? 'Copying…' : 'Copy link'}
        </button>
      </div>
      <p className="sr-only">Invitation for {email}</p>
      {message && (
        <p
          role={message.tone === 'warn' ? 'alert' : 'status'}
          className={`max-w-xs text-xs ${message.tone === 'warn' ? 'text-red-700' : 'text-[var(--emerald-dark)]'}`}
        >
          {message.text}
        </p>
      )}
    </div>
  )
}
