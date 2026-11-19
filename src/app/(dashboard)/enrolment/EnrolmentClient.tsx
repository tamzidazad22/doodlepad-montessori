'use client'

import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { buildPostAdmissionOnboardingPlan, STARTER_FORM_TEMPLATES } from '@/lib/form-templates'
import {
  ageFromBirthday,
  DEFAULT_PROGRAM_DETAILS,
  DEFAULT_TERMS,
  DEFAULT_WAIVER,
  DEFAULT_ACTIVITIES,
  PAYMENT_METHOD_LABELS,
  type EnrolmentFormSettings,
} from '@/lib/enrolment'
import {
  STARTER_INTAKE_QUESTIONS,
  formatCustomAnswersSummary,
  type EnrolmentQuestion,
  type QuestionType,
  type SchoolEnrolmentSettings,
} from '@/lib/enrolment-custom-questions'
import type { ApplicationView } from '@/lib/enrolment-review-server'

type FormState = EnrolmentFormSettings & { id: string; token: string }

type GradeOption = { id: string; name: string; admission_fee: number | null }

const money = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)

const card = 'rounded-[13px] border border-[var(--line)] bg-white p-5'
const label = 'mb-1 block text-sm font-medium text-[var(--navy)]'

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

const DEFAULT_SETTINGS: SchoolEnrolmentSettings = {
  school_id: '',
  custom_questions: [],
  auto_packet_templates: ['medical-emergency', 'field-trip-waiver', 'media-release'],
  auto_assign_packet_on_approval: true,
}

