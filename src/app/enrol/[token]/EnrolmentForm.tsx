'use client'

import { useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, Plus, Trash2 } from 'lucide-react'
import {
  ageFromBirthday,
  MAX_CHILDREN_PER_APPLICATION,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
} from '@/lib/enrolment'

type Content = {
  intro: string
  programDetails: string
  activities: string[]
  waiver: string
  terms: string
  siblingNote: string
}

type ChildDraft = {
  key: number
  first_name: string
  last_name: string
  preferred_name: string
  date_of_birth: string
  allergies: string
  cultural_notes: string
  consented_activities: string[]
  photo: Blob | null
  photoPreview: string | null
}

const inputClass =
  'mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#10B981]'
const labelClass = 'block text-sm font-semibold text-[#0F172A]'
const cardClass = 'rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8'
const hintClass = 'mt-1 text-xs text-[#64748B]'

let nextKey = 1
const blankChild = (): ChildDraft => ({
  key: nextKey++,
  first_name: '',
  last_name: '',
  preferred_name: '',
  date_of_birth: '',
  allergies: '',
  cultural_notes: '',
  consented_activities: [],
  photo: null,
  photoPreview: null,
})

/** Shrinks a chosen photo to a small JPEG so the form uploads quickly and stays under the limit. */
async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('no canvas')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    )
    if (blob && blob.size <= 480 * 1024) return blob
  }
  throw new Error('too large')
}

