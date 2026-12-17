'use client'

import { useState, type FormEvent } from 'react'
import { CheckCircle2, Mail } from 'lucide-react'
import type { ExternalAudienceTag } from '@/lib/external-audience'

const INTEREST_OPTIONS: ReadonlyArray<{ value: ExternalAudienceTag; label: string; hint: string }> = [
  { value: 'prospective', label: 'Prospective Parent / Waitlist', hint: 'Admissions updates, open houses & camp launches' },
  { value: 'community', label: 'Community Supporter', hint: 'School stories, showcases & community events' },
  { value: 'grant_donor', label: 'Grant Donor / Sponsor', hint: 'Quarterly impact reports & philanthropy updates' },
  { value: 'volunteer', label: 'Volunteer', hint: 'Campus volunteer opportunities & events' },
  { value: 'alumni', label: 'Alumni Family', hint: 'Reunions & school milestones' },
]

export default function SubscribeForm({
  schoolId,
  schoolName,
}: {
  schoolId: string | null
  schoolName: string
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [tag, setTag] = useState<ExternalAudienceTag>('prospective')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [subscribed, setSubscribed] = useState(false)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const res = await fetch('/api/newsletters/subscribers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          tag,
          ...(schoolId ? { schoolId } : {}),
        }),
      })
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
      if (!res.ok) {
        setError(data?.error || 'Could not complete your subscription. Please try again.')
        return
      }
      setSubscribed(true)
    } catch {
      setError('You appear to be offline. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  if (subscribed) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" aria-hidden="true" />
        <h2 className="mt-3 text-lg font-bold text-slate-900">You are subscribed</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
          Thank you for joining the {schoolName} newsletter. Updates will be sent to{' '}
          <span className="font-medium text-slate-900">{email.trim().toLowerCase()}</span>.
        </p>
        <button
          type="button"
          onClick={() => {
            setName('')
            setEmail('')
            setSubscribed(false)
          }}
          className="mt-5 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
        >
          Subscribe another email
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <div>
        <label htmlFor="sub-name" className="block text-sm font-semibold text-slate-900">
          Full name
        </label>
        <input
          id="sub-name"
          type="text"
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Alex Morgan"
          className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
        />
      </div>

      <div>
        <label htmlFor="sub-email" className="block text-sm font-semibold text-slate-900">
          Email address
        </label>
        <input
          id="sub-email"
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="alex@example.com"
          className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
        />
      </div>

      <fieldset>
        <legend className="block text-sm font-semibold text-slate-900">How are you connected to {schoolName}?</legend>
        <div className="mt-2 space-y-2">
          {INTEREST_OPTIONS.map((opt) => {
            const active = tag === opt.value
            return (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                  active
                    ? 'border-emerald-600 bg-emerald-50/50'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <input
                  type="radio"
                  name="tag"
                  value={opt.value}
                  checked={active}
                  onChange={() => setTag(opt.value)}
                  className="mt-0.5 h-4 w-4 accent-emerald-700"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{opt.label}</span>
                  <span className="block text-xs text-slate-500">{opt.hint}</span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <button
        type="submit"
        disabled={busy || !name.trim() || !email.trim()}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Mail className="h-4 w-4" aria-hidden="true" />
        {busy ? 'Subscribing...' : 'Subscribe to updates'}
      </button>
    </form>
  )
}
