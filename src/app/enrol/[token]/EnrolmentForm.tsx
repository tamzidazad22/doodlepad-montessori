'use client'

import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CheckCircle2, Plus, Trash2 } from 'lucide-react'
import {
  ageFromBirthday,
  MAX_CHILDREN_PER_APPLICATION,
  MAX_EMERGENCY_CONTACTS,
  MAX_PICKUP_PEOPLE,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
} from '@/lib/enrolment'
import {
  validateCustomAnswers,
  type EnrolmentQuestion,
} from '@/lib/enrolment-custom-questions'

type Content = {
  intro: string
  programDetails: string
  activities: string[]
  waiver: string
  terms: string
  siblingNote: string
}

type YesNo = '' | 'yes' | 'no'

type ChildDraft = {
  key: number
  first_name: string
  last_name: string
  preferred_name: string
  date_of_birth: string
  gender: string
  start_date: string
  previous_school: string
  allergies: string
  carries_epipen: YesNo
  epipen_location: string
  medical_conditions: string
  daytime_medication: string
  dietary_needs: string
  cultural_notes: string
  emergency_care_ok: YesNo
  consented_activities: string[]
  photo: Blob | null
  photoPreview: string | null
}

type PersonDraft = { key: number; name: string; relationship: string; phone: string }

const inputClass =
  'mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#10B981]'
const labelClass = 'block text-sm font-semibold text-[#0F172A]'
const hintClass = 'mt-1 text-xs text-[#64748B]'
const subheadClass = 'text-xs font-bold uppercase tracking-wide text-[#64748B]'
const ghostButton =
  'inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] hover:border-[#CBD5E1]'

let nextKey = 1
const blankChild = (): ChildDraft => ({
  key: nextKey++,
  first_name: '',
  last_name: '',
  preferred_name: '',
  date_of_birth: '',
  gender: '',
  start_date: '',
  previous_school: '',
  allergies: '',
  carries_epipen: 'no',
  epipen_location: '',
  medical_conditions: '',
  daytime_medication: '',
  dietary_needs: '',
  cultural_notes: '',
  emergency_care_ok: '',
  consented_activities: [],
  photo: null,
  photoPreview: null,
})
const blankPerson = (): PersonDraft => ({ key: nextKey++, name: '', relationship: '', phone: '' })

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

