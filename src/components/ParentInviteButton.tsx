'use client'
import { useState } from 'react'
import { Check, Link as LinkIcon } from 'lucide-react'

/**
 * Copies a fresh invitation link for the family's parent. Making a new link cancels the previous
 * one, so a lost or forwarded link can always be replaced.
 */
export default function ParentInviteButton({
  familyId,
  label = 'Copy invite link',
}: {
  familyId: string
  label?: string
}) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const copy = async () => {
    setError('')
    try {
      const res = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'parent', familyId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.path) throw new Error(data.error || 'Could not create the link.')
      await navigator.clipboard.writeText(`${window.location.origin}${data.path}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the link.')
    }
  }

  return (
    <span className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={copy}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg)]"
      >
        {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <LinkIcon className="h-3.5 w-3.5" aria-hidden />}
        {copied ? 'Link copied' : label}
      </button>
      {error && (
        <span role="alert" className="text-xs text-red-700">
          {error}
        </span>
      )}
    </span>
  )
}
