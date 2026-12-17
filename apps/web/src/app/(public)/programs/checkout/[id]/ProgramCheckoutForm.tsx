'use client'

import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'

interface Props {
  programId: string
  programName: string
  description: string
  meetingLocation: string
  schoolName: string
  schoolId: string
}

export default function ProgramCheckoutForm({
  programId,
  programName,
  description,
  meetingLocation,
  schoolName,
  schoolId,
}: Props) {
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [attendeeName, setAttendeeName] = useState('')
  const [attendeeEmail, setAttendeeEmail] = useState('')
  const [ticketCount, setTicketCount] = useState(1)
  const [eventDate, setEventDate] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')

    try {
      const res = await fetch('/api/programs/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          program_id: programId,
          school_id: schoolId,
          attendee_name: attendeeName.trim(),
          attendee_email: attendeeEmail.trim(),
          ticket_count: ticketCount,
          event_date: eventDate || null,
        }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || 'Something went wrong. Please try again.')
      }

      setSubmitted(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-white p-10 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
          <CheckCircle2 className="h-6 w-6 text-emerald-600" />
        </div>
        <h2 className="text-xl font-bold text-[var(--navy)]">You're Registered</h2>
        <p className="mt-2 text-sm text-[var(--slate)] max-w-sm mx-auto">
          {ticketCount > 1
            ? `Your ${ticketCount} spots for ${programName} are confirmed.`
            : `Your spot for ${programName} is confirmed.`}
          {' '}A confirmation will be sent to {attendeeEmail}.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--navy)]">
          {programName}
        </h1>
        {description && (
          <p className="text-sm text-[var(--slate)]">{description}</p>
        )}
        {meetingLocation && (
          <p className="text-xs text-slate-500">{meetingLocation}</p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-[var(--line)] bg-white p-6 shadow-sm">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="attendee-name" className="block text-sm font-medium text-[var(--navy)]">
            Attendee Name
          </label>
          <input
            id="attendee-name"
            type="text"
            required
            value={attendeeName}
            onChange={(e) => setAttendeeName(e.target.value)}
            className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-[var(--navy)] shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            placeholder="Your full name"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="attendee-email" className="block text-sm font-medium text-[var(--navy)]">
            Email
          </label>
          <input
            id="attendee-email"
            type="email"
            required
            value={attendeeEmail}
            onChange={(e) => setAttendeeEmail(e.target.value)}
            className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-[var(--navy)] shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            placeholder="email@example.com"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="ticket-count" className="block text-sm font-medium text-[var(--navy)]">
              Tickets
            </label>
            <select
              id="ticket-count"
              value={ticketCount}
              onChange={(e) => setTicketCount(Number(e.target.value))}
              className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-[var(--navy)] shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'ticket' : 'tickets'}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="event-date" className="block text-sm font-medium text-[var(--navy)]">
              Preferred Date <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="event-date"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-[var(--navy)] shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-[7px] bg-[var(--navy)] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--navy)]/90 disabled:opacity-50"
        >
          {submitting ? 'Registering...' : 'Complete Registration'}
        </button>
      </form>
    </div>
  )
}