/** A numbered section: a soft header band, then the fields. */
function Section({
  step,
  title,
  note,
  action,
  children,
}: {
  step: number | string
  title: string
  note?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="overflow-hidden rounded-[13px] border border-[#E2E8F0] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F1F5F9] px-6 py-3.5 sm:px-8">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-7 min-w-7 items-center justify-center rounded-full bg-white px-2 text-xs font-bold text-[#0F172A] ring-1 ring-[#E2E8F0]"
          >
            {step}
          </span>
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">{title}</h2>
            {note && <p className="text-xs text-[#64748B]">{note}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className="p-6 sm:p-8">{children}</div>
    </section>
  )
}

function Optional() {
  return <span className="font-normal text-[#94A3B8]"> (optional)</span>
}

function YesNoField({
  legend,
  name,
  value,
  onChange,
  required,
  hint,
}: {
  legend: string
  name: string
  value: YesNo
  onChange: (value: YesNo) => void
  required?: boolean
  hint?: string
}) {
  return (
    <fieldset>
      <legend className={labelClass}>{legend}</legend>
      <div className="mt-2 flex gap-2">
        {(['yes', 'no'] as const).map((option) => (
          <label
            key={option}
            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm transition ${
              value === option
                ? 'border-[#10B981] bg-[rgba(16,185,129,0.08)] text-[#0F172A]'
                : 'border-[#E2E8F0] text-[#64748B] hover:border-[#CBD5E1]'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option}
              required={required}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {option === 'yes' ? 'Yes' : 'No'}
          </label>
        ))}
      </div>
      {hint && <p className={hintClass}>{hint}</p>}
    </fieldset>
  )
}

function PeopleRows({
  prefix,
  people,
  onChange,
  min,
  max,
  addLabel,
  personLabel,
}: {
  prefix: string
  people: PersonDraft[]
  onChange: (next: PersonDraft[]) => void
  min: number
  max: number
  addLabel: string
  personLabel: string
}) {
  const patch = (key: number, change: Partial<PersonDraft>) =>
    onChange(people.map((p) => (p.key === key ? { ...p, ...change } : p)))
  return (
    <div className="mt-3 space-y-3">
      {people.map((person, index) => {
        const required = index < min
        return (
          <div key={person.key} className="rounded-lg border border-[#E2E8F0] p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[#0F172A]">
                {personLabel} {index + 1}
              </p>
              {people.length > min && (
                <button
                  type="button"
                  onClick={() => onChange(people.filter((p) => p.key !== person.key))}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                </button>
              )}
            </div>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor={`${prefix}-name-${person.key}`} className={labelClass}>Full name</label>
                <input id={`${prefix}-name-${person.key}`} required={required} maxLength={120} value={person.name}
                  onChange={(e) => patch(person.key, { name: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label htmlFor={`${prefix}-rel-${person.key}`} className={labelClass}>Relationship</label>
                <input id={`${prefix}-rel-${person.key}`} required={required} maxLength={60} value={person.relationship}
                  placeholder="Aunt, neighbour…"
                  onChange={(e) => patch(person.key, { relationship: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label htmlFor={`${prefix}-phone-${person.key}`} className={labelClass}>Phone</label>
                <input id={`${prefix}-phone-${person.key}`} type="tel" required={required} maxLength={40} value={person.phone}
                  onChange={(e) => patch(person.key, { phone: e.target.value })} className={inputClass} />
              </div>
            </div>
          </div>
        )
      })}
      {people.length < max && (
        <button type="button" onClick={() => onChange([...people, blankPerson()])} className={ghostButton}>
          <Plus className="h-4 w-4" aria-hidden="true" /> {addLabel}
        </button>
      )}
    </div>
  )
}

export function EnrolmentForm({
  token,
  schoolName,
  content,
  customQuestions = [],
}: {
  token: string
  schoolName: string
  content: Content
  customQuestions?: EnrolmentQuestion[]
}) {
  const [children, setChildren] = useState<ChildDraft[]>([blankChild()])
  const [secondParent, setSecondParent] = useState(false)
  const [emergency, setEmergency] = useState<PersonDraft[]>([blankPerson()])
  const [pickup, setPickup] = useState<PersonDraft[]>([])
  const [paymentSplit, setPaymentSplit] = useState(false)
  const [payment, setPayment] = useState<PaymentMethod | ''>('')
  const [subsidy, setSubsidy] = useState<YesNo>('no')
  const [ack, setAck] = useState({ program: false, waiver: false, terms: false })
  const [customAnswers, setCustomAnswers] = useState<Record<string, unknown>>({})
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

    if (customQuestions.length > 0) {
      const customValidation = validateCustomAnswers(customQuestions, customAnswers)
      if (!customValidation.valid) {
        const firstErr = Object.values(customValidation.errors)[0]
        setError(firstErr || 'Please check your answers to the intake questions.')
        setSubmitting(false)
        topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }
    }

    const f = new FormData(e.currentTarget)
    const value = (name: string) => String(f.get(name) ?? '')
    const people = (list: PersonDraft[]) =>
      list.map(({ name, relationship, phone }) => ({ name, relationship, phone }))
    const data = {
      parent_name: value('parent_name'),
      parent_relationship: value('parent_relationship'),
      parent_email: value('parent_email'),
      parent_phone: value('parent_phone'),
      home_address: value('home_address'),
      work_address: value('work_address'),
      languages_at_home: value('languages_at_home'),
      second_guardian: secondParent
        ? {
            name: value('g2_name'),
            relationship: value('g2_relationship'),
            email: value('g2_email'),
            phone: value('g2_phone'),
          }
        : null,
      emergency_contacts: people(emergency),
      pickup_people: people(pickup),
      doctor_name: value('doctor_name'),
      doctor_phone: value('doctor_phone'),
      payment_method: payment,
      payment_split: secondParent && paymentSplit,
      payment_split_notes: value('payment_split_notes'),
      subsidy: subsidy === 'yes',
      subsidy_reference: value('subsidy_reference'),
      siblings_at_school: value('siblings_at_school'),
      custom_answers: customAnswers,
      children: children.map((c) => ({
        first_name: c.first_name,
        last_name: c.last_name,
        preferred_name: c.preferred_name,
        date_of_birth: c.date_of_birth,
        gender: c.gender,
        start_date: c.start_date,
        previous_school: c.previous_school,
        allergies: c.allergies,
        carries_epipen: c.carries_epipen === 'yes',
        epipen_location: c.epipen_location,
        medical_conditions: c.medical_conditions,
        daytime_medication: c.daytime_medication,
        dietary_needs: c.dietary_needs,
        cultural_notes: c.cultural_notes,
        emergency_care_ok: c.emergency_care_ok === '' ? null : c.emergency_care_ok === 'yes',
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
      <div className="mt-8 rounded-[13px] border border-[#E2E8F0] bg-white p-6 text-center sm:p-8">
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

  const childCount = children.length
  const firstSection = 1
  const childStep = (index: number) => firstSection + 1 + index
  const contactsStep = firstSection + 1 + childCount
  const paymentStep = contactsStep + 1
  const hasCustomQuestions = customQuestions.length > 0
  const intakeStep = paymentStep + 1
  const agreementStep = hasCustomQuestions ? intakeStep + 1 : paymentStep + 1

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-6" ref={topRef}>
      {content.intro && <p className="text-base leading-7 text-[#475569]">{content.intro}</p>}
      <p className="text-sm text-[#64748B]">
        This takes about ten minutes. Fields marked optional can be left blank.
      </p>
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

      <Section step={firstSection} title="About you" note="Who we should contact and where to reach you.">
        <p className={subheadClass}>Primary guardian</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="parent_name" className={labelClass}>Full name</label>
            <input id="parent_name" name="parent_name" required maxLength={120} autoComplete="name" className={inputClass} />
          </div>
          <div>
            <label htmlFor="parent_relationship" className={labelClass}>
              Relationship to your child<Optional />
            </label>
            <input id="parent_relationship" name="parent_relationship" maxLength={60} placeholder="Mother, father, grandparent…" className={inputClass} />
          </div>
          <div>
            <label htmlFor="parent_email" className={labelClass}>Email</label>
            <input id="parent_email" name="parent_email" type="email" required maxLength={254} autoComplete="email" className={inputClass} />
            <p className={hintClass}>We will send your invitation to join here once you are approved.</p>
          </div>
          <div>
            <label htmlFor="parent_phone" className={labelClass}>Mobile phone</label>
            <input id="parent_phone" name="parent_phone" type="tel" required maxLength={40} autoComplete="tel" className={inputClass} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="home_address" className={labelClass}>
              Home address<Optional />
            </label>
            <input id="home_address" name="home_address" maxLength={300} autoComplete="street-address" className={inputClass} />
          </div>
          <div>
            <label htmlFor="work_address" className={labelClass}>
              Work address<Optional />
            </label>
            <input id="work_address" name="work_address" maxLength={300} className={inputClass} />
          </div>
          <div>
            <label htmlFor="languages_at_home" className={labelClass}>
              Languages spoken at home<Optional />
            </label>
            <input id="languages_at_home" name="languages_at_home" maxLength={120} className={inputClass} />
          </div>
        </div>

        <label className="mt-6 flex cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={secondParent} onChange={(e) => setSecondParent(e.target.checked)} />
          Add a second guardian
        </label>
        {secondParent && (
          <div className="mt-4">
            <p className={subheadClass}>Second guardian</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="g2_name" className={labelClass}>Full name</label>
                <input id="g2_name" name="g2_name" maxLength={120} className={inputClass} />
              </div>
              <div>
                <label htmlFor="g2_relationship" className={labelClass}>
                  Relationship to your child<Optional />
                </label>
                <input id="g2_relationship" name="g2_relationship" maxLength={60} className={inputClass} />
              </div>
              <div>
                <label htmlFor="g2_email" className={labelClass}>Email</label>
                <input id="g2_email" name="g2_email" type="email" maxLength={254} className={inputClass} />
              </div>
              <div>
                <label htmlFor="g2_phone" className={labelClass}>
                  Mobile phone<Optional />
                </label>
                <input id="g2_phone" name="g2_phone" type="tel" maxLength={40} className={inputClass} />
              </div>
            </div>
          </div>
        )}
      </Section>

      {children.map((child, index) => {
        const age = child.date_of_birth ? ageFromBirthday(child.date_of_birth) : null
        const name = child.preferred_name || child.first_name
        return (
          <Section
            key={child.key}
            step={childStep(index)}
            title={childCount > 1 ? `Child ${index + 1}${name ? `: ${name}` : ''}` : 'Your child'}
            note="Who they are, how we can look after them, and what you are happy for them to do."
            action={
              childCount > 1 ? (
                <button
                  type="button"
                  onClick={() => setChildren((prev) => prev.filter((c) => c.key !== child.key))}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#64748B] hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
                </button>
              ) : undefined
            }
          >
            <p className={subheadClass}>About them</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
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
                  Name they like to be called<Optional />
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
              <div>
                <label htmlFor={`gender-${child.key}`} className={labelClass}>
                  Gender<Optional />
                </label>
                <input id={`gender-${child.key}`} maxLength={60} value={child.gender}
                  onChange={(e) => update(child.key, { gender: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label htmlFor={`start-${child.key}`} className={labelClass}>
                  Hoped-for start date<Optional />
                </label>
                <input id={`start-${child.key}`} type="date" value={child.start_date}
                  onChange={(e) => update(child.key, { start_date: e.target.value })} className={inputClass} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`prev-${child.key}`} className={labelClass}>
                  Previous school or care<Optional />
                </label>
                <input id={`prev-${child.key}`} maxLength={120} value={child.previous_school}
                  onChange={(e) => update(child.key, { previous_school: e.target.value })} className={inputClass} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`photo-${child.key}`} className={labelClass}>
                  Picture<Optional />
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
            </div>

            <p className={`${subheadClass} mt-8`}>Health and care</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor={`allergies-${child.key}`} className={labelClass}>
                  Allergies<Optional />
                </label>
                <textarea id={`allergies-${child.key}`} rows={2} maxLength={500} value={child.allergies}
                  onChange={(e) => update(child.key, { allergies: e.target.value })} className={inputClass} />
                <p className={hintClass}>Food, medication or environmental allergies, and what staff should do.</p>
              </div>
              <div className="sm:col-span-2">
                <YesNoField
                  legend="Does your child carry an epinephrine auto-injector?"
                  name={`epipen-${child.key}`}
                  value={child.carries_epipen}
                  onChange={(v) => update(child.key, { carries_epipen: v })}
                />
              </div>
              {child.carries_epipen === 'yes' && (
                <div className="sm:col-span-2">
                  <label htmlFor={`epipen-where-${child.key}`} className={labelClass}>Where is it kept?</label>
                  <input id={`epipen-where-${child.key}`} maxLength={120} value={child.epipen_location}
                    onChange={(e) => update(child.key, { epipen_location: e.target.value })} className={inputClass} />
                </div>
              )}
              <div className="sm:col-span-2">
                <label htmlFor={`conditions-${child.key}`} className={labelClass}>
                  Ongoing medical conditions<Optional />
                </label>
                <textarea id={`conditions-${child.key}`} rows={2} maxLength={500} value={child.medical_conditions}
                  onChange={(e) => update(child.key, { medical_conditions: e.target.value })} className={inputClass} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`meds-${child.key}`} className={labelClass}>
                  Medication needed during the school day<Optional />
                </label>
                <textarea id={`meds-${child.key}`} rows={2} maxLength={500} value={child.daytime_medication}
                  onChange={(e) => update(child.key, { daytime_medication: e.target.value })} className={inputClass} />
                <p className={hintClass}>Name, dose and time of day.</p>
              </div>
              <div>
                <label htmlFor={`diet-${child.key}`} className={labelClass}>
                  Dietary needs<Optional />
                </label>
                <textarea id={`diet-${child.key}`} rows={2} maxLength={500} value={child.dietary_needs}
                  onChange={(e) => update(child.key, { dietary_needs: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label htmlFor={`culture-${child.key}`} className={labelClass}>
                  Religious or cultural needs<Optional />
                </label>
                <textarea id={`culture-${child.key}`} rows={2} maxLength={500} value={child.cultural_notes}
                  onChange={(e) => update(child.key, { cultural_notes: e.target.value })} className={inputClass} />
                <p className={hintClass}>For example prayer times or holidays.</p>
              </div>
              <div className="sm:col-span-2">
                <YesNoField
                  legend="If we cannot reach you, may staff arrange emergency medical care?"
                  name={`care-${child.key}`}
                  value={child.emergency_care_ok}
                  onChange={(v) => update(child.key, { emergency_care_ok: v })}
                  required
                />
              </div>
            </div>

            <fieldset className="mt-8">
              <legend className={subheadClass}>I am happy for my child to take part in</legend>
              <div className="mt-3 space-y-2">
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
          </Section>
        )
      })}

      {childCount < MAX_CHILDREN_PER_APPLICATION && (
        <button type="button" onClick={() => setChildren((prev) => [...prev, blankChild()])} className={ghostButton}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add another child
        </button>
      )}
      {childCount > 1 && content.siblingNote && (
        <p className="rounded-lg bg-[rgba(16,185,129,0.08)] px-4 py-3 text-sm text-[#0E9E72]">{content.siblingNote}</p>
      )}

      <Section step={contactsStep} title="People we can call" note="For the school day, and for pick-up.">
        <p className={subheadClass}>Emergency contacts</p>
        <p className={hintClass}>
          Someone other than the guardians above who can be reached during the day.
        </p>
        <PeopleRows prefix="emergency" people={emergency} onChange={setEmergency} min={1}
          max={MAX_EMERGENCY_CONTACTS} addLabel="Add another contact" personLabel="Contact" />

        <p className={`${subheadClass} mt-8`}>Who can collect your child</p>
        <p className={hintClass}>
          Anyone besides you and your second guardian. Staff will only hand your child to the people listed.
        </p>
        <PeopleRows prefix="pickup" people={pickup} onChange={setPickup} min={0}
          max={MAX_PICKUP_PEOPLE} addLabel="Add someone who can collect" personLabel="Person" />

        <p className={`${subheadClass} mt-8`}>Family doctor</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="doctor_name" className={labelClass}>
              Doctor or clinic<Optional />
            </label>
            <input id="doctor_name" name="doctor_name" maxLength={120} className={inputClass} />
          </div>
          <div>
            <label htmlFor="doctor_phone" className={labelClass}>
              Phone<Optional />
            </label>
            <input id="doctor_phone" name="doctor_phone" type="tel" maxLength={40} className={inputClass} />
          </div>
        </div>
      </Section>

      <Section step={paymentStep} title="Fees and payment">
        <fieldset>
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
              Split payments between both guardians
            </label>
            {paymentSplit && (
              <div className="mt-3">
                <label htmlFor="payment_split_notes" className={labelClass}>
                  How should it be split?<Optional />
                </label>
                <textarea id="payment_split_notes" name="payment_split_notes" rows={2} maxLength={500} className={inputClass} />
              </div>
            )}
          </div>
        )}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <YesNoField
              legend="Does a government subsidy or assistance apply?"
              name="subsidy"
              value={subsidy}
              onChange={setSubsidy}
            />
            {subsidy === 'yes' && (
              <div className="mt-3">
                <label htmlFor="subsidy_reference" className={labelClass}>
                  Reference number<Optional />
                </label>
                <input id="subsidy_reference" name="subsidy_reference" maxLength={120} className={inputClass} />
              </div>
            )}
          </div>
          <div>
            <label htmlFor="siblings_at_school" className={labelClass}>
              Brothers or sisters already at the school<Optional />
            </label>
            <input id="siblings_at_school" name="siblings_at_school" maxLength={200} className={inputClass} />
          </div>
        </div>
      </Section>

      {hasCustomQuestions && (
        <Section
          step={intakeStep}
          title="Intake questions"
          note={`Additional questions from ${schoolName || 'the school'}.`}
        >
          <div className="space-y-4">
            {customQuestions.map((q) => {
              const value = customAnswers[q.id]
              return (
                <div key={q.id}>
                  {q.type === 'checkbox' ? (
                    <label className="flex cursor-pointer items-start gap-2.5 text-sm font-semibold text-[#0F172A]">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#10B981] focus:ring-[#10B981]"
                        required={q.required}
                        checked={Boolean(value)}
                        onChange={(e) =>
                          setCustomAnswers((prev) => ({ ...prev, [q.id]: e.target.checked }))
                        }
                      />
                      <div>
                        <span>{q.label}</span>
                        {q.required ? (
                          <span className="ml-1 font-bold text-red-500">*</span>
                        ) : (
                          <Optional />
                        )}
                        {q.description && <p className={hintClass}>{q.description}</p>}
                      </div>
                    </label>
                  ) : (
                    <div>
                      <label htmlFor={`cq-${q.id}`} className={labelClass}>
                        {q.label}
                        {q.required ? (
                          <span className="ml-1 font-bold text-red-500">*</span>
                        ) : (
                          <Optional />
                        )}
                      </label>
                      {q.description && <p className={hintClass}>{q.description}</p>}
                      {q.type === 'textarea' ? (
                        <textarea
                          id={`cq-${q.id}`}
                          rows={3}
                          className={inputClass}
                          required={q.required}
                          value={(value as string) || ''}
                          onChange={(e) =>
                            setCustomAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                        />
                      ) : q.type === 'select' ? (
                        <select
                          id={`cq-${q.id}`}
                          className={inputClass}
                          required={q.required}
                          value={(value as string) || ''}
                          onChange={(e) =>
                            setCustomAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                        >
                          <option value="">Select an option...</option>
                          {q.options?.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id={`cq-${q.id}`}
                          type="text"
                          className={inputClass}
                          required={q.required}
                          value={(value as string) || ''}
                          onChange={(e) =>
                            setCustomAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                        />
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </Section>
      )}

      <Section step={agreementStep} title="Agreement and signature">
        <div className="space-y-5">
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
            <p className={hintClass}>
              I confirm this information is accurate and I will tell the school if it changes.
            </p>
          </div>
        </div>
      </Section>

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
