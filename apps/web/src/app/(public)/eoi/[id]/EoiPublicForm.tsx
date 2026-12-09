'use client'

import { useState, type FormEvent } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getStructuredFormFields, type SchoolForm } from '@/lib/forms'

const labelClass = 'block text-sm font-semibold text-[var(--navy)]'

type Props = {
  formId: string
  form: SchoolForm
  schoolName: string
}

export function EoiPublicForm({ formId, form, schoolName }: Props) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('') // Honeypot
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const fields = getStructuredFormFields(form)

  const updateAnswer = (fieldLabel: string, value: string) => {
    setAnswers((current) => ({ ...current, [fieldLabel]: value }))
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')

    if (!name.trim()) return setError('Please enter your name.')
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError('Please enter a valid email address.')
    }

    const missingRequired = fields.find(
      (field) => field.required && !answers[field.label]?.trim(),
    )
    if (missingRequired) {
      return setError(`Please complete "${missingRequired.label}" before submitting.`)
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/forms/public/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formId, name, email, answers, website }),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(result.error || 'Could not submit the form. Please try again.')
        setSubmitting(false)
        return
      }
      setDone(true)
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <div className="mt-8 rounded-[13px] border border-[#E2E8F0] bg-white p-6 text-center sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--emerald-tint)]">
          <CheckCircle2 className="h-6 w-6 text-[var(--emerald-dark)]" />
        </div>
        <h2 className="text-xl font-bold">Thanks for getting in touch</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[var(--slate)]">
          Your response has been submitted to {schoolName || 'the school'}. They will be in
          touch with you shortly.
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-[#B45309]">
          Inquiry form
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{form.title}</h1>
        {form.description && (
          <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{form.description}</p>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {/* Honeypot — hidden from real users */}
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
        <div className="space-y-5">
          {/* Always-present contact fields */}
          <div>
            <label htmlFor="eoi_name" className={labelClass}>
              Your name <span className="text-red-500">*</span>
            </label>
            <Input
              id="eoi_name"
              required
              maxLength={120}
              autoComplete="name"
              className="mt-1"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="eoi_email" className={labelClass}>
              Email address <span className="text-red-500">*</span>
            </label>
            <Input
              id="eoi_email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              className="mt-1"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {/* Custom form fields */}
          {fields.map((field) => (
            <div key={field.id}>
              <label className={labelClass}>
                {field.label}{' '}
                {field.required && <span className="text-red-500">*</span>}
              </label>

              {field.type === 'textarea' ? (
                <Textarea
                  className="mt-1"
                  value={answers[field.label] || ''}
                  onChange={(e) => updateAnswer(field.label, e.target.value)}
                  placeholder="Type your answer..."
                  rows={3}
                />
              ) : field.type === 'date' ? (
                <Input
                  type="date"
                  className="mt-1"
                  value={answers[field.label] || ''}
                  onChange={(e) => updateAnswer(field.label, e.target.value)}
                />
              ) : field.type === 'file' ? (
                <div className="mt-1 space-y-1">
                  <Input
                    type="file"
                    onChange={(e) => {
                      const uploaded = e.target.files?.[0]
                      updateAnswer(
                        field.label,
                        uploaded ? `Attached: ${uploaded.name}` : '',
                      )
                    }}
                    className="cursor-pointer file:mr-4 file:rounded-md file:border-0 file:py-1 file:px-3 file:text-xs file:font-semibold file:bg-[var(--emerald-tint)] file:text-[var(--emerald-dark)]"
                  />
                  {answers[field.label] && (
                    <p className="text-xs font-medium text-[var(--emerald-dark)]">
                      ✓ {answers[field.label]}
                    </p>
                  )}
                </div>
              ) : field.type === 'select' && field.options && field.options.length > 0 ? (
                <Select
                  value={answers[field.label] || ''}
                  onValueChange={(val) => updateAnswer(field.label, val)}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Choose an option..." />
                  </SelectTrigger>
                  <SelectContent>
                    {field.options.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : field.type === 'checkbox' ? (
                <label className="mt-2 flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={answers[field.label] === 'Yes'}
                    onChange={(e) => updateAnswer(field.label, e.target.checked ? 'Yes' : 'No')}
                    className="h-4 w-4 rounded border-[var(--line)] text-[var(--emerald)] focus:ring-[var(--emerald)]"
                  />
                  <span className="text-sm text-[var(--navy)]">
                    I confirm and acknowledge this requirement
                  </span>
                </label>
              ) : field.type === 'signature' ? (
                <div className="mt-1 space-y-1">
                  <Input
                    value={answers[field.label] || ''}
                    onChange={(e) => updateAnswer(field.label, e.target.value)}
                    placeholder="Type your full legal name as digital signature"
                    className="font-serif italic"
                  />
                  <p className="text-[11px] text-[var(--slate)]">
                    Typing your full legal name acts as a verified digital signature.
                  </p>
                </div>
              ) : (
                <Input
                  className="mt-1"
                  value={answers[field.label] || ''}
                  onChange={(e) => updateAnswer(field.label, e.target.value)}
                  placeholder="Type your answer..."
                />
              )}
            </div>
          ))}
        </div>
      </div>

      <Button type="submit" disabled={submitting} className="w-full" size="lg">
        {submitting ? 'Submitting…' : 'Submit'}
      </Button>
    </form>
  )
}