export default function EnrolmentClient({
  initialForm,
  initialApplications,
  initialSettings,
  grades,
  currency,
}: {
  initialForm: FormState
  initialApplications: ApplicationView[]
  initialSettings?: SchoolEnrolmentSettings
  /** The school's grades with their admission fees; empty until the school sets them up. */
  grades: GradeOption[]
  currency: string
}) {
  const [mainTab, setMainTab] = useState<'applications' | 'form'>('applications')
  const [form, setForm] = useState(initialForm)
  const [applications, setApplications] = useState(initialApplications)
  const [settings, setSettings] = useState<SchoolEnrolmentSettings>(initialSettings || DEFAULT_SETTINGS)
  const [tab, setTab] = useState<'pending' | 'reviewed' | 'inquiries'>('pending')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState('')

  const link = typeof window === 'undefined' ? '' : `${window.location.origin}/enrol/${form.token}`
  const pending = useMemo(() => applications.filter((a) => a.status === 'pending'), [applications])
  const reviewed = useMemo(
    () => applications.filter((a) => a.status === 'approved' || a.status === 'rejected'),
    [applications],
  )
  const inquiries = useMemo(
    () => applications.filter((a) => a.status === 'inquiry' || a.status === 'offer_sent'),
    [applications],
  )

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

  async function saveEnrolmentSettings(patch: Partial<SchoolEnrolmentSettings>) {
    setError('')
    try {
      const res = await fetch('/api/enrolment/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.settings) {
        setError(data.error || 'Failed to save settings.')
        return false
      }
      setSettings(data.settings)
      return true
    } catch {
      setError('Failed to save settings. Please check your connection.')
      return false
    }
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
      setError('Copy the link from the application link field instead.')
      setMainTab('form')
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

  async function sendOffer(id: string) {
    setBusy(id)
    setError('')
    setMessage('')
    try {
      const res = await fetch(`/api/enrolment/applications/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'invite' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.status !== 'offer_sent') {
        setError(data.error || 'The enrollment offer could not be sent. Try again.')
        return
      }
      setApplications((prev) => prev.map((app) => (
        app.id === id ? { ...app, status: 'offer_sent', reviewed_at: data.reviewedAt } : app
      )))
      setMessage(data.message)
    } catch {
      setError('The enrollment offer could not be sent. Check your connection and try again.')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-[var(--role-operator)]">People</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--navy)]">Enrollment</h1>
        <p className="mt-1 text-sm text-[var(--slate)]">
          Share one link. Parents apply for their children; you approve, and they get an email to join.
        </p>
      </div>

      {/* Top-Level Navigation Tabs (Google Forms Style) */}
      <div className="flex border-b border-[var(--line)]">
        <button
          type="button"
          onClick={() => setMainTab('applications')}
          aria-pressed={mainTab === 'applications'}
          className={`-mb-px flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-bold transition-colors ${
            mainTab === 'applications'
              ? 'border-[var(--emerald)] text-[var(--navy)]'
              : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
          }`}
        >
          <span>Applications</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              pending.length > 0
                ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                : 'bg-slate-100 text-[var(--slate)]'
            }`}
          >
            {pending.length} to review
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('form')}
          aria-pressed={mainTab === 'form'}
          className={`-mb-px flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-bold transition-colors ${
            mainTab === 'form'
              ? 'border-[var(--emerald)] text-[var(--navy)]'
              : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
          }`}
        >
          <span>Application Form</span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              form.is_open
                ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                : 'bg-slate-100 text-[var(--slate)]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${form.is_open ? 'bg-[var(--emerald)]' : 'bg-slate-400'}`}
              aria-hidden
            />
            {form.is_open ? 'Open' : 'Closed'}
          </span>
        </button>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="rounded-lg bg-[var(--emerald-tint)] px-4 py-3 text-sm text-[var(--emerald-dark)]">{message}</p>}

      {mainTab === 'applications' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="enrolment-status-filter" className="text-sm font-medium text-[var(--navy)]">
                Applications
              </label>
              <select
                id="enrolment-status-filter"
                value={tab}
                onChange={(e) => setTab(e.target.value as 'pending' | 'reviewed' | 'inquiries')}
                className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)]"
              >
                <option value="pending">To review ({pending.length})</option>
                <option value="reviewed">Reviewed ({reviewed.length})</option>
                <option value="inquiries">Inquiries &amp; Leads ({inquiries.length})</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className={form.is_open ? 'text-[var(--emerald-dark)]' : 'text-[var(--slate)]'}>
                {form.is_open ? 'Accepting applications' : 'Applications closed'}
              </span>
              <Button variant="outline" size="sm" onClick={copyLink}>
                {copied ? <Check className="mr-1 h-4 w-4" aria-hidden /> : <Copy className="mr-1 h-4 w-4" aria-hidden />}
                {copied ? 'Copied' : 'Copy link'}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setMainTab('form')}>
                Edit form
              </Button>
            </div>
          </div>

          {tab === 'inquiries' ? (
            <>
              {inquiries.length === 0 && (
                <p className={`${card} text-sm text-[var(--slate)]`}>
                  No inquiries yet. Expression-of-interest leads will appear here.
                </p>
              )}
              {inquiries.map((app) => (
                <InquiryCard key={app.id} app={app} busy={busy === app.id} onSendOffer={sendOffer} />
              ))}
            </>
          ) : (
            <>
              {(tab === 'pending' ? pending : reviewed).length === 0 && (
                <p className={`${card} text-sm text-[var(--slate)]`}>
                  {tab === 'pending' ? 'No applications waiting. New ones will appear here.' : 'Nothing reviewed yet.'}
                </p>
              )}
              {(tab === 'pending' ? pending : reviewed).map((app) => (
                <ApplicationCard
                  key={app.id}
                  app={app}
                  busy={busy === app.id}
                  onReview={review}
                  grades={grades}
                  currency={currency}
                  settings={settings}
                />
              ))}
            </>
          )}
        </div>
      ) : (
        <FormEditor
          form={form}
          settings={settings}
          link={link}
          copied={copied}
          busy={busy}
          onToggleOpen={toggleOpen}
          onCopyLink={copyLink}
          onSaveWording={saveSettings}
          onSaveSettings={saveEnrolmentSettings}
        />
      )}
    </div>
  )
}

