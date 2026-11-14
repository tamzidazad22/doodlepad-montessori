'use client'

import { useMemo, useState } from 'react'
import { ArrowRight, Check, CheckCircle2, Copy, Link2, Loader2, X, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { buildPostAdmissionOnboardingPlan } from '@/lib/form-templates'
import {
  ageFromBirthday,
  DEFAULT_PROGRAM_DETAILS,
  DEFAULT_TERMS,
  DEFAULT_WAIVER,
  DEFAULT_ACTIVITIES,
  PAYMENT_METHOD_LABELS,
  type EnrolmentFormSettings,
} from '@/lib/enrolment'
import type { ApplicationView } from '@/lib/enrolment-review-server'

type FormState = EnrolmentFormSettings & { id: string; token: string }

type GradeOption = { id: string; name: string; admission_fee: number | null }

const money = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)

const card = 'rounded-[13px] border border-[var(--line)] bg-white p-5'
const label = 'mb-1 block text-sm font-medium text-[var(--navy)]'

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export default function EnrolmentClient({
  initialForm,
  initialApplications,
  grades,
  currency,
}: {
  initialForm: FormState
  initialApplications: ApplicationView[]
  /** The school's grades with their admission fees; empty until the school sets them up. */
  grades: GradeOption[]
  currency: string
}) {
  const [form, setForm] = useState(initialForm)
  const [applications, setApplications] = useState(initialApplications)
  const [tab, setTab] = useState<'pending' | 'reviewed'>('pending')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState('')

  const link = typeof window === 'undefined' ? '' : `${window.location.origin}/enrol/${form.token}`
  const pending = useMemo(() => applications.filter((a) => a.status === 'pending'), [applications])
  const reviewed = useMemo(() => applications.filter((a) => a.status !== 'pending'), [applications])

  async function saveSettings(patch: Record<string, unknown>) {
    setError('')
    setMessage('')
    const res = await fetch('/api/enrolment', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.form) {
      setError(data.error || 'That did not save. Please try again.')
      return false
    }
    setForm(data.form)
    return true
  }

  async function toggleOpen() {
    setBusy('toggle')
    await saveSettings({ is_open: !form.is_open })
    setBusy('')
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Copy the link from the box instead.')
    }
  }

  async function review(app: ApplicationView, action: 'approve' | 'reject', extra: Record<string, unknown> = {}) {
    setBusy(app.id)
    setError('')
    setMessage('')
    try {
      const res = await fetch(`/api/enrolment/applications/${app.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'That did not save. Please try again.')
        return
      }
      setMessage(data.message)
      const fresh = await fetch('/api/enrolment/applications').then((r) => r.json()).catch(() => null)
      if (fresh?.applications) setApplications(fresh.applications)
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-[var(--role-operator)]">People</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--navy)]">Enrolment</h1>
        <p className="mt-1 text-sm text-[var(--slate)]">
          Share one link. Parents apply for their children; you approve, and they get an email to join.
        </p>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="rounded-lg bg-[var(--emerald-tint)] px-4 py-3 text-sm text-[var(--emerald-dark)]">{message}</p>}

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-[var(--navy)]">
              {form.is_open ? 'Accepting applications' : 'Not accepting applications'}
            </h2>
            <p className="text-sm text-[var(--slate)]">
              {form.is_open
                ? 'Anyone with the link can apply.'
                : 'The link shows a “closed” message. Applications already received are kept.'}
            </p>
          </div>
          <Button variant={form.is_open ? 'outline' : 'default'} onClick={toggleOpen} disabled={busy === 'toggle'}>
            {form.is_open ? 'Stop accepting' : 'Start accepting'}
          </Button>
        </div>
        <div className="mt-4 flex items-center gap-2">
          <Link2 className="h-4 w-4 shrink-0 text-[var(--slate)]" aria-hidden />
          <input readOnly value={link} aria-label="Application link" onFocus={(e) => e.target.select()}
            className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm" />
          <Button variant="outline" size="sm" onClick={copyLink}>
            {copied ? <Check className="mr-1 h-4 w-4" aria-hidden /> : <Copy className="mr-1 h-4 w-4" aria-hidden />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <button type="button" onClick={() => setEditing((v) => !v)}
          className="mt-4 text-sm font-semibold text-[var(--emerald-dark)] hover:underline">
          {editing ? 'Hide form wording' : 'Edit form wording'}
        </button>
        {editing && <WordingEditor form={form} onSave={saveSettings} />}
      </section>

      <div className="flex items-center gap-2">
        <label htmlFor="enrolment-status-filter" className="text-sm font-medium text-[var(--navy)]">
          Application status:
        </label>
        <select
          id="enrolment-status-filter"
          aria-label="Filter applications by status"
          value={tab}
          onChange={(e) => setTab(e.target.value as 'pending' | 'reviewed')}
          className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)] shadow-xs transition hover:border-[var(--navy)] focus:border-[var(--navy)] focus:outline-hidden focus:ring-1 focus:ring-[var(--navy)]"
        >
          <option value="pending">To review ({pending.length})</option>
          <option value="reviewed">Reviewed ({reviewed.length})</option>
        </select>
      </div>

      {(tab === 'pending' ? pending : reviewed).length === 0 && (
        <p className={`${card} text-sm text-[var(--slate)]`}>
          {tab === 'pending' ? 'No applications waiting. New ones will appear here.' : 'Nothing reviewed yet.'}
        </p>
      )}
      {(tab === 'pending' ? pending : reviewed).map((app) => (
        <ApplicationCard key={app.id} app={app} busy={busy === app.id} onReview={review} grades={grades} currency={currency} />
      ))}
    </div>
  )
}

function WordingEditor({
  form,
  onSave,
}: {
  form: FormState
  onSave: (patch: Record<string, unknown>) => Promise<boolean>
}) {
  const [draft, setDraft] = useState({
    intro: form.intro ?? '',
    program_details: form.program_details ?? '',
    waiver_text: form.waiver_text ?? '',
    terms_text: form.terms_text ?? '',
    sibling_discount_note: form.sibling_discount_note ?? '',
    activities: (form.activities ?? []).join('\n'),
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const set = (key: keyof typeof draft, value: string) => {
    setSaved(false)
    setDraft((d) => ({ ...d, [key]: value }))
  }
  return (
    <div className="mt-4 space-y-4 border-t border-[var(--line)] pt-4">
      <p className="text-xs text-[var(--slate)]">Leave a box empty to use the standard wording.</p>
      <div>
        <label className={label} htmlFor="w-intro">Welcome message</label>
        <Textarea id="w-intro" rows={2} value={draft.intro} onChange={(e) => set('intro', e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor="w-program">Program details</label>
        <Textarea id="w-program" rows={3} placeholder={DEFAULT_PROGRAM_DETAILS} value={draft.program_details} onChange={(e) => set('program_details', e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor="w-activities">Activities parents consent to (one per line)</label>
        <Textarea id="w-activities" rows={4} placeholder={DEFAULT_ACTIVITIES.join('\n')} value={draft.activities} onChange={(e) => set('activities', e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor="w-waiver">Liability waiver</label>
        <Textarea id="w-waiver" rows={4} placeholder={DEFAULT_WAIVER} value={draft.waiver_text} onChange={(e) => set('waiver_text', e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor="w-terms">Terms</label>
        <Textarea id="w-terms" rows={3} placeholder={DEFAULT_TERMS} value={draft.terms_text} onChange={(e) => set('terms_text', e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor="w-sibling">Sibling discount note</label>
        <Textarea id="w-sibling" rows={2} placeholder="Shown when a parent adds a second child, for example: Families with two or more children get 10% off." value={draft.sibling_discount_note} onChange={(e) => set('sibling_discount_note', e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <Button disabled={saving} onClick={async () => {
          setSaving(true)
          const ok = await onSave({ ...draft, activities: draft.activities.split('\n') })
          setSaving(false)
          setSaved(ok)
        }}>
          {saving ? 'Saving…' : 'Save wording'}
        </Button>
        {saved && <span className="text-sm text-[var(--emerald-dark)]">Saved</span>}
      </div>
    </div>
  )
}

function ApplicationCard({
  app,
  busy,
  onReview,
  grades,
  currency,
}: {
  app: ApplicationView
  busy: boolean
  grades: GradeOption[]
  currency: string
  onReview: (app: ApplicationView, action: 'approve' | 'reject', extra?: Record<string, unknown>) => void
}) {
  const [declining, setDeclining] = useState(false)
  const [note, setNote] = useState('')
  const [notify, setNotify] = useState(true)
  const [onboarding, setOnboarding] = useState(false)
  const [provisioning, setProvisioning] = useState(false)
  const [provisionResult, setProvisionResult] = useState<string | null>(null)
  const [provisionError, setProvisionError] = useState<string | null>(null)
  const names = app.children.map((c) => c.preferred_name || c.first_name).join(', ')
  const onboardingPlan = buildPostAdmissionOnboardingPlan({
    applicantName: names || app.parent_name,
    parentEmail: app.parent_email,
    startDate: app.children.find((c) => c.start_date)?.start_date || '',
  })

  const handleProvision = async () => {
    setProvisioning(true)
    setProvisionError(null)
    try {
      const res = await fetch('/api/enrolment/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicantName: names || app.parent_name,
          familyName: app.parent_name,
          parentEmail: app.parent_email,
          gradeLabel: app.children[0]?.start_date ? `Studio (${app.children[0].start_date})` : undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setProvisionError(data.error || 'Failed to provision onboarding.')
        return
      }
      const count = data.summary?.formsProvisioned ?? 0
      setProvisionResult(`Provisioned ${count} starter forms & posted family welcome packet`)
    } catch {
      setProvisionError('Failed to provision onboarding. Check your connection.')
    } finally {
      setProvisioning(false)
    }
  }
  // A school with grades places each child in one; the grade decides the admission fee.
  const [gradeIds, setGradeIds] = useState<string[]>(() => app.children.map(() => ''))
  const needsGrades = app.status === 'pending' && grades.length > 0
  const ready = !needsGrades || gradeIds.every(Boolean)
  const owed = gradeIds.reduce(
    (sum, id) => sum + (grades.find((g) => g.id === id)?.admission_fee ?? 0),
    0,
  )

  return (
    <article className={card}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-[var(--navy)]">{app.parent_name}</h3>
          <p className="text-sm text-[var(--slate)]">
            {app.parent_email}
            {app.parent_phone ? ` · ${app.parent_phone}` : ''}
          </p>
        </div>
        <div className="text-right text-xs text-[var(--slate)]">
          <p>Applied {dateLabel(app.created_at)}</p>
          {app.status !== 'pending' && (
            <p className={`mt-1 inline-block rounded-full px-2.5 py-0.5 font-semibold ${
              app.status === 'approved' ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'bg-[var(--bg-soft)] text-[var(--slate)]'
            }`}>
              {app.status === 'approved' ? 'Approved' : 'Declined'}
              {app.reviewed_at ? ` · ${dateLabel(app.reviewed_at)}` : ''}
            </p>
          )}
        </div>
      </div>

      {app.notes.map((n) => (
        <p key={n} className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{n}</p>
      ))}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {app.children.map((c, i) => {
          const age = ageFromBirthday(c.date_of_birth)
          const photo = app.photoUrls[i]
          return (
            <div key={i} className="flex gap-3 rounded-lg border border-[var(--line)] p-3">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--bg-soft)] text-sm font-bold text-[var(--slate)]">
                  {c.first_name[0]}
                </div>
              )}
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-[var(--navy)]">
                  {c.first_name} {c.last_name}
                  {c.preferred_name ? ` (“${c.preferred_name}”)` : ''}
                </p>
                <p className="text-[var(--slate)]">
                  Born {c.date_of_birth}
                  {age !== null ? ` · age ${age}` : ''}
                </p>
                {c.allergies && <p className="mt-1 text-red-700">Allergies: {c.allergies}</p>}
                {c.carries_epipen && (
                  <p className="mt-1 text-red-700">
                    Carries an epinephrine auto-injector{c.epipen_location ? `, kept ${c.epipen_location}` : ''}
                  </p>
                )}
                {c.medical_conditions && <p className="mt-1 text-[var(--slate)]">Conditions: {c.medical_conditions}</p>}
                {c.daytime_medication && <p className="mt-1 text-[var(--slate)]">Daytime medication: {c.daytime_medication}</p>}
                {c.dietary_needs && <p className="mt-1 text-[var(--slate)]">Dietary: {c.dietary_needs}</p>}
                {c.cultural_notes && <p className="mt-1 text-[var(--slate)]">Cultural/religious: {c.cultural_notes}</p>}
                {(c.gender || c.start_date || c.previous_school) && (
                  <p className="mt-1 text-xs text-[var(--slate)]">
                    {[
                      c.gender,
                      c.start_date ? `Wants to start ${c.start_date}` : '',
                      c.previous_school ? `Previously ${c.previous_school}` : '',
                    ].filter(Boolean).join(' · ')}
                  </p>
                )}
                {c.emergency_care_ok === false && (
                  <p className="mt-1 text-xs font-semibold text-amber-800">
                    Does not consent to emergency medical care without contacting the family
                  </p>
                )}
                <p className="mt-1 text-xs text-[var(--slate)]">
                  Consents: {c.consented_activities.length ? c.consented_activities.join(', ') : 'none given'}
                </p>
                {needsGrades && (
                  <div className="mt-2">
                    <label className="mb-1 block text-xs font-medium text-[var(--navy)]" htmlFor={`grade-${app.id}-${i}`}>
                      Grade
                    </label>
                    <select
                      id={`grade-${app.id}-${i}`}
                      className="h-9 w-full rounded-lg border border-[var(--line)] bg-white px-2 text-sm"
                      value={gradeIds[i]}
                      onChange={(e) => setGradeIds((cur) => cur.map((v, j) => (j === i ? e.target.value : v)))}
                    >
                      <option value="">Choose a grade</option>
                      {grades.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                          {g.admission_fee ? ` · ${money(g.admission_fee, currency)} admission fee` : ' · no admission fee'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <dl className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {app.home_address && <div><dt className="inline text-[var(--slate)]">Home: </dt><dd className="inline">{app.home_address}</dd></div>}
        {app.work_address && <div><dt className="inline text-[var(--slate)]">Work: </dt><dd className="inline">{app.work_address}</dd></div>}
        {app.details?.parent_relationship && <div><dt className="inline text-[var(--slate)]">Relationship: </dt><dd className="inline">{app.details.parent_relationship}</dd></div>}
        {app.details?.languages_at_home && <div><dt className="inline text-[var(--slate)]">Languages at home: </dt><dd className="inline">{app.details.languages_at_home}</dd></div>}
        {app.second_guardian && (
          <div className="sm:col-span-2">
            <dt className="inline text-[var(--slate)]">Second parent: </dt>
            <dd className="inline">
              {app.second_guardian.name}
              {app.second_guardian.relationship ? ` (${app.second_guardian.relationship})` : ''}, {app.second_guardian.email}
              {app.second_guardian.phone ? `, ${app.second_guardian.phone}` : ''}
            </dd>
          </div>
        )}
        {app.details?.emergency_contacts?.length ? (
          <div className="sm:col-span-2">
            <dt className="inline text-[var(--slate)]">Emergency contacts: </dt>
            <dd className="inline">
              {app.details.emergency_contacts.map((p) => `${p.name} (${p.relationship}) ${p.phone}`).join('; ')}
            </dd>
          </div>
        ) : null}
        {app.details?.pickup_people?.length ? (
          <div className="sm:col-span-2">
            <dt className="inline text-[var(--slate)]">Can collect: </dt>
            <dd className="inline">
              {app.details.pickup_people.map((p) => `${p.name} (${p.relationship}) ${p.phone}`).join('; ')}
            </dd>
          </div>
        ) : null}
        {app.details?.doctor_name && (
          <div className="sm:col-span-2">
            <dt className="inline text-[var(--slate)]">Doctor: </dt>
            <dd className="inline">
              {app.details.doctor_name}
              {app.details.doctor_phone ? `, ${app.details.doctor_phone}` : ''}
            </dd>
          </div>
        )}
        {app.details?.subsidy && (
          <div>
            <dt className="inline text-[var(--slate)]">Subsidy: </dt>
            <dd className="inline">Applies{app.details.subsidy_reference ? ` · ${app.details.subsidy_reference}` : ''}</dd>
          </div>
        )}
        {app.details?.siblings_at_school && <div><dt className="inline text-[var(--slate)]">Siblings at school: </dt><dd className="inline">{app.details.siblings_at_school}</dd></div>}
        <div>
          <dt className="inline text-[var(--slate)]">Payment: </dt>
          <dd className="inline">
            {app.payment_method ? PAYMENT_METHOD_LABELS[app.payment_method] : 'Not given'}
            {app.payment_split ? ` · split between parents${app.payment_split_notes ? ` (${app.payment_split_notes})` : ''}` : ''}
          </dd>
        </div>
        <div>
          <dt className="inline text-[var(--slate)]">Signed by: </dt>
          <dd className="inline">{app.acknowledgements.signed_name}</dd>
        </div>
      </dl>
      {app.review_note && (
        <p className="mt-3 text-sm text-[var(--slate)]">Note: {app.review_note}</p>
      )}

      {app.status === 'approved' && (
        <div className="mt-4 border-t border-[var(--line)] pt-4">
          <button
            type="button"
            onClick={() => setOnboarding((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--navy)]/90"
          >
            <Zap className="h-3.5 w-3.5 text-[var(--emerald)]" />
            {onboarding ? 'Hide onboarding' : 'Post-Admission Onboarding'}
          </button>

          {onboarding && (
            <div className="mt-3 space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-[var(--navy)]">{onboardingPlan.headline}</h4>
                  <p className="text-xs text-[var(--slate)]">
                    Three quick steps to get {onboardingPlan.applicantName} fully set up.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={provisioning}
                  onClick={handleProvision}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--emerald-dark)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--emerald-dark)]/90 disabled:opacity-50"
                >
                  {provisioning ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Provisioning…
                    </>
                  ) : (
                    <>
                      <Zap className="h-3.5 w-3.5 text-amber-300" />
                      ⚡ Provision Starter Forms & Send Welcome Packet
                    </>
                  )}
                </button>
              </div>

              {provisionResult && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  {provisionResult}
                </div>
              )}

              {provisionError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {provisionError}
                </p>
              )}

              <ol className="space-y-2">
                {onboardingPlan.items.map((item, i) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-white p-3"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--emerald-tint)] text-[11px] font-bold text-[var(--emerald-dark)]">
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--navy)]">{item.title}</p>
                        <p className="text-xs text-[var(--slate)]">{item.description}</p>
                      </div>
                    </div>
                    <a
                      href={item.href}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--emerald-dark)] hover:underline"
                    >
                      {item.actionLabel}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('doodlepad:open-copilot'))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy)] transition-colors hover:border-[var(--emerald)] hover:text-[var(--emerald-dark)]"
              >
                <ArrowRight className="h-3.5 w-3.5 text-[var(--emerald)]" />
                Ask Copilot to run these steps
              </button>
            </div>
          )}
        </div>
      )}

      {app.status === 'pending' && !declining && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button disabled={busy || !ready} onClick={() => onReview(app, 'approve', { gradeIds })}>
            {busy ? 'Working…' : app.notes.some((n) => n.startsWith('Existing family')) ? 'Approve and add to family' : 'Approve and invite'}
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => setDeclining(true)}>Decline</Button>
          {needsGrades && !ready && (
            <p className="text-sm text-[var(--slate)]">Choose a grade for each child to approve.</p>
          )}
          {needsGrades && ready && owed > 0 && (
            <p className="text-sm text-[var(--slate)]">
              {money(owed, currency)} in admission fees will be invoiced. Children join once it is paid.
            </p>
          )}
        </div>
      )}
      {app.status === 'pending' && declining && (
        <div className="mt-5 space-y-3 rounded-lg bg-[var(--bg)] p-4">
          <div>
            <label className={label} htmlFor={`note-${app.id}`}>Message for {names ? `${app.parent_name}` : 'the parent'} (optional)</label>
            <Textarea id={`note-${app.id}`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
            Email them that we cannot offer a place
          </label>
          <div className="flex gap-2">
            <Button variant="destructive" disabled={busy} onClick={() => onReview(app, 'reject', { note, notify })}>
              {busy ? 'Working…' : 'Decline application'}
            </Button>
            <Button variant="ghost" onClick={() => setDeclining(false)}><X className="mr-1 h-4 w-4" aria-hidden />Cancel</Button>
          </div>
        </div>
      )}
    </article>
  )
}