export function EnrolmentForm({
  token,
  schoolName,
  content,
}: {
  token: string
  schoolName: string
  content: Content
}) {
  const [children, setChildren] = useState<ChildDraft[]>([blankChild()])
  const [secondParent, setSecondParent] = useState(false)
  const [paymentSplit, setPaymentSplit] = useState(false)
  const [payment, setPayment] = useState<PaymentMethod | ''>('')
  const [ack, setAck] = useState({ program: false, waiver: false, terms: false })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const topRef = useRef<HTMLFormElement>(null)

  const update = (key: number, patch: Partial<ChildDraft>) =>
    setChildren((prev) => prev.map((c) => (c.key === key ? { ...c, ...patch } : c)))

  const toggleConsent = (child: ChildDraft, activity: string) =>
    update(child.key, {
      consented_activities: child.consented_activities.includes(activity)
        ? child.consented_activities.filter((a) => a !== activity)
        : [...child.consented_activities, activity],
    })

  async function choosePhoto(child: ChildDraft, file: File | undefined) {
    if (!file) return update(child.key, { photo: null, photoPreview: null })
    try {
      const photo = await shrinkPhoto(file)
      update(child.key, { photo, photoPreview: URL.createObjectURL(photo) })
      setError('')
    } catch {
      setError('That photo could not be used. Choose a different PNG, JPEG or WebP image.')
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    const f = new FormData(e.currentTarget)
    const value = (name: string) => String(f.get(name) ?? '')
    const data = {
      parent_name: value('parent_name'),
      parent_email: value('parent_email'),
      parent_phone: value('parent_phone'),
      home_address: value('home_address'),
      work_address: value('work_address'),
      second_guardian: secondParent
        ? { name: value('g2_name'), email: value('g2_email'), phone: value('g2_phone') }
        : null,
      payment_method: payment,
      payment_split: secondParent && paymentSplit,
      payment_split_notes: value('payment_split_notes'),
      children: children.map((c) => ({
        first_name: c.first_name,
        last_name: c.last_name,
        preferred_name: c.preferred_name,
        date_of_birth: c.date_of_birth,
        allergies: c.allergies,
        cultural_notes: c.cultural_notes,
        consented_activities: c.consented_activities,
      })),
      ack_program_details: ack.program,
      ack_waiver: ack.waiver,
      ack_terms: ack.terms,
      signed_name: value('signed_name'),
    }
    const body = new FormData()
    body.set('data', JSON.stringify(data))
    body.set('website', value('website'))
    children.forEach((c, index) => {
      if (c.photo) body.set(`photo_${index}`, c.photo, 'photo.jpg')
    })
    try {
      const res = await fetch(`/api/enrol/${encodeURIComponent(token)}`, { method: 'POST', body })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(result.error || 'Your application could not be sent. Please try again.')
        setSubmitting(false)
        topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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
      <div className={`${cardClass} mt-8 text-center`}>
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[rgba(16,185,129,0.13)]">
          <CheckCircle2 className="h-6 w-6 text-[#0E9E72]" />
        </div>
        <h2 className="text-xl font-bold">Application received</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#64748B]">
          Thank you. {schoolName || 'The school'} will review your application. Once it is approved
          you will get an email with a link to join Doodlepad.
        </p>
      </div>
    )

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-6" ref={topRef}>
      {content.intro && <p className="text-base leading-7 text-[#475569]">{content.intro}</p>}
      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* Bots fill this in; people never see it. */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <section className={cardClass}>
        <h2 className="text-lg font-bold">Parent or guardian</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="parent_name" className={labelClass}>Full name</label>
            <input id="parent_name" name="parent_name" required maxLength={120} autoComplete="name" className={inputClass} />
          </div>
          <div>
            <label htmlFor="parent_email" className={labelClass}>Email</label>
            <input id="parent_email" name="parent_email" type="email" required maxLength={254} autoComplete="email" className={inputClass} />
            <p className={hintClass}>We will send your invitation to join here once you are approved.</p>
          </div>
          <div>
            <label htmlFor="parent_phone" className={labelClass}>Phone</label>
            <input id="parent_phone" name="parent_phone" type="tel" required maxLength={40} autoComplete="tel" className={inputClass} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="home_address" className={labelClass}>
              Home address <span className="font-normal text-[#94A3B8]">(optional)</span>
            </label>
            <input id="home_address" name="home_address" maxLength={300} autoComplete="street-address" className={inputClass} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="work_address" className={labelClass}>
              Work address <span className="font-normal text-[#94A3B8]">(optional)</span>
            </label>
            <input id="work_address" name="work_address" maxLength={300} className={inputClass} />
          </div>
        </div>

        <label className="mt-5 flex cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={secondParent} onChange={(e) => setSecondParent(e.target.checked)} />
          Add a second parent or guardian
        </label>
        {secondParent && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="g2_name" className={labelClass}>Full name</label>
              <input id="g2_name" name="g2_name" maxLength={120} className={inputClass} />
            </div>
            <div>
              <label htmlFor="g2_email" className={labelClass}>Email</label>
              <input id="g2_email" name="g2_email" type="email" maxLength={254} className={inputClass} />
            </div>
            <div>
              <label htmlFor="g2_phone" className={labelClass}>
                Phone <span className="font-normal text-[#94A3B8]">(optional)</span>
              </label>
              <input id="g2_phone" name="g2_phone" type="tel" maxLength={40} className={inputClass} />
            </div>
          </div>
        )}
      </section>

      {children.map((child, index) => {
        const age = child.date_of_birth ? ageFromBirthday(child.date_of_birth) : null
        return (
          <section key={child.key} className={cardClass}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">
                {children.length > 1 ? `Child ${index + 1}` : 'Your child'}
              </h2>
              {children.length > 1 && (
                <button
                  type="button"
                  onClick={() => setChildren((prev) => prev.filter((c) => c.key !== child.key))}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#64748B] hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
                </button>
              )}
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={`first-${child.key}`} className={labelClass}>First name</label>
                <input id={`first-${child.key}`} required maxLength={60} value={child.first_name}
                  onChange={(e) => update(child.key, { first_name: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label htmlFor={`last-${child.key}`} className={labelClass}>Last name</label>
                <input id={`last-${child.key}`} required maxLength={60} value={child.last_name}
                  onChange={(e) => update(child.key, { last_name: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label htmlFor={`pref-${child.key}`} className={labelClass}>
                  Preferred name <span className="font-normal text-[#94A3B8]">(optional)</span>
                </label>
                <input id={`pref-${child.key}`} maxLength={60} value={child.preferred_name}
                  onChange={(e) => update(child.key, { preferred_name: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label htmlFor={`dob-${child.key}`} className={labelClass}>Birthday</label>
                <input id={`dob-${child.key}`} type="date" required value={child.date_of_birth}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => update(child.key, { date_of_birth: e.target.value })} className={inputClass} />
                {age !== null && <p className={hintClass}>Age {age}</p>}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`photo-${child.key}`} className={labelClass}>
                  Picture <span className="font-normal text-[#94A3B8]">(optional)</span>
                </label>
                <div className="mt-1 flex items-center gap-3">
                  {child.photoPreview && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={child.photoPreview} alt="Chosen photo" className="h-14 w-14 rounded-full object-cover" />
                  )}
                  <input id={`photo-${child.key}`} type="file" accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => choosePhoto(child, e.target.files?.[0])}
                    className="text-sm text-[#64748B] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F1F5F9] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-[#0F172A]" />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`allergies-${child.key}`} className={labelClass}>
                  Allergies <span className="font-normal text-[#94A3B8]">(optional)</span>
                </label>
                <textarea id={`allergies-${child.key}`} rows={2} maxLength={500} value={child.allergies}
                  onChange={(e) => update(child.key, { allergies: e.target.value })} className={inputClass} />
                <p className={hintClass}>Food, medication or environmental allergies, and what to do.</p>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`culture-${child.key}`} className={labelClass}>
                  Religious or cultural needs <span className="font-normal text-[#94A3B8]">(optional)</span>
                </label>
                <textarea id={`culture-${child.key}`} rows={2} maxLength={500} value={child.cultural_notes}
                  onChange={(e) => update(child.key, { cultural_notes: e.target.value })} className={inputClass} />
                <p className={hintClass}>For example dietary rules, prayer times or holidays.</p>
              </div>
            </div>
            <fieldset className="mt-5">
              <legend className={labelClass}>I consent to my child taking part in</legend>
              <div className="mt-2 space-y-2">
                {content.activities.map((activity) => (
                  <label key={activity} className="flex cursor-pointer items-start gap-2 text-sm text-[#334155]">
                    <input type="checkbox" className="mt-0.5"
                      checked={child.consented_activities.includes(activity)}
                      onChange={() => toggleConsent(child, activity)} />
                    {activity}
                  </label>
                ))}
              </div>
            </fieldset>
          </section>
        )
      })}

      {children.length < MAX_CHILDREN_PER_APPLICATION && (
        <button
          type="button"
          onClick={() => setChildren((prev) => [...prev, blankChild()])}
          className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold hover:border-[#CBD5E1]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Add another child
        </button>
      )}
      {children.length > 1 && content.siblingNote && (
        <p className="rounded-lg bg-[rgba(16,185,129,0.08)] px-4 py-3 text-sm text-[#0E9E72]">{content.siblingNote}</p>
      )}

      <section className={cardClass}>
        <h2 className="text-lg font-bold">Payment</h2>
        <fieldset className="mt-4">
          <legend className={labelClass}>Preferred payment method</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {PAYMENT_METHODS.map((m) => (
              <label key={m}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                  payment === m ? 'border-[#10B981] bg-[rgba(16,185,129,0.08)]' : 'border-[#E2E8F0] text-[#64748B] hover:border-[#CBD5E1]'
                }`}>
                <input type="radio" name="payment_method" value={m} required checked={payment === m}
                  onChange={() => setPayment(m)} />
                {PAYMENT_METHOD_LABELS[m]}
              </label>
            ))}
          </div>
        </fieldset>
        {secondParent && (
          <div className="mt-5">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={paymentSplit} onChange={(e) => setPaymentSplit(e.target.checked)} />
              Split payments between both parents
            </label>
            {paymentSplit && (
              <div className="mt-3">
                <label htmlFor="payment_split_notes" className={labelClass}>
                  How should it be split? <span className="font-normal text-[#94A3B8]">(optional)</span>
                </label>
                <textarea id="payment_split_notes" name="payment_split_notes" rows={2} maxLength={500} className={inputClass} />
              </div>
            )}
          </div>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-bold">Program details, waiver and terms</h2>
        <div className="mt-4 space-y-5">
          {[
            { id: 'program', title: 'Program details', text: content.programDetails, label: 'I have read the program details.' },
            { id: 'waiver', title: 'Liability waiver', text: content.waiver, label: 'I accept the liability waiver.' },
            { id: 'terms', title: 'Terms', text: content.terms, label: 'I accept the terms.' },
          ].map((item) => (
            <div key={item.id}>
              <h3 className="text-sm font-semibold">{item.title}</h3>
              <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-line rounded-lg bg-[#F8FAFC] p-3 text-sm leading-6 text-[#475569]">
                {item.text}
              </p>
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" required checked={ack[item.id as keyof typeof ack]}
                  onChange={(e) => setAck((prev) => ({ ...prev, [item.id]: e.target.checked }))} />
                {item.label}
              </label>
            </div>
          ))}
          <div>
            <label htmlFor="signed_name" className={labelClass}>Type your full name to sign</label>
            <input id="signed_name" name="signed_name" required maxLength={120} className={inputClass} />
          </div>
        </div>
      </section>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-lg bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1B2A4A] disabled:opacity-60"
      >
        {submitting ? 'Sending…' : 'Send application'}
      </button>
    </form>
  )
}