function FormEditor({
  form,
  settings,
  link,
  copied,
  busy,
  onToggleOpen,
  onCopyLink,
  onSaveWording,
  onSaveSettings,
}: {
  form: FormState
  settings: SchoolEnrolmentSettings
  link: string
  copied: boolean
  busy: string
  onToggleOpen: () => Promise<void>
  onCopyLink: () => Promise<void>
  onSaveWording: (patch: Record<string, unknown>) => Promise<boolean>
  onSaveSettings: (patch: Partial<SchoolEnrolmentSettings>) => Promise<boolean>
}) {
  const [wording, setWording] = useState({
    intro: form.intro ?? '',
    program_details: form.program_details ?? '',
    waiver_text: form.waiver_text ?? '',
    terms_text: form.terms_text ?? '',
    sibling_discount_note: form.sibling_discount_note ?? '',
    activities: (form.activities ?? []).join('\n'),
  })
  const [wordingSaving, setWordingSaving] = useState(false)

  const [questions, setQuestions] = useState<EnrolmentQuestion[]>(settings.custom_questions || [])
  const [autoTemplates, setAutoTemplates] = useState<string[]>(settings.auto_packet_templates || [])
  const [autoAssign, setAutoAssign] = useState<boolean>(settings.auto_assign_packet_on_approval ?? true)
  const [packetsSaving, setPacketsSaving] = useState(false)

  const [savingAll, setSavingAll] = useState(false)
  const [feedbackMessage, setFeedbackMessage] = useState('')

  // Custom question form inputs
  const [newLabel, setNewLabel] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newType, setNewType] = useState<QuestionType>('text')
  const [newOptions, setNewOptions] = useState('')
  const [newRequired, setNewRequired] = useState(false)
  const [validationError, setValidationError] = useState('')

  const PRESET_LIBRARY: Array<{ label: string; question: EnrolmentQuestion }> = [
    {
      label: 'Montessori Readiness',
      question: {
        id: 'montessori-readiness',
        label: 'Montessori Readiness',
        description: 'Child’s focus, curiosity, and self-directed activity preferences',
        type: 'textarea',
        required: false,
      },
    },
    {
      label: 'Toilet Independence',
      question: {
        id: 'potty-training-status',
        label: 'Potty training status',
        description: 'Is your child independently potty trained?',
        type: 'select',
        options: ['Fully independent', 'Needs occasional reminders', 'In progress / requires assistance'],
        required: true,
      },
    },
    {
      label: 'Dietary Needs',
      question: {
        id: 'dietary-restrictions',
        label: 'Dietary restrictions or food allergies',
        description: 'Please list any specific dietary needs, allergies, or restrictions.',
        type: 'textarea',
        required: false,
      },
    },
    {
      label: 'Previous Schooling',
      question: {
        id: 'previous-schooling',
        label: 'Previous schooling or pod experience',
        description: 'Tell us about your child’s prior learning environment, preschool, or homeschool pod.',
        type: 'textarea',
        required: false,
      },
    },
    {
      label: 'Referral Source',
      question: {
        id: 'referral-source',
        label: 'How did you hear about us?',
        description: 'Word of mouth, social media, neighborhood flyer, or community referral.',
        type: 'select',
        options: ['Word of mouth / Friend', 'Social media', 'Community flyer / Event', 'Search engine', 'Other'],
        required: false,
      },
    },
    {
      label: 'Emergency Hospital',
      question: {
        id: 'emergency-hospital-preference',
        label: 'Emergency hospital preference',
        description: 'Preferred hospital or emergency medical care facility in case of acute emergency.',
        type: 'text',
        required: false,
      },
    },
  ]

  function addPresetQuestion(preset: EnrolmentQuestion) {
    setValidationError('')
    if (questions.some((q) => q.id === preset.id || q.label.toLowerCase() === preset.label.toLowerCase())) {
      setValidationError(`"${preset.label}" is already in your custom questions.`)
      return
    }
    setQuestions((prev) => [...prev, preset])
  }

  function handleAddCustomQuestion() {
    setValidationError('')
    const trimmedLabel = newLabel.trim()
    if (!trimmedLabel) {
      setValidationError('Please enter a question label.')
      return
    }

    const id =
      trimmedLabel
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `q-${Date.now()}`

    if (questions.some((q) => q.id === id)) {
      setValidationError('A question with this label already exists.')
      return
    }

    let parsedOptions: string[] | undefined = undefined
    if (newType === 'select') {
      parsedOptions = newOptions
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean)
      if (parsedOptions.length === 0) {
        setValidationError('Please specify at least one option for a dropdown question (comma-separated).')
        return
      }
    }

    const newQ: EnrolmentQuestion = {
      id,
      label: trimmedLabel,
      description: newDesc.trim() || undefined,
      type: newType,
      options: parsedOptions,
      required: newRequired,
    }

    setQuestions((prev) => [...prev, newQ])
    setNewLabel('')
    setNewDesc('')
    setNewType('text')
    setNewOptions('')
    setNewRequired(false)
  }

  function removeQuestion(id: string) {
    setQuestions((prev) => prev.filter((q) => q.id !== id))
  }

  function toggleTemplate(templateId: string) {
    setAutoTemplates((prev) =>
      prev.includes(templateId) ? prev.filter((id) => id !== templateId) : [...prev, templateId],
    )
  }

  const setWordingField = (key: keyof typeof wording, val: string) => {
    setFeedbackMessage('')
    setWording((prev) => ({ ...prev, [key]: val }))
  }

  async function handleSaveWording() {
    setWordingSaving(true)
    const ok = await onSaveWording({
      intro: wording.intro,
      program_details: wording.program_details,
      waiver_text: wording.waiver_text,
      terms_text: wording.terms_text,
      sibling_discount_note: wording.sibling_discount_note,
      activities: wording.activities.split('\n'),
    })
    setWordingSaving(false)
    if (ok) {
      setFeedbackMessage('Form settings saved')
      setTimeout(() => setFeedbackMessage(''), 4000)
    }
  }

  async function handleSavePackets() {
    setPacketsSaving(true)
    const ok = await onSaveSettings({
      custom_questions: questions,
      auto_packet_templates: autoTemplates,
      auto_assign_packet_on_approval: autoAssign,
    })
    setPacketsSaving(false)
    if (ok) {
      setFeedbackMessage('Form settings saved')
      setTimeout(() => setFeedbackMessage(''), 4000)
    }
  }

  async function handleSaveAll() {
    setSavingAll(true)
    setFeedbackMessage('')
    const okW = await onSaveWording({
      intro: wording.intro,
      program_details: wording.program_details,
      waiver_text: wording.waiver_text,
      terms_text: wording.terms_text,
      sibling_discount_note: wording.sibling_discount_note,
      activities: wording.activities.split('\n'),
    })
    const okP = await onSaveSettings({
      custom_questions: questions,
      auto_packet_templates: autoTemplates,
      auto_assign_packet_on_approval: autoAssign,
    })
    setSavingAll(false)
    if (okW && okP) {
      setFeedbackMessage('Form settings saved')
      setTimeout(() => setFeedbackMessage(''), 4000)
    }
  }

  function handleReset() {
    setWording({
      intro: form.intro ?? '',
      program_details: form.program_details ?? '',
      waiver_text: form.waiver_text ?? '',
      terms_text: form.terms_text ?? '',
      sibling_discount_note: form.sibling_discount_note ?? '',
      activities: (form.activities ?? []).join('\n'),
    })
    setQuestions(settings.custom_questions || [])
    setAutoTemplates(settings.auto_packet_templates || [])
    setAutoAssign(settings.auto_assign_packet_on_approval ?? true)
    setValidationError('')
    setFeedbackMessage('Form settings restored to saved values')
    setTimeout(() => setFeedbackMessage(''), 3000)
  }

  return (
    <div className="space-y-6">
      {/* Form Status & Share Card */}
      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div>
            <h2 className="text-base font-bold text-[var(--navy)]">Form Status &amp; Link</h2>
            <p className="text-xs text-[var(--slate)]">
              Control whether prospective families can submit new enrollment applications.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                form.is_open ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'bg-slate-100 text-[var(--slate)]'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${form.is_open ? 'bg-[var(--emerald)]' : 'bg-slate-400'}`} />
              {form.is_open ? 'Accepting applications' : 'Applications closed'}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={onToggleOpen}
              disabled={busy === 'toggle'}
            >
              {busy === 'toggle' ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Updating…
                </>
              ) : form.is_open ? (
                'Stop accepting applications'
              ) : (
                'Start accepting applications'
              )}
            </Button>
          </div>
        </div>

        <div>
          <label htmlFor="enrolment-form-link" className={label}>
            Public Application Link
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm">
              <Link2 className="h-4 w-4 shrink-0 text-[var(--slate)]" aria-hidden />
              <input
                id="enrolment-form-link"
                readOnly
                value={link}
                onFocus={(e) => e.target.select()}
                className="w-full bg-transparent text-sm text-[var(--navy)] outline-none"
              />
            </div>
            <Button variant="outline" size="sm" onClick={onCopyLink}>
              {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
              {copied ? 'Copied' : 'Copy link'}
            </Button>
            {link && (
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[var(--slate)]" />
                Preview form ↗
              </a>
            )}
          </div>
          <p className="mt-1.5 text-xs text-[var(--slate)]">
            Families can open this link on any device to complete their enrollment application.
          </p>
        </div>
      </div>

      {/* Form Wording Card */}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div>
            <h2 className="text-base font-bold text-[var(--navy)]">Form Wording &amp; Policies</h2>
            <p className="text-xs text-[var(--slate)]">
              Headline, Introduction description, and confirmation messages shown to parents.
            </p>
          </div>
          <Button
            size="sm"
            disabled={wordingSaving}
            onClick={handleSaveWording}
          >
            {wordingSaving ? 'Saving…' : 'Save wording'}
          </Button>
        </div>

        <div className="mt-4 space-y-4">
          <p className="text-xs text-[var(--slate)]">Leave a box empty to use the standard wording.</p>

          <div>
            <label className={label} htmlFor="w-intro">Headline &amp; Welcome Introduction</label>
            <Textarea
              id="w-intro"
              rows={2}
              placeholder="e.g. Welcome to our microschool community! Please tell us about your child."
              value={wording.intro}
              onChange={(e) => setWordingField('intro', e.target.value)}
            />
            <p className="mt-1 text-xs text-[var(--slate)]">
              Displayed prominently at the top of your public enrollment form.
            </p>
          </div>

          <div>
            <label className={label} htmlFor="w-program">Program Details</label>
            <Textarea
              id="w-program"
              rows={3}
              placeholder={DEFAULT_PROGRAM_DETAILS}
              value={wording.program_details}
              onChange={(e) => setWordingField('program_details', e.target.value)}
            />
          </div>

          <div>
            <label className={label} htmlFor="w-activities">Activities parents consent to (one per line)</label>
            <Textarea
              id="w-activities"
              rows={4}
              placeholder={DEFAULT_ACTIVITIES.join('\n')}
              value={wording.activities}
              onChange={(e) => setWordingField('activities', e.target.value)}
            />
          </div>

          <div>
            <label className={label} htmlFor="w-waiver">Liability Waiver</label>
            <Textarea
              id="w-waiver"
              rows={4}
              placeholder={DEFAULT_WAIVER}
              value={wording.waiver_text}
              onChange={(e) => setWordingField('waiver_text', e.target.value)}
            />
          </div>

          <div>
            <label className={label} htmlFor="w-terms">Terms &amp; Policies</label>
            <Textarea
              id="w-terms"
              rows={3}
              placeholder={DEFAULT_TERMS}
              value={wording.terms_text}
              onChange={(e) => setWordingField('terms_text', e.target.value)}
            />
          </div>

          <div>
            <label className={label} htmlFor="w-sibling">Sibling Discount Note</label>
            <Textarea
              id="w-sibling"
              rows={2}
              placeholder="Shown when a parent adds a second child, for example: Families with two or more children get 10% off."
              value={wording.sibling_discount_note}
              onChange={(e) => setWordingField('sibling_discount_note', e.target.value)}
            />
          </div>

          <div>
            <label className={label} htmlFor="w-thankyou">Thank-You Confirmation Message</label>
            <Textarea
              id="w-thankyou"
              rows={2}
              readOnly
              className="bg-[var(--bg-soft)] text-[var(--slate)] cursor-default"
              value="Thank you. The school will review your application. Once it is approved you will get an email with a link to join Doodlepad."
            />
            <p className="mt-1 text-xs text-[var(--slate)]">
              Shown to parents on screen immediately after submitting their application.
            </p>
          </div>
        </div>
      </div>

      {/* Custom Intake Questions Card (Google Forms Style) */}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div>
            <h2 className="text-base font-bold text-[var(--navy)]">Custom Intake Questions</h2>
            <p className="text-xs text-[var(--slate)]">
              Ask prospective parents additional questions on the public enrollment form.
            </p>
          </div>
          <span className="rounded-full bg-[var(--bg-soft)] px-3 py-1 text-xs font-semibold text-[var(--navy)]">
            {questions.length} questions configured
          </span>
        </div>

        {/* Current Questions List */}
        <div className="mt-4 space-y-3">
          {questions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--line)] p-6 text-center text-xs text-[var(--slate)]">
              No custom questions yet. Add from the preset library below or create custom questions like in Google Forms.
            </p>
          ) : (
            questions.map((q) => (
              <div
                key={q.id}
                className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-4 text-sm transition-all hover:border-[var(--slate)]/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[var(--navy)]">{q.label}</span>
                      <span className="rounded-md border border-[var(--line)] bg-white px-2 py-0.5 text-[11px] font-mono text-[var(--navy)]">
                        {q.type}
                      </span>
                      {q.required ? (
                        <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          Required
                        </span>
                      ) : (
                        <span className="rounded-md bg-white px-2 py-0.5 text-[11px] text-[var(--slate)]">
                          Optional
                        </span>
                      )}
                    </div>
                    {q.description && <p className="text-xs text-[var(--slate)]">{q.description}</p>}
                    {q.type === 'select' && (
                      <div className="mt-2 space-y-1 text-xs">
                        <p className="font-medium text-[var(--navy)]">
                          Options: <span className="font-normal text-[var(--slate)]">{q.options?.join(', ')}</span>
                        </p>
                        <input
                          type="text"
                          aria-label={`Options for ${q.label}`}
                          placeholder="Update options (comma-separated)"
                          defaultValue={q.options?.join(', ')}
                          onBlur={(e) => {
                            const newOpts = e.target.value.split(',').map((o) => o.trim()).filter(Boolean)
                            if (newOpts.length > 0) {
                              setQuestions((prev) =>
                                prev.map((item) => (item.id === q.id ? { ...item, options: newOpts } : item))
                              )
                            }
                          }}
                          className="h-8 w-full max-w-md rounded-lg border border-[var(--line)] bg-white px-2.5 text-xs text-[var(--navy)] focus:outline-hidden focus:ring-1 focus:ring-[var(--navy)]"
                        />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="flex items-center gap-1.5 text-xs text-[var(--navy)] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={q.required}
                        onChange={(e) => {
                          setQuestions((prev) =>
                            prev.map((item) => (item.id === q.id ? { ...item, required: e.target.checked } : item))
                          )
                        }}
                        className="h-3.5 w-3.5 rounded border-[var(--line)] text-[var(--navy)] focus:ring-[var(--navy)]"
                      />
                      Required
                    </label>
                    <button
                      type="button"
                      onClick={() => removeQuestion(q.id)}
                      aria-label={`Delete question ${q.label}`}
                      className="rounded-lg p-1.5 text-[var(--slate)] hover:bg-white hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Quick Preset Library */}
        <div className="mt-5 rounded-xl border border-[var(--line)] bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--slate)]">Quick Preset Library</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {PRESET_LIBRARY.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => addPresetQuestion(item.question)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-1.5 text-xs font-medium text-[var(--navy)] hover:border-[var(--emerald)] hover:bg-white transition-colors"
              >
                <Plus className="h-3.5 w-3.5 text-[var(--emerald-dark)]" />
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Add a Custom Question */}
        <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--slate)]">Add a Custom Question</p>
          {validationError && (
            <p className="rounded-md bg-red-50 p-2.5 text-xs text-red-700">{validationError}</p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={label} htmlFor="new-q-label">Question Label *</label>
              <input
                id="new-q-label"
                type="text"
                placeholder="e.g. Swimming proficiency or comfort in water"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm focus:outline-hidden focus:ring-1 focus:ring-[var(--navy)]"
              />
            </div>
            <div>
              <label className={label} htmlFor="new-q-type">Question Type</label>
              <select
                id="new-q-type"
                aria-label="Question type"
                value={newType}
                onChange={(e) => setNewType(e.target.value as QuestionType)}
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)] focus:outline-hidden focus:ring-1 focus:ring-[var(--navy)]"
              >
                <option value="text">Single-line text</option>
                <option value="textarea">Multi-line text (paragraph)</option>
                <option value="select">Dropdown selection</option>
                <option value="checkbox">Yes / No checkbox</option>
              </select>
            </div>
            <div>
              <label className={label} htmlFor="new-q-desc">Description (optional)</label>
              <input
                id="new-q-desc"
                type="text"
                placeholder="Help text shown under label"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm focus:outline-hidden focus:ring-1 focus:ring-[var(--navy)]"
              />
            </div>
            {newType === 'select' && (
              <div className="sm:col-span-2">
                <label className={label} htmlFor="new-q-options">Dropdown Options (comma-separated) *</label>
                <input
                  id="new-q-options"
                  type="text"
                  placeholder="e.g. Non-swimmer, Beginner, Confident swimmer"
                  value={newOptions}
                  onChange={(e) => setNewOptions(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm focus:outline-hidden focus:ring-1 focus:ring-[var(--navy)]"
                />
              </div>
            )}
            <div className="sm:col-span-2 flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 text-sm text-[var(--navy)] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={newRequired}
                  onChange={(e) => setNewRequired(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--line)] text-[var(--navy)] focus:ring-[var(--navy)]"
                />
                Mark as required
              </label>
              <Button type="button" size="sm" onClick={handleAddCustomQuestion}>
                <Plus className="mr-1 h-3.5 w-3.5" />
                Add question
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Auto-Packet Onboarding Card */}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div>
            <h2 className="text-base font-bold text-[var(--navy)]">Auto-Packet Onboarding</h2>
            <p className="text-xs text-[var(--slate)]">
              Documents &amp; packets checklist automatically assigned upon enrollment approval (Emergency contact form, Medical release, Media release, Family handbook).
            </p>
          </div>
          <Button
            size="sm"
            disabled={packetsSaving}
            onClick={handleSavePackets}
          >
            {packetsSaving ? 'Saving…' : 'Save packet settings'}
          </Button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="flex items-center gap-2.5 text-sm font-semibold text-[var(--navy)] cursor-pointer">
              <input
                type="checkbox"
                checked={autoAssign}
                onChange={(e) => setAutoAssign(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--line)] text-[var(--navy)] focus:ring-[var(--navy)]"
              />
              Automatically assign onboarding packet when an application is approved
            </label>
            <p className="mt-1 ml-6.5 text-xs text-[var(--slate)]">
              When an operator approves a student, these starter forms and onboarding steps will be queued for the family.
            </p>
          </div>

          <div className="space-y-2 pt-2">
            <p className="text-xs font-semibold text-[var(--slate)]">
              Starter paperwork templates included in auto-packet:
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {STARTER_FORM_TEMPLATES.map((tmpl) => {
                const isChecked = autoTemplates.includes(tmpl.id)
                return (
                  <label
                    key={tmpl.id}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                      isChecked
                        ? 'border-[var(--emerald)] bg-[var(--emerald-tint)]/30'
                        : 'border-[var(--line)] bg-white hover:bg-[var(--bg-soft)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleTemplate(tmpl.id)}
                      className="mt-0.5 h-4 w-4 rounded border-[var(--line)] text-[var(--navy)] focus:ring-[var(--navy)]"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--navy)]">{tmpl.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--slate)] line-clamp-2">{tmpl.description}</p>
                    </div>
                  </label>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-white/95 p-4 shadow-lg backdrop-blur-sm">
        <div className="flex items-center gap-2">
          {feedbackMessage ? (
            <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--emerald-dark)]">
              <CheckCircle2 className="h-4 w-4 text-[var(--emerald)]" />
              {feedbackMessage}
            </span>
          ) : (
            <span className="text-xs text-[var(--slate)]">
              Changes to wording, questions, and onboarding packets apply to new applications.
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReset}
            disabled={savingAll}
          >
            Reset to original
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSaveAll}
            disabled={savingAll}
          >
            {savingAll ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Saving…
              </>
            ) : (
              'Save form changes'
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}

function InquiryCard({
  app,
  busy,
  onSendOffer,
}: {
  app: ApplicationView
  busy: boolean
  onSendOffer: (id: string) => void
}) {
  const child = app.children[0]
  const childName = child ? `${child.first_name} ${child.last_name}` : 'Prospective student'
  const age = child ? ageFromBirthday(child.date_of_birth) : null
  const targetStart = child?.start_date
    || (typeof app.custom_answers?.target_start_date === 'string' ? app.custom_answers.target_start_date : null)
  const notes = app.custom_answers?.notes
  const offerSent = app.status === 'offer_sent'

  return (
    <article className={card}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--navy)]">{childName}</h2>
          <p className="mt-1 text-sm text-[var(--slate)]">
            Inquired <time dateTime={app.created_at}>{dateLabel(app.created_at)}</time>
          </p>
        </div>
        <Badge variant={offerSent ? 'success' : 'secondary'}>{offerSent ? 'Offer sent' : 'Inquiry'}</Badge>
      </div>
      <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-[var(--slate)]">Age</dt>
          <dd>{age ?? 'Not provided'}</dd>
        </div>
        <div>
          <dt className="text-[var(--slate)]">Target start date</dt>
          <dd>
            {targetStart ? (
              <time dateTime={targetStart}>
                {new Date(`${targetStart}T00:00:00Z`).toLocaleDateString('en-US', {
                  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
                })}
              </time>
            ) : 'Not provided'}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--slate)]">Parent or guardian</dt>
          <dd>{app.parent_name}</dd>
        </div>
        <div>
          <dt className="text-[var(--slate)]">Email</dt>
          <dd className="break-words">{app.parent_email}</dd>
        </div>
        <div>
          <dt className="text-[var(--slate)]">Phone</dt>
          <dd>{app.parent_phone || 'Not provided'}</dd>
        </div>
        {typeof notes === 'string' && notes && (
          <div className="sm:col-span-2">
            <dt className="text-[var(--slate)]">Notes</dt>
            <dd className="whitespace-pre-wrap break-words">{notes}</dd>
          </div>
        )}
      </dl>
      <div className="mt-4 border-t border-[var(--line)] pt-4">
        {offerSent ? (
          app.reviewed_at && <p className="text-sm text-[var(--slate)]">Sent {dateLabel(app.reviewed_at)}</p>
        ) : (
          <Button type="button" disabled={busy} onClick={() => onSendOffer(app.id)}>
            {busy ? 'Sending…' : 'Send Enrollment Offer'}
          </Button>
        )}
      </div>
    </article>
  )
}

function ApplicationCard({
  app,
  busy,
  onReview,
  grades,
  currency,
  settings,
}: {
  app: ApplicationView
  busy: boolean
  grades: GradeOption[]
  currency: string
  settings?: SchoolEnrolmentSettings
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
          templateIds: settings?.auto_packet_templates,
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
            <div className="mt-1 flex flex-col items-end gap-1">
              <p className={`inline-block rounded-full px-2.5 py-0.5 font-semibold ${
                app.status === 'approved' ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'bg-[var(--bg-soft)] text-[var(--slate)]'
              }`}>
                {app.status === 'approved' ? 'Approved' : 'Declined'}
                {app.reviewed_at ? ` · ${dateLabel(app.reviewed_at)}` : ''}
              </p>
              {app.status === 'approved' && settings?.auto_assign_packet_on_approval && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--emerald-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--emerald-dark)]">
                  <CheckCircle2 className="h-3 w-3" /> Auto-packet assigned
                </span>
              )}
            </div>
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

      {/* Intake Answers Badge & Details */}
      {app.custom_answers && Object.keys(app.custom_answers).length > 0 && (
        <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="inline-flex items-center rounded-md bg-[var(--emerald-tint)] px-2.5 py-0.5 text-xs font-bold text-[var(--emerald-dark)]">
              Intake Answers
            </span>
            <span className="text-xs text-[var(--slate)]">Custom answers submitted by family</span>
          </div>
          <dl className="grid gap-2 sm:grid-cols-2">
            {(() => {
              const questionsList = settings?.custom_questions || []
              const summary = formatCustomAnswersSummary(questionsList, app.custom_answers)
              if (summary.length > 0) {
                return summary.map((item, idx) => (
                  <div key={idx} className="rounded-lg border border-[var(--line)] bg-white p-2.5">
                    <dt className="text-xs font-semibold text-[var(--navy)]">{item.label}</dt>
                    <dd className="mt-0.5 text-xs text-[var(--slate)]">{item.answer}</dd>
                  </div>
                ))
              }
              return Object.entries(app.custom_answers).map(([key, val]) => (
                <div key={key} className="rounded-lg border border-[var(--line)] bg-white p-2.5">
                  <dt className="text-xs font-semibold text-[var(--navy)]">{key}</dt>
                  <dd className="mt-0.5 text-xs text-[var(--slate)]">
                    {typeof val === 'boolean' ? (val ? 'Yes' : 'No') : String(val ?? '')}
                  </dd>
                </div>
              ))
            })()}
          </dl>
        </div>
      )}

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
        <div className="mt-5 space-y-2">
          {settings?.auto_assign_packet_on_approval && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--emerald-dark)]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>
                Auto-packet active: {settings.auto_packet_templates.length} starter form
                {settings.auto_packet_templates.length === 1 ? '' : 's'} will be assigned on approval
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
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
