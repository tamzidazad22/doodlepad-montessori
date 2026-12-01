'use client'

import {
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'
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

import {
  CORE_QUESTION_SECTIONS,
  getVisibleCustomQuestions,
  groupQuestionsBySet,
  isFormSectionEnabled,
  isSecondGuardianEnabled,
  normalizeFormBuilder,
  resolveCoreFields,
  type EnrolmentFormBuilderSettings,
  type ResolvedCoreField,
} from '@/lib/enrolment-form-builder'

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
  'mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--navy)] outline-none transition focus:border-[#10B981]'
const labelClass = 'block text-sm font-semibold text-[var(--navy)]'
const hintClass = 'mt-1 text-xs text-[#64748B]'
const subheadClass = 'text-xs font-bold uppercase tracking-wide text-[#64748B]'
const ghostButton =
  'inline-flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--navy)] hover:border-[#CBD5E1]'

const blankChild = (key: number): ChildDraft => ({
  key,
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
const blankPerson = (key: number): PersonDraft => ({ key, name: '', relationship: '', phone: '' })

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

function Section({
  title,
  note,
  action,
  children,
}: {
  title: string
  note?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] bg-[#F1F5F9] px-6 py-3.5 sm:px-8">
        <div>
          <h2 className="text-base font-bold text-[var(--navy)]">{title}</h2>
          {note && <p className="text-xs text-[#64748B]">{note}</p>}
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

function CoreField({
  field,
  id,
  className,
  children,
}: {
  field: ResolvedCoreField
  id: string
  className?: string
  children: ReactNode
}) {
  if (!field.enabled) return null
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {field.label}
        {!field.required && <Optional />}
      </label>
      {children}
      {field.description && <p className={hintClass}>{field.description}</p>}
    </div>
  )
}

type CoreControlProps = { field: ResolvedCoreField; id: string; className?: string }

function CoreInput({
  field,
  id,
  className,
  ...input
}: CoreControlProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <CoreField field={field} id={id} className={className}>
      <input {...input} id={id} required={field.required} className={inputClass} />
    </CoreField>
  )
}

function CoreTextarea({
  field,
  id,
  className,
  ...textarea
}: CoreControlProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <CoreField field={field} id={id} className={className}>
      <textarea {...textarea} id={id} required={field.required} className={inputClass} />
    </CoreField>
  )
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
                ? 'border-[#10B981] bg-[rgba(16,185,129,0.08)] text-[var(--navy)]'
                : 'border-[var(--line)] text-[#64748B] hover:border-[#CBD5E1]'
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
  createPerson,
}: {
  prefix: string
  people: PersonDraft[]
  onChange: (next: PersonDraft[]) => void
  min: number
  max: number
  addLabel: string
  personLabel: string
  createPerson: () => PersonDraft
}) {
  const patch = (key: number, change: Partial<PersonDraft>) =>
    onChange(people.map((p) => (p.key === key ? { ...p, ...change } : p)))
  return (
    <div className="mt-3 space-y-3">
      {people.map((person, index) => {
        const required = index < min
        return (
          <div key={person.key} className="rounded-lg border border-[var(--line)] p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[var(--navy)]">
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
        <button type="button" onClick={() => onChange([...people, createPerson()])} className={ghostButton}>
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
  formBuilder,
}: {
  token: string
  schoolName: string
  content: Content
  customQuestions?: EnrolmentQuestion[]
  formBuilder?: EnrolmentFormBuilderSettings
}) {
  const builder = normalizeFormBuilder(formBuilder)
  const fields = resolveCoreFields(builder)
  const allowSecondGuardian = isSecondGuardianEnabled(builder)
  const showHealth = isFormSectionEnabled(builder, 'health')
  const showContacts = isFormSectionEnabled(builder, 'contacts')
  const showActivities = isFormSectionEnabled(builder, 'activities')
  const visibleQuestions = getVisibleCustomQuestions(customQuestions, builder)
  const sectionIds = new Set([
    ...CORE_QUESTION_SECTIONS.map((section) => section.id),
    ...builder.custom_sections.map((section) => section.id),
  ])
  const intakeGroups = groupQuestionsBySet(
    visibleQuestions.filter((question) => !question.section_id || !sectionIds.has(question.section_id)),
    builder.question_sets,
  )

  const nextKey = useRef(4)
  const createPerson = () => blankPerson(nextKey.current++)
  const [children, setChildren] = useState<ChildDraft[]>(() => [blankChild(1)])
  const [secondParent, setSecondParent] = useState(false)
  const [emergency, setEmergency] = useState<PersonDraft[]>(() => [blankPerson(2)])
  const [pickup, setPickup] = useState<PersonDraft[]>(() =>
    fields.pickup_people.enabled && fields.pickup_people.required ? [blankPerson(3)] : [],
  )
  const [paymentSplit, setPaymentSplit] = useState(false)
  const [payment, setPayment] = useState<PaymentMethod | ''>('')
  const [subsidy, setSubsidy] = useState<YesNo>('no')
  const [ack, setAck] = useState({ program: false, waiver: false, terms: false, handbook: false })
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

    if (visibleQuestions.length > 0) {
      const customValidation = validateCustomAnswers(visibleQuestions, customAnswers)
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
      second_guardian: allowSecondGuardian && secondParent
        ? {
            name: value('g2_name'),
            relationship: value('g2_relationship'),
            email: value('g2_email'),
            phone: value('g2_phone'),
          }
        : null,
      emergency_contacts: showContacts ? people(emergency) : [],
      pickup_people: fields.pickup_people.enabled ? people(pickup) : [],
      doctor_name: value('doctor_name'),
      doctor_phone: value('doctor_phone'),
      payment_method: payment,
      payment_split: allowSecondGuardian && secondParent && paymentSplit,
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
      ack_handbook: ack.handbook,
      signed_name: value('signed_name'),
    }
    const body = new FormData()
    body.set('data', JSON.stringify(data))
    body.set('website', value('website'))
    children.forEach((c, index) => {
      if (fields.child_photo.enabled && c.photo) body.set(`photo_${index}`, c.photo, 'photo.jpg')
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
      <div className="mt-8 rounded-[13px] border border-[var(--line)] bg-white p-6 text-center sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[rgba(16,185,129,0.13)]">
          <CheckCircle2 className="h-6 w-6 text-[var(--emerald-dark)]" />
        </div>
        <h2 className="text-xl font-bold">Application received</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#64748B]">
          Thank you. {schoolName || 'The school'} will review your application. Once it is approved
          you will get an email with a link to join Doodlepad.
        </p>
      </div>
    )

  const childCount = children.length
  const childName = (child: ChildDraft, index: number) => {
    const name = child.preferred_name || child.first_name
    return name ? `Child ${index + 1}: ${name}` : `Child ${index + 1}`
  }
  const sectionTitle = (id: string) => CORE_QUESTION_SECTIONS.find((section) => section.id === id)?.title ?? ''
  const questionsInSection = (id: string) => visibleQuestions.filter((question) => question.section_id === id)
  const renderCustomQuestions = (questions: EnrolmentQuestion[], className = 'space-y-4') =>
    questions.length > 0 && (
      <CustomQuestions
        questions={questions}
        answers={customAnswers}
        onChange={(id, value) => setCustomAnswers((prev) => ({ ...prev, [id]: value }))}
        className={className}
      />
    )

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-6" ref={topRef}>
      {content.intro && <p className="text-base leading-7 text-[#475569]">{content.intro}</p>}
      <p className="text-sm text-[#64748B]">
        Fields marked optional can be left blank.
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

      <Section title={sectionTitle('guardian')} note="Who we should contact and where to reach you.">
        <p className={subheadClass}>Primary guardian</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <CoreInput field={fields.parent_name} id="parent_name" name="parent_name" maxLength={120} autoComplete="name" />
          <CoreInput field={fields.parent_relationship} id="parent_relationship" name="parent_relationship" maxLength={60} placeholder="Mother, father, grandparent…" />
          <CoreInput field={fields.parent_email} id="parent_email" name="parent_email" type="email" maxLength={254} autoComplete="email" />
          <CoreInput field={fields.parent_phone} id="parent_phone" name="parent_phone" type="tel" maxLength={40} autoComplete="tel" />
          <CoreInput field={fields.home_address} id="home_address" className="sm:col-span-2" name="home_address" maxLength={300} autoComplete="street-address" />
          <CoreInput field={fields.work_address} id="work_address" name="work_address" maxLength={300} />
          <CoreInput field={fields.languages_at_home} id="languages_at_home" name="languages_at_home" maxLength={120} />
        </div>

        {allowSecondGuardian && (
          <label className="mt-6 flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={secondParent} onChange={(e) => setSecondParent(e.target.checked)} />
            Add a second guardian
          </label>
        )}
        {allowSecondGuardian && secondParent && (
          <div className="mt-4">
            <p className={subheadClass}>Second guardian</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <CoreInput field={fields.second_guardian_name} id="g2_name" name="g2_name" maxLength={120} />
              <CoreInput field={fields.second_guardian_relationship} id="g2_relationship" name="g2_relationship" maxLength={60} />
              <CoreInput field={fields.second_guardian_email} id="g2_email" name="g2_email" type="email" maxLength={254} />
              <CoreInput field={fields.second_guardian_phone} id="g2_phone" name="g2_phone" type="tel" maxLength={40} />
            </div>
          </div>
        )}
        {renderCustomQuestions(questionsInSection('guardian'), 'mt-6 space-y-4')}
      </Section>

      {children.map((child, index) => {
        const age = child.date_of_birth ? ageFromBirthday(child.date_of_birth) : null
        return (
          <Section
            key={child.key}
            title={childCount > 1 ? childName(child, index) : sectionTitle('child')}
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
              <CoreInput field={fields.child_first_name} id={`first-${child.key}`} maxLength={60} value={child.first_name}
                onChange={(e) => update(child.key, { first_name: e.target.value })} />
              <CoreInput field={fields.child_last_name} id={`last-${child.key}`} maxLength={60} value={child.last_name}
                onChange={(e) => update(child.key, { last_name: e.target.value })} />
              <CoreInput field={fields.child_preferred_name} id={`pref-${child.key}`} maxLength={60} value={child.preferred_name}
                onChange={(e) => update(child.key, { preferred_name: e.target.value })} />
              <CoreField field={fields.child_date_of_birth} id={`dob-${child.key}`}>
                <input id={`dob-${child.key}`} required={fields.child_date_of_birth.required} type="date" value={child.date_of_birth}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => update(child.key, { date_of_birth: e.target.value })} className={inputClass} />
                {age !== null && <p className={hintClass}>Age {age}</p>}
              </CoreField>
              <CoreInput field={fields.child_gender} id={`gender-${child.key}`} maxLength={60} value={child.gender}
                onChange={(e) => update(child.key, { gender: e.target.value })} />
              <CoreInput field={fields.child_start_date} id={`start-${child.key}`} type="date" value={child.start_date}
                onChange={(e) => update(child.key, { start_date: e.target.value })} />
              <CoreInput field={fields.child_previous_school} id={`prev-${child.key}`} className="sm:col-span-2" maxLength={120} value={child.previous_school}
                onChange={(e) => update(child.key, { previous_school: e.target.value })} />
              <CoreField field={fields.child_photo} id={`photo-${child.key}`} className="sm:col-span-2">
                <div className="mt-1 flex items-center gap-3">
                  {child.photoPreview && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={child.photoPreview} alt="Chosen photo" className="h-14 w-14 rounded-full object-cover" />
                  )}
                  <input id={`photo-${child.key}`} required={fields.child_photo.required} type="file" accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => choosePhoto(child, e.target.files?.[0])}
                    className="text-sm text-[#64748B] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F1F5F9] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-[var(--navy)]" />
                </div>
              </CoreField>
            </div>

            {index === childCount - 1 && renderCustomQuestions(questionsInSection('child'), 'mt-6 space-y-4')}
          </Section>
        )
      })}

      {childCount < MAX_CHILDREN_PER_APPLICATION && (
        <button type="button" onClick={() => {
          const child = blankChild(nextKey.current++)
          setChildren((prev) => [...prev, child])
        }} className={ghostButton}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add another child
        </button>
      )}
      {childCount > 1 && content.siblingNote && (
        <p className="rounded-lg bg-[rgba(16,185,129,0.08)] px-4 py-3 text-sm text-[var(--emerald-dark)]">{content.siblingNote}</p>
      )}

      {showHealth && (
        <Section title={sectionTitle('health')}>
          <div className="space-y-6">
            {children.map((child, index) => (
              <div key={child.key}>
                {childCount > 1 && (
                  <p className={`${subheadClass} mb-3`}>{childName(child, index)}</p>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <CoreTextarea field={fields.child_allergies} id={`allergies-${child.key}`} className="sm:col-span-2" rows={2} maxLength={500} value={child.allergies}
                    onChange={(e) => update(child.key, { allergies: e.target.value })} />
                  <div className="sm:col-span-2">
                    <YesNoField
                      legend={fields.child_carries_epipen.label}
                      hint={fields.child_carries_epipen.description}
                      required={fields.child_carries_epipen.required}
                      name={`epipen-${child.key}`}
                      value={child.carries_epipen}
                      onChange={(v) => update(child.key, { carries_epipen: v })}
                    />
                  </div>
                  {child.carries_epipen === 'yes' && (
                    <CoreInput field={fields.child_epipen_location} id={`epipen-where-${child.key}`} className="sm:col-span-2" maxLength={120} value={child.epipen_location}
                      onChange={(e) => update(child.key, { epipen_location: e.target.value })} />
                  )}
                  <CoreTextarea field={fields.child_medical_conditions} id={`conditions-${child.key}`} className="sm:col-span-2" rows={2} maxLength={500} value={child.medical_conditions}
                    onChange={(e) => update(child.key, { medical_conditions: e.target.value })} />
                  <CoreTextarea field={fields.child_daytime_medication} id={`meds-${child.key}`} className="sm:col-span-2" rows={2} maxLength={500} value={child.daytime_medication}
                    onChange={(e) => update(child.key, { daytime_medication: e.target.value })} />
                  <CoreTextarea field={fields.child_dietary_needs} id={`diet-${child.key}`} rows={2} maxLength={500} value={child.dietary_needs}
                    onChange={(e) => update(child.key, { dietary_needs: e.target.value })} />
                  <CoreTextarea field={fields.child_cultural_notes} id={`culture-${child.key}`} rows={2} maxLength={500} value={child.cultural_notes}
                    onChange={(e) => update(child.key, { cultural_notes: e.target.value })} />
                  <div className="sm:col-span-2">
                    <YesNoField
                      legend={fields.child_emergency_care_ok.label}
                      hint={fields.child_emergency_care_ok.description}
                      required={fields.child_emergency_care_ok.required}
                      name={`care-${child.key}`}
                      value={child.emergency_care_ok}
                      onChange={(v) => update(child.key, { emergency_care_ok: v })}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
          {renderCustomQuestions(questionsInSection('health'), 'mt-6 space-y-4')}
        </Section>
      )}

      {showContacts && (
        <Section title={sectionTitle('contacts')}>
          <p className={subheadClass}>{fields.emergency_contacts.label}</p>
          {fields.emergency_contacts.description && <p className={hintClass}>{fields.emergency_contacts.description}</p>}
          <PeopleRows prefix="emergency" people={emergency} onChange={setEmergency} createPerson={createPerson} min={1}
            max={MAX_EMERGENCY_CONTACTS} addLabel="Add another contact" personLabel="Contact" />

          {fields.pickup_people.enabled && (
            <div className="mt-8">
              <p className={subheadClass}>
                {fields.pickup_people.label}{!fields.pickup_people.required && <Optional />}
              </p>
              {fields.pickup_people.description && <p className={hintClass}>{fields.pickup_people.description}</p>}
              <PeopleRows prefix="pickup" people={pickup} onChange={setPickup} createPerson={createPerson} min={fields.pickup_people.required ? 1 : 0}
                max={MAX_PICKUP_PEOPLE} addLabel="Add someone who can collect" personLabel="Person" />
            </div>
          )}

          {(fields.doctor_name.enabled || fields.doctor_phone.enabled) && (
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <CoreInput field={fields.doctor_name} id="doctor_name" name="doctor_name" maxLength={120} />
              <CoreInput field={fields.doctor_phone} id="doctor_phone" name="doctor_phone" type="tel" maxLength={40} />
            </div>
          )}
          {renderCustomQuestions(questionsInSection('contacts'), 'mt-6 space-y-4')}
        </Section>
      )}

      {showActivities && (content.activities.length > 0 || questionsInSection('activities').length > 0) && (
        <Section title={sectionTitle('activities')}>
          {content.activities.length > 0 && (
            <div className="space-y-6">
              {children.map((child, index) => (
                <fieldset key={child.key}>
                  <legend className={labelClass}>{fields.child_consented_activities.label}</legend>
                  {childCount > 1 && (
                    <p className={subheadClass}>{childName(child, index)}</p>
                  )}
                  {fields.child_consented_activities.description && (
                    <p className={hintClass}>{fields.child_consented_activities.description}</p>
                  )}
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
              ))}
            </div>
          )}
          {renderCustomQuestions(questionsInSection('activities'), 'mt-6 space-y-4')}
        </Section>
      )}

      <Section title="Fees and payment">
        <fieldset>
          <legend className={labelClass}>{fields.payment_method.label}</legend>
          {fields.payment_method.description && <p className={hintClass}>{fields.payment_method.description}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            {PAYMENT_METHODS.map((m) => (
              <label key={m}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                  payment === m ? 'border-[#10B981] bg-[rgba(16,185,129,0.08)]' : 'border-[var(--line)] text-[#64748B] hover:border-[#CBD5E1]'
                }`}>
                <input type="radio" name="payment_method" value={m} required={fields.payment_method.required} checked={payment === m}
                  onChange={() => setPayment(m)} />
                {PAYMENT_METHOD_LABELS[m]}
              </label>
            ))}
          </div>
        </fieldset>
        {allowSecondGuardian && secondParent && (
          <div className="mt-5">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={paymentSplit} onChange={(e) => setPaymentSplit(e.target.checked)} />
              {fields.payment_split.label}
            </label>
            {fields.payment_split.description && <p className={hintClass}>{fields.payment_split.description}</p>}
            {paymentSplit && (
              <CoreTextarea field={fields.payment_split_notes} id="payment_split_notes" className="mt-3" name="payment_split_notes" rows={2} maxLength={500} />
            )}
          </div>
        )}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <YesNoField
              legend={fields.subsidy.label}
              hint={fields.subsidy.description}
              required={fields.subsidy.required}
              name="subsidy"
              value={subsidy}
              onChange={setSubsidy}
            />
            {subsidy === 'yes' && (
              <CoreInput field={fields.subsidy_reference} id="subsidy_reference" className="mt-3" name="subsidy_reference" maxLength={120} />
            )}
          </div>
          <CoreInput field={fields.siblings_at_school} id="siblings_at_school" name="siblings_at_school" maxLength={200} />
        </div>
      </Section>

      {intakeGroups.map((group) => (
        <Section key={group.id ?? 'intake'} title={group.title ?? 'Intake questions'}>
          {renderCustomQuestions(group.questions)}
        </Section>
      ))}

      {builder.custom_sections.filter((section) => section.enabled !== false).map((section) => (
        <Section key={section.id} title={section.title} note={section.description}>
          {renderCustomQuestions(questionsInSection(section.id))}
        </Section>
      ))}

      <Section title="Agreement and signature">
        <div className="space-y-5">
          {[
            { id: 'program', title: 'Program details', text: content.programDetails, field: fields.ack_program_details },
            { id: 'waiver', title: 'Liability waiver', text: content.waiver, field: fields.ack_waiver },
            { id: 'terms', title: 'Terms', text: content.terms, field: fields.ack_terms },
          ].map((item) => (
            <div key={item.id}>
              <h3 className="text-sm font-semibold">{item.title}</h3>
              <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-line rounded-lg bg-[#F8FAFC] p-3 text-sm leading-6 text-[#475569]">
                {item.text}
              </p>
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" required={item.field.required} checked={ack[item.id as keyof typeof ack]}
                  onChange={(e) => setAck((prev) => ({ ...prev, [item.id]: e.target.checked }))} />
                {item.field.label}
              </label>
              {item.field.description && <p className={hintClass}>{item.field.description}</p>}
            </div>
          ))}
          <div>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" required={fields.ack_handbook.required} checked={ack.handbook}
                onChange={(e) => setAck((prev) => ({ ...prev, handbook: e.target.checked }))} />
              {fields.ack_handbook.label}
            </label>
          </div>
          <CoreInput field={fields.signed_name} id="signed_name" name="signed_name" maxLength={120} />
        </div>
        {renderCustomQuestions(questionsInSection('agreements'), 'mt-6 space-y-4')}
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

function CustomQuestions({
  questions,
  answers,
  onChange,
  className,
}: {
  questions: EnrolmentQuestion[]
  answers: Record<string, unknown>
  onChange: (id: string, value: boolean | string) => void
  className: string
}) {
  return (
    <div className={className}>
      {questions.map((q) => {
        const value = answers[q.id]
        return (
          <div key={q.id}>
            {q.type === 'checkbox' ? (
              <label className="flex cursor-pointer items-start gap-2.5 text-sm font-semibold text-[var(--navy)]">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#10B981] focus:ring-[#10B981]"
                  required={q.required}
                  checked={Boolean(value)}
                  onChange={(e) => onChange(q.id, e.target.checked)}
                />
                <span>
                  <span>{q.label}</span>
                  {q.required ? (
                    <span className="ml-1 font-bold text-red-500">*</span>
                  ) : (
                    <Optional />
                  )}
                  {q.description && <span className={`block ${hintClass}`}>{q.description}</span>}
                </span>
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
                    onChange={(e) => onChange(q.id, e.target.value)}
                  />
                ) : q.type === 'select' ? (
                  <select
                    id={`cq-${q.id}`}
                    className={inputClass}
                    required={q.required}
                    value={(value as string) || ''}
                    onChange={(e) => onChange(q.id, e.target.value)}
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
                    onChange={(e) => onChange(q.id, e.target.value)}
                  />
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
