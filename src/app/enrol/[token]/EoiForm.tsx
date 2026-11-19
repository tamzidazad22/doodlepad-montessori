'use client'

import { useState, type FormEvent } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

const labelClass = 'block text-sm font-semibold text-[var(--navy)]'
const hintClass = 'mt-1 text-xs text-[var(--slate)]'

/**
 * A compact, welcoming Expression of Interest form. A family can leave their details without an
 * account; the submission is saved as a lightweight inquiry the admissions team follows up on.
 */
export function EoiForm({ token, schoolName }: { token: string; schoolName: string }) {
  const [guardianName, setGuardianName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [childFirstName, setChildFirstName] = useState('')
  const [childLastName, setChildLastName] = useState('')
  const [childDateOfBirth, setChildDateOfBirth] = useState('')
  const [targetStartDate, setTargetStartDate] = useState('')
  const [notes, setNotes] = useState('')
  const [website, setWebsite] = useState('') // Honeypot: real people never fill this in.
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')

    if (!guardianName.trim()) return setError('Enter your full name so we know who to reach.')
    if (!email.trim()) return setError('Enter an email address we can reply to.')
    if (!childFirstName.trim() || !childLastName.trim())
      return setError('Enter your child’s first and last name.')
    if (!childDateOfBirth) return setError('Enter your child’s date of birth.')

    setSubmitting(true)
    try {
      const res = await fetch(`/api/enrol/${encodeURIComponent(token)}/eoi`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guardian_name: guardianName,
          email,
          phone,
          child_first_name: childFirstName,
          child_last_name: childLastName,
          child_date_of_birth: childDateOfBirth,
          target_start_date: targetStartDate,
          notes,
          website,
        }),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(result.error || 'Your inquiry could not be sent. Please try again.')
        setSubmitting(false)
        return
      }
      setDone(true)
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
      setSubmitting(false)
    }
  }

  if (done)
    return (
      <div className="mt-8 rounded-[13px] border border-[#E2E8F0] bg-white p-6 text-center sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--emerald-tint)]">
          <CheckCircle2 className="h-6 w-6 text-[var(--emerald-dark)]" />
        </div>
        <h2 className="text-xl font-bold">Thanks for getting in touch</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[var(--slate)]">
          Thank you for expressing interest in {schoolName || 'our school'}! Our admissions team
          will review your information and reach out shortly.
        </p>
      </div>
    )

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-6">
      <p className="text-sm text-[var(--slate)]">
        Tell us a little about you and your child and the admissions team will be in touch. It only
        takes a minute.
      </p>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {/* Bots fill this in; people never see it. */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </label>
      </div>

      <div className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="guardian_name" className={labelClass}>
              Parent/guardian full name
            </label>
            <Input
              id="guardian_name"
              required
              maxLength={120}
              autoComplete="name"
              className="mt-1"
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="email" className={labelClass}>
              Email
            </label>
            <Input
              id="email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              className="mt-1"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="phone" className={labelClass}>
              Phone (optional)
            </label>
            <Input
              id="phone"
              type="tel"
              maxLength={40}
              autoComplete="tel"
              className="mt-1"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="child_first_name" className={labelClass}>
              Child first name
            </label>
            <Input
              id="child_first_name"
              required
              maxLength={60}
              className="mt-1"
              value={childFirstName}
              onChange={(e) => setChildFirstName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="child_last_name" className={labelClass}>
              Child last name
            </label>
            <Input
              id="child_last_name"
              required
              maxLength={60}
              className="mt-1"
              value={childLastName}
              onChange={(e) => setChildLastName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="child_date_of_birth" className={labelClass}>
              Child date of birth
            </label>
            <Input
              id="child_date_of_birth"
              type="date"
              required
              max={new Date().toISOString().slice(0, 10)}
              className="mt-1"
              value={childDateOfBirth}
              onChange={(e) => setChildDateOfBirth(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="target_start_date" className={labelClass}>
              Anticipated start term / date (optional)
            </label>
            <Input
              id="target_start_date"
              type="date"
              className="mt-1"
              value={targetStartDate}
              onChange={(e) => setTargetStartDate(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="notes" className={labelClass}>
              Notes or questions for the school (optional)
            </label>
            <Textarea
              id="notes"
              rows={4}
              maxLength={1000}
              className="mt-1"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <p className={hintClass}>Anything you’d like the admissions team to know.</p>
          </div>
        </div>
      </div>

      <Button type="submit" disabled={submitting} className="w-full" size="lg">
        {submitting ? 'Sending…' : 'Send inquiry'}
      </Button>
    </form>
  )
}
