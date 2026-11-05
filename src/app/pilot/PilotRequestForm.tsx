'use client'

import { useState, type FormEvent } from 'react'
import { CheckCircle2 } from 'lucide-react'

const MODULES = [
  { value: 'billing', label: 'Billing' },
  { value: 'communication', label: 'Communication' },
  { value: 'progress', label: 'Progress & gradebook' },
  { value: 'scheduling', label: 'Scheduling' },
  { value: 'planning', label: 'Lesson planning' },
  { value: 'student_portal', label: 'Student portal' },
]

const TIMELINES = [
  { value: 'asap', label: 'As soon as possible' },
  { value: '1month', label: 'Within a month' },
  { value: '1to3', label: 'In 1–3 months' },
  { value: 'exploring', label: 'Just exploring' },
]

const inputClass =
  'mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#10B981]'
const labelClass = 'block text-sm font-semibold text-[#0F172A]'

export function PilotRequestForm() {
  const [modules, setModules] = useState<string[]>(MODULES.map((m) => m.value))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const toggleModule = (value: string) =>
    setModules((prev) =>
      prev.includes(value) ? prev.filter((m) => m !== value) : [...prev, value],
    )

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    const form = new FormData(e.currentTarget)
    const payload = {
      contactName: form.get('contactName'),
      email: form.get('email'),
      phone: form.get('phone'),
      schoolName: form.get('schoolName'),
      studentCount: form.get('studentCount'),
      teacherCount: form.get('teacherCount'),
      timeline: form.get('timeline'),
      notes: form.get('notes'),
      modules,
    }
    try {
      const res = await fetch('/api/pilot-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Could not submit your request. Please try again.')
        setSubmitting(false)
        return
      }
      setDone(true)
    } catch {
      setError('Could not reach the server. Please try again.')
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <div className="rounded-[13px] border border-[#E2E8F0] bg-white p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[rgba(16,185,129,0.13)]">
          <CheckCircle2 className="h-6 w-6 text-[#0E9E72]" />
        </div>
        <h2 className="text-xl font-bold text-[#0F172A]">Request received</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#64748B]">
          Thanks — we have your details and will reach out to schedule a call and plan your
          setup. Keep an eye on your inbox.
        </p>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8"
    >
      <h2 className="text-xl font-bold text-[#0F172A]">Request your pilot</h2>
      <p className="mt-1 text-sm text-[#64748B]">
        Tell us about your school and we&rsquo;ll follow up to set up a call.
      </p>

      <div className="mt-6 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="contactName" className={labelClass}>Your name</label>
            <input id="contactName" name="contactName" required className={inputClass} />
          </div>
          <div>
            <label htmlFor="email" className={labelClass}>Email</label>
            <input id="email" name="email" type="email" required className={inputClass} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="phone" className={labelClass}>
              Phone <span className="font-normal text-[#94A3B8]">(optional)</span>
            </label>
            <input id="phone" name="phone" type="tel" className={inputClass} />
          </div>
          <div>
            <label htmlFor="schoolName" className={labelClass}>School / microschool</label>
            <input id="schoolName" name="schoolName" required className={inputClass} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="studentCount" className={labelClass}>Students</label>
            <input id="studentCount" name="studentCount" type="number" min="0" className={inputClass} />
          </div>
          <div>
            <label htmlFor="teacherCount" className={labelClass}>Teachers</label>
            <input id="teacherCount" name="teacherCount" type="number" min="0" className={inputClass} />
          </div>
        </div>

        <fieldset>
          <legend className={labelClass}>Modules you&rsquo;re interested in</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {MODULES.map((m) => {
              const checked = modules.includes(m.value)
              return (
                <label
                  key={m.value}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                    checked
                      ? 'border-[#10B981] bg-[rgba(16,185,129,0.08)] text-[#0F172A]'
                      : 'border-[#E2E8F0] text-[#64748B] hover:border-[#CBD5E1]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleModule(m.value)}
                    className="h-4 w-4 accent-[#10B981]"
                  />
                  {m.label}
                </label>
              )
            })}
          </div>
        </fieldset>

        <div>
          <label htmlFor="timeline" className={labelClass}>When would you like to start?</label>
          <select id="timeline" name="timeline" defaultValue="asap" className={inputClass}>
            {TIMELINES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="notes" className={labelClass}>
            Anything else? <span className="font-normal text-[#94A3B8]">(optional)</span>
          </label>
          <textarea id="notes" name="notes" rows={3} className={inputClass} />
        </div>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-full bg-[#0F172A] py-3 text-sm font-bold text-white transition hover:bg-[#1B2A4A] disabled:opacity-60"
        >
          {submitting ? 'Sending…' : 'Request your pilot'}
        </button>
        <p className="text-center text-xs text-[#94A3B8]">
          No account is created. We review every request and follow up personally.
        </p>
      </div>
    </form>
  )
}
