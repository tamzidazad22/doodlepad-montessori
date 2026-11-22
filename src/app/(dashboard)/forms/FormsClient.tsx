'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  LayoutTemplate,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { UserRole } from '@/lib/auth/roles'
import {
  buildPublicFormLink,
  getFormFields,
  getStructuredFormFields,
  isInquiryForm,
  parseFormField,
  type FormFieldDefinition,
  type FormFieldType,
  type SchoolForm,
} from '@/lib/forms'
import {
  ALL_FORM_TEMPLATES,
  MISSING_INFO_TEMPLATE,
  STARTER_FORM_TEMPLATES,
  type StarterFormTemplate,
} from '@/lib/form-templates'
import {
  detectMissingStudentFamilyFields,
  buildMissingInfoFormFields,
  type MissingFieldItem,
} from '@/lib/missing-information'
import { EOI_CORE_FIELDS } from '@/lib/enrolment'
import type { CentralStudentRecord } from '@/lib/central-student-record'
import { autoFillFields } from '@/lib/central-student-record'
import { mergeAutoFill } from '@/lib/forms'

const FIELD_TYPE_LABELS: Record<FormFieldType, string> = {
  text: 'Text',
  textarea: 'Long Text / Notes',
  signature: 'Signature',
  checkbox: 'Yes/No Checkbox',
  date: 'Date',
  file: 'File Upload',
  select: 'Multiple Choice / Dropdown',
}

const PRESET_CHIPS: Array<{
  name: string
  field: Omit<FormFieldDefinition, 'id'>
}> = [
  {
    name: '+ Student Name',
    field: { label: 'Student full name', type: 'text', required: true },
  },
  {
    name: '+ Emergency Contact',
    field: {
      label: 'Emergency contact (Name, relation & phone)',
      type: 'text',
      required: true,
    },
  },
  {
    name: '+ Signature',
    field: {
      label: 'Parent / guardian digital signature & date',
      type: 'signature',
      required: true,
    },
  },
  {
    name: '+ Date of Birth',
    field: { label: 'Student date of birth', type: 'date', required: true },
  },
  {
    name: '+ Medical Notes',
    field: {
      label: 'Medical notes, allergies and dietary restrictions',
      type: 'textarea',
      required: false,
    },
  },
  {
    name: '+ Authorized Pickup',
    field: {
      label: 'Authorized pickup persons (Name, relation & phone)',
      type: 'text',
      required: true,
    },
  },
  {
    name: '+ Document Upload',
    field: {
      label: 'Upload immunization records or doctor clearance',
      type: 'file',
      required: false,
    },
  },
  {
    name: '+ Photo Consent',
    field: {
      label: 'I consent to classroom and portfolio photos of my child',
      type: 'checkbox',
      required: true,
    },
  },
  {
    name: '+ Liability Waiver',
    field: {
      label: 'I authorize my child to participate in supervised community outings',
      type: 'checkbox',
      required: true,
    },
  },
]

const DEFAULT_NEW_FIELDS: FormFieldDefinition[] = [
  { id: 'f_init_1', label: 'Student full name', type: 'text', required: true },
  { id: 'f_init_2', label: 'Emergency contact name & phone', type: 'text', required: true },
  { id: 'f_init_3', label: 'Parent / guardian signature & date', type: 'signature', required: true },
]

type LearnerOption = {
  id: string
  name: string
  grade: string | null
  record: CentralStudentRecord
}

export type OperatorStudentOption = {
  id: string
  first_name: string
  last_name: string
  allergies?: string | null
  date_of_birth?: string | null
  grade_level?: string | null
  family_id?: string | null
  parent_name?: string | null
  parent_email?: string | null
  parent_phone?: string | null
  notes?: string | null
  family?: Record<string, unknown> | null
  application?: Record<string, unknown> | null
  [key: string]: unknown
}

type FormsClientProps = {
  viewerRole: UserRole
  initialForms: SchoolForm[]
  eoiToken?: string | null
  learners?: LearnerOption[]
  students?: OperatorStudentOption[]
}

export default function FormsClient({
  viewerRole,
  initialForms,
  eoiToken,
  learners = [],
  students = [],
}: FormsClientProps) {
  const [forms, setForms] = useState(initialForms)
  const [activeTab, setActiveTab] = useState<'active' | 'templates' | 'builder'>('active')
  const [editingFormId, setEditingFormId] = useState<string | null>(null)
  const [builderTitle, setBuilderTitle] = useState('')
  const [builderDescription, setBuilderDescription] = useState('')
  const [builderStatus, setBuilderStatus] = useState<'draft' | 'published'>('published')
  const [builderFields, setBuilderFields] = useState<FormFieldDefinition[]>(DEFAULT_NEW_FIELDS)
  const [selectedMissingInfoStudentId, setSelectedMissingInfoStudentId] = useState<string>('')
  const [isMissingInfoTemplate, setIsMissingInfoTemplate] = useState<boolean>(false)
  const [detectedMissingFields, setDetectedMissingFields] = useState<MissingFieldItem[]>([])
  const selectedMissingInfoStudent =
    students.find((s) => s.id === selectedMissingInfoStudentId) ?? null
  const [activeAnswers, setActiveAnswers] = useState<Record<string, Record<string, string>>>({})
  const [viewing, setViewing] = useState<SchoolForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [remindingId, setRemindingId] = useState<string | null>(null)
  const [reminders, setReminders] = useState<Record<string, { tone: 'ok' | 'error'; text: string }>>({})
  const [importTemplateOpen, setImportTemplateOpen] = useState(false)
  const [eoiOpen, setEoiOpen] = useState(false)
  const [origin, setOrigin] = useState('')
  const [eoiCopied, setEoiCopied] = useState(false)
  const [selectedLearnerId, setSelectedLearnerId] = useState<string | null>(
    learners.length > 0 ? learners[0].id : null,
  )
  const [copiedFormId, setCopiedFormId] = useState<string | null>(null)
  const [copiedFormSpecificId, setCopiedFormSpecificId] = useState<string | null>(null)
  const [expandedPreviewIds, setExpandedPreviewIds] = useState<Record<string, boolean>>({})

  const selectedLearner = learners.find((l) => l.id === selectedLearnerId) ?? learners[0] ?? null

  const isOperator = viewerRole === 'operator'
  const showEoi = isOperator && Boolean(eoiToken)

  useEffect(() => {
    if (typeof window !== 'undefined') setOrigin(window.location.origin)
  }, [])

  useEffect(() => {
    const reset = (e: Event) => {
      const { section, href } = (e as CustomEvent<{ section?: string; href?: string }>).detail ?? {}
      if (section !== 'forms' && href !== '/forms') return
      setActiveTab('active')
      setEditingFormId(null)
      setViewing(null)
    }
    window.addEventListener('doodlepad:nav-reset', reset)
    return () => window.removeEventListener('doodlepad:nav-reset', reset)
  }, [])

  const eoiLink = origin && eoiToken ? buildPublicFormLink(origin, eoiToken) : ''

  const copyEoiLink = async () => {
    if (!eoiLink) return
    try {
      await navigator.clipboard.writeText(eoiLink)
      setEoiCopied(true)
      setTimeout(() => setEoiCopied(false), 2000)
    } catch {
      setEoiCopied(false)
    }
  }

  const copyFormLink = async (formId: string) => {
    if (!origin) return
    try {
      await navigator.clipboard.writeText(`${origin}/eoi/${formId}`)
      setCopiedFormId(formId)
      setTimeout(
        () => setCopiedFormId((current) => (current === formId ? null : current)),
        2000,
      )
    } catch {
      setCopiedFormId(null)
    }
  }

  const copyPortalLink = async (formId: string) => {
    if (!origin) return
    try {
      await navigator.clipboard.writeText(`${origin}/forms?formId=${formId}`)
      setCopiedFormSpecificId(formId)
      setTimeout(
        () => setCopiedFormSpecificId((current) => (current === formId ? null : current)),
        2000,
      )
    } catch {
      setCopiedFormSpecificId(null)
    }
  }

  const togglePreview = (formId: string) =>
    setExpandedPreviewIds((current) => ({ ...current, [formId]: !current[formId] }))

  const remindFamilies = async (form: SchoolForm) => {
    setRemindingId(form.id)
    setReminders((current) => {
      const next = { ...current }
      delete next[form.id]
      return next
    })
    try {
      const res = await fetch('/api/forms/remind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formId: form.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not send the reminder.')
      const count = data.remindedCount ?? 0
      const text =
        count === 0
          ? 'Every family has already responded.'
          : `Sent reminder to ${count} ${count === 1 ? 'family' : 'families'}.${data.emailed ? '' : ' Families were reminded in their portal.'}`
      setReminders((current) => ({ ...current, [form.id]: { tone: 'ok', text } }))
    } catch (err) {
      setReminders((current) => ({
        ...current,
        [form.id]: {
          tone: 'error',
          text: err instanceof Error ? err.message : 'Could not send the reminder.',
        },
      }))
    } finally {
      setRemindingId(null)
    }
  }

  const orderedForms = useMemo(() => {
    const needsResponse = (form: SchoolForm) =>
      form.status === 'published' &&
      (isOperator
        ? (form.pending_families?.length ?? 0) > 0
        : !(form.form_responses?.length ?? 0))
    return [...forms].sort((a, b) => Number(needsResponse(b)) - Number(needsResponse(a)))
  }, [forms, isOperator])

  const refreshForms = async () => {
    const res = await fetch('/api/forms')
    const data = await res.json()
    if (res.ok) setForms(data.forms || [])
  }

  const startNewForm = () => {
    setEditingFormId(null)
    setBuilderTitle('')
    setBuilderDescription('')
    setBuilderStatus('published')
    setBuilderFields([
      { id: `f_${Date.now()}_1`, label: 'Student full name', type: 'text', required: true },
      { id: `f_${Date.now()}_2`, label: 'Emergency contact name & phone', type: 'text', required: true },
      { id: `f_${Date.now()}_3`, label: 'Parent / guardian signature & date', type: 'signature', required: true },
    ])
    setError('')
    setActiveTab('builder')
  }

  const editForm = (form: SchoolForm) => {
    setEditingFormId(form.id)
    setBuilderTitle(form.title)
    setBuilderDescription(form.description || '')
    setBuilderStatus(form.status === 'draft' ? 'draft' : 'published')
    const structured = getStructuredFormFields(form)
    setBuilderFields(structured.length > 0 ? structured : DEFAULT_NEW_FIELDS)
    setError('')
    setActiveTab('builder')
  }

  const convertMissingFieldsToFormFields = (
    missing: MissingFieldItem[],
  ): FormFieldDefinition[] => {
    const projected = buildMissingInfoFormFields(missing)
    return projected.map((item, idx) => ({
      id: `f_missing_${idx}_${Date.now()}`,
      label: item.label,
      type: (item.type as FormFieldType) || 'text',
      required: item.required !== false,
    }))
  }

  const applyTemplateToBuilder = (template: StarterFormTemplate) => {
    setEditingFormId(null)
    setBuilderTitle(template.title)
    setBuilderDescription(template.description)
    setBuilderStatus('published')
    const fields = template.fields
      .map((raw, idx) => parseFormField(raw, idx))
      .filter((f): f is FormFieldDefinition => f !== null)
    setBuilderFields(fields)
    setError('')

    if (template.id === 'missing-information') {
      setIsMissingInfoTemplate(true)
      setSelectedMissingInfoStudentId('')
      setDetectedMissingFields([])
    } else {
      setIsMissingInfoTemplate(false)
      setSelectedMissingInfoStudentId('')
      setDetectedMissingFields([])
    }

    setActiveTab('builder')
  }

  const handleSelectMissingInfoStudent = (studentId: string) => {
    setSelectedMissingInfoStudentId(studentId)
    if (!studentId) {
      setDetectedMissingFields([])
      setBuilderTitle(MISSING_INFO_TEMPLATE.title)
      setBuilderDescription(MISSING_INFO_TEMPLATE.description)
      const defaultFields = MISSING_INFO_TEMPLATE.fields
        .map((raw, idx) => parseFormField(raw, idx))
        .filter((f): f is FormFieldDefinition => f !== null)
      setBuilderFields(defaultFields)
      return
    }

    const student = students.find((s) => s.id === studentId)
    if (!student) return

    const missing = detectMissingStudentFamilyFields(
      student,
      student.family ?? null,
      student.application ?? null,
    )
    setDetectedMissingFields(missing)

    const formFields = convertMissingFieldsToFormFields(missing)
    setBuilderFields(formFields.length > 0 ? formFields : DEFAULT_NEW_FIELDS)
    setBuilderTitle(`Missing Information Request — ${student.first_name} ${student.last_name}`)
    setBuilderDescription(
      `Please complete these missing details for ${student.first_name} ${student.last_name}. Your responses will automatically update their official school profile and student records.`,
    )
  }

  const cancelBuilder = () => {
    setEditingFormId(null)
    setBuilderTitle('')
    setBuilderDescription('')
    setBuilderStatus('published')
    setBuilderFields(DEFAULT_NEW_FIELDS)
    setIsMissingInfoTemplate(false)
    setSelectedMissingInfoStudentId('')
    setDetectedMissingFields([])
    setError('')
    setActiveTab('active')
  }

  const addNewField = () => {
    const newField: FormFieldDefinition = {
      id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      label: '',
      type: 'text',
      required: true,
    }
    setBuilderFields((current) => [...current, newField])
  }

  const addPresetField = (preset: Omit<FormFieldDefinition, 'id'>) => {
    const newField: FormFieldDefinition = {
      ...preset,
      id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    }
    setBuilderFields((current) => [...current, newField])
  }

  const updateField = (id: string, updates: Partial<FormFieldDefinition>) => {
    setBuilderFields((current) =>
      current.map((f) => (f.id === id ? { ...f, ...updates } : f)),
    )
  }

  const removeField = (id: string) => {
    setBuilderFields((current) => current.filter((f) => f.id !== id))
  }

  const moveField = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= builderFields.length) return
    setBuilderFields((current) => {
      const next = [...current]
      const temp = next[index]
      next[index] = next[target]
      next[target] = temp
      return next
    })
  }

  const saveBuilderForm = async () => {
    setError('')

    const trimmedTitle = builderTitle.trim()
    if (!trimmedTitle) {
      setError('Please enter a title for the form.')
      return
    }

    if (builderFields.length === 0) {
      setError('Please add at least one field to your form.')
      return
    }

    for (let i = 0; i < builderFields.length; i++) {
      const f = builderFields[i]
      if (!f.label.trim()) {
        setError(`Field ${i + 1} is missing a question or prompt label.`)
        return
      }
      if (f.type === 'select' && (!f.options || f.options.length === 0)) {
        setError(`Field ${i + 1} ("${f.label}") is a Multiple Choice question but has no choices configured.`)
        return
      }
    }

    setSaving(true)

    const payload = {
      id: editingFormId || undefined,
      formId: editingFormId || undefined,
      title: trimmedTitle,
      description: builderDescription.trim() || null,
      status: builderStatus,
      audience: 'parents',
      fields: builderFields.map((f) => ({
        id: f.id,
        label: f.label.trim(),
        type: f.type,
        required: f.required,
        options: f.options,
      })),
    }

    try {
      const res = await fetch('/api/forms', {
        method: editingFormId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(
          data.error ||
            (editingFormId ? 'Could not update form.' : 'Could not create form.'),
        )
      }

      if (editingFormId) {
        setForms((current) =>
          current.map((form) =>
            form.id === editingFormId ? { ...form, ...data.form } : form,
          ),
        )
      } else {
        setForms((current) => [data.form, ...current])
      }

      cancelBuilder()
      await refreshForms().catch(() => undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save form.')
    } finally {
      setSaving(false)
    }
  }

  const deleteForm = async (id: string) => {
    const res = await fetch(`/api/forms?id=${id}`, { method: 'DELETE' })
    if (res.ok) setForms((current) => current.filter((form) => form.id !== id))
  }

  const submitForm = async (form: SchoolForm) => {
    setSaving(true)
    setError('')

    const structured = getStructuredFormFields(form)
    const answers = activeAnswers[form.id] || {}

    // Check required fields
    if (structured.length > 0) {
      const missingField = structured.find(
        (field) => field.required && !answers[field.label]?.trim(),
      )
      if (missingField) {
        setError(`Please complete "${missingField.label}" before submitting.`)
        setSaving(false)
        return
      }
    } else {
      const fields = getFormFields(form)
      const missingField = fields.find((field) => !answers[field]?.trim())
      if (missingField) {
        setError(`Please complete "${missingField}" before submitting.`)
        setSaving(false)
        return
      }
    }

    const res = await fetch('/api/forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        formId: form.id,
        answers,
        ...(selectedLearnerId ? { studentId: selectedLearnerId } : {}),
      }),
    })
    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Could not submit form.')
      setSaving(false)
      return
    }

    await refreshForms()
    setActiveAnswers((current) => ({ ...current, [form.id]: {} }))
    setSaving(false)
  }

  const updateAnswer = (formId: string, field: string, value: string) => {
    setActiveAnswers((current) => ({
      ...current,
      [formId]: {
        ...(current[formId] || {}),
        [field]: value,
      },
    }))
  }

  const getPrefilled = (formId: string): Record<string, string> => {
    if (!selectedLearner) return activeAnswers[formId] || {}
    const form = forms.find((f) => f.id === formId)
    if (!form) return activeAnswers[formId] || {}
    const labels = getStructuredFormFields(form).map((f) => f.label)
    const prefill = autoFillFields(labels, selectedLearner.record)
    return mergeAutoFill(activeAnswers[formId] || {}, prefill)
  }

  return (
    <div className="p-8">
      {/* Top Header */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--emerald)]">
            {isOperator ? 'School paperwork' : 'Family paperwork'}
          </p>
          <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Forms</h1>
          <p className="mt-2 max-w-2xl text-[var(--slate)]">
            {isOperator
              ? 'Create lightweight parent forms for waivers, acknowledgements, enrollment updates, and school records.'
              : 'Complete forms shared by your school. Submitted forms stay attached to your family account.'}
          </p>
        </div>
        {isOperator && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setImportTemplateOpen(true)}
              className="gap-2"
            >
              <LayoutTemplate className="h-4 w-4" /> Import template
            </Button>
            <Button onClick={startNewForm} className="gap-2">
              <Plus className="h-4 w-4" /> New form
            </Button>
          </div>
        )}
      </div>

      {/* Top-level Tabs (Operator Only - No modal, tabs inside /forms) */}
      {isOperator && (
        <div className="mb-6 flex border-b border-[var(--line)]">
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            aria-pressed={activeTab === 'active'}
            className={`-mb-px flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
              activeTab === 'active'
                ? 'border-[var(--emerald)] text-[var(--navy)]'
                : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Active Forms</span>
            <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-medium text-[var(--slate)]">
              {forms.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('templates')}
            aria-pressed={activeTab === 'templates'}
            className={`-mb-px flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
              activeTab === 'templates'
                ? 'border-[var(--emerald)] text-[var(--navy)]'
                : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            <LayoutTemplate className="h-4 w-4" />
            <span>Templates</span>
            <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-medium text-[var(--slate)]">
              {ALL_FORM_TEMPLATES.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeTab !== 'builder') {
                startNewForm()
              }
            }}
            aria-pressed={activeTab === 'builder'}
            className={`-mb-px flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
              activeTab === 'builder'
                ? 'border-[var(--emerald)] text-[var(--navy)]'
                : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>{editingFormId ? 'Edit Form' : 'Form Builder / Create Form'}</span>
            {editingFormId && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                Editing
              </span>
            )}
          </button>
        </div>
      )}

      {error && (
        <div className="mb-6 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {/* TAB 1: ACTIVE FORMS */}
      {(!isOperator || activeTab === 'active') && (
        <div className="space-y-6">
          {/* Forms List */}
          <div className="space-y-4">
            {forms.length === 0 ? (
              <Card>
                <CardContent className="flex min-h-[280px] flex-col items-center justify-center p-8 text-center">
                  <FileText className="h-12 w-12 text-[var(--slate-light)]" />
                  <h2 className="mt-4 text-xl font-bold text-[var(--navy)]">
                    No forms yet
                  </h2>
                  <p className="mt-2 max-w-md text-[var(--slate)]">
                    {isOperator
                      ? 'Create the first parent form when your school needs a signed acknowledgement or updated family details.'
                      : 'Your school has not shared any forms yet.'}
                  </p>
                  {isOperator && (
                    <div className="mt-5 flex items-center gap-3">
                      <Button onClick={startNewForm} className="gap-2">
                        <Plus className="h-4 w-4" /> Create form
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setImportTemplateOpen(true)}
                        className="gap-2"
                      >
                        <LayoutTemplate className="h-4 w-4" /> Import template
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : (
              orderedForms.map((form) => {
                const structuredFields = getStructuredFormFields(form)
                const stringFields = getFormFields(form)
                const responses = form.form_responses || []
                const completed = responses.length > 0
                const inquiry = isInquiryForm(form)
                const waiting = inquiry ? 0 : (form.pending_families?.length ?? 0)
                const totalExpected = responses.length + waiting
                const questionCount =
                  structuredFields.length > 0 ? structuredFields.length : stringFields.length
                const estimatedMinutes = Math.max(1, Math.ceil(questionCount / 4))
                const previewExpanded = Boolean(expandedPreviewIds[form.id])

                return (
                  <Card key={form.id}>
                    <CardContent className="p-5">
                      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-[var(--navy)]">
                              {form.title}
                            </h2>
                            <Badge
                              variant={
                                form.status === 'published' ? 'success' : 'secondary'
                              }
                            >
                              {form.status}
                            </Badge>
                            {isOperator &&
                              form.status === 'published' &&
                              (inquiry ? (
                                <Badge variant="success">🌐 Public shareable form</Badge>
                              ) : (
                                <Badge variant="secondary">👥 Parent portal form</Badge>
                              ))}
                            {isOperator &&
                              form.status === 'published' &&
                              waiting > 0 && (
                                <span className="text-sm font-semibold text-[var(--navy)]">
                                  {responses.length === 0
                                    ? `0 of ${totalExpected} families submitted · ${waiting} pending`
                                    : `${responses.length} of ${totalExpected} families submitted`}
                                </span>
                              )}
                            {!isOperator && completed && (
                              <Badge variant="success">Completed</Badge>
                            )}
                          </div>
                          {form.description && (
                            <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--slate)]">
                              {form.description}
                            </p>
                          )}
                          {isOperator && (
                            <p className="mt-2 text-sm text-[var(--slate)]">
                              {responses.length} response
                              {responses.length === 1 ? '' : 's'}
                            </p>
                          )}
                          {isOperator &&
                            form.status === 'published' &&
                            waiting > 0 &&
                            form.pending_families && (
                              <p className="mt-1 text-xs text-[var(--slate)]">
                                Pending: {form.pending_families.join(', ')}
                              </p>
                            )}
                        </div>
                        {isOperator && (
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => editForm(form)}
                              className="gap-1.5"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => deleteForm(form.id)}
                              className="gap-1.5 text-red-600 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </Button>
                          </div>
                        )}
                      </div>

                      {/* Fields & Actions for Operator */}
                      {isOperator ? (
                        <div className="mt-4 space-y-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <p className="text-sm text-[var(--slate)]">
                                {questionCount} question{questionCount === 1 ? '' : 's'} · Approx.{' '}
                                {estimatedMinutes} min to complete
                              </p>
                              {questionCount > 0 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 gap-1 px-2 text-xs font-semibold text-[var(--navy)]"
                                  aria-expanded={previewExpanded}
                                  onClick={() => togglePreview(form.id)}
                                >
                                  {previewExpanded ? (
                                    <>
                                      Hide questions <ChevronUp className="h-3.5 w-3.5" />
                                    </>
                                  ) : (
                                    <>
                                      Preview questions ({questionCount}){' '}
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    </>
                                  )}
                                </Button>
                              )}
                            </div>
                            {previewExpanded && (
                              <ol className="mt-3 space-y-2 rounded-[10px] bg-[var(--bg-soft)] p-4">
                                {structuredFields.length > 0
                                  ? structuredFields.map((field, index) => (
                                      <li
                                        key={field.id}
                                        className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--navy)]"
                                      >
                                        <span className="w-5 shrink-0 text-xs font-semibold text-[var(--slate)]">
                                          {index + 1}.
                                        </span>
                                        <span className="font-medium">{field.label}</span>
                                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--slate)] ring-1 ring-[var(--line)]">
                                          {FIELD_TYPE_LABELS[field.type] || field.type}
                                        </span>
                                        {field.required && (
                                          <span className="text-xs font-semibold text-[var(--slate)]">
                                            Required
                                          </span>
                                        )}
                                      </li>
                                    ))
                                  : stringFields.map((field, index) => (
                                      <li
                                        key={field}
                                        className="flex items-center gap-2 text-sm text-[var(--navy)]"
                                      >
                                        <span className="w-5 shrink-0 text-xs font-semibold text-[var(--slate)]">
                                          {index + 1}.
                                        </span>
                                        <span className="font-medium">{field}</span>
                                      </li>
                                    ))}
                              </ol>
                            )}
                          </div>
                          {form.status === 'published' && (
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setViewing(form)}
                              >
                                View responses ({responses.length})
                              </Button>
                              <Button
                                size="sm"
                                className="gap-1.5"
                                disabled={!origin}
                                onClick={() => copyFormLink(form.id)}
                              >
                                {copiedFormId === form.id ? (
                                  <>
                                    <Check className="h-4 w-4" /> Copied!
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-4 w-4" /> Copy link
                                  </>
                                )}
                              </Button>
                              {!inquiry && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-1.5"
                                  disabled={!origin}
                                  onClick={() => copyPortalLink(form.id)}
                                >
                                  {copiedFormSpecificId === form.id ? (
                                    <>
                                      <Check className="h-4 w-4" /> Copied!
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-4 w-4" /> Copy portal link
                                    </>
                                  )}
                                </Button>
                              )}
                              {origin && (
                                <Button asChild variant="outline" size="sm" className="gap-1.5">
                                  <a
                                    href={`${origin}/eoi/${form.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" /> Open
                                  </a>
                                </Button>
                              )}
                              {!inquiry && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-1.5"
                                  disabled={remindingId === form.id || waiting === 0}
                                  onClick={() => remindFamilies(form)}
                                >
                                  <Bell className="h-4 w-4" />
                                  {remindingId === form.id
                                    ? 'Sending…'
                                    : `Remind families (${waiting})`}
                                </Button>
                              )}
                            </div>
                          )}
                          {form.status === 'published' &&
                            (inquiry ? (
                              <p className="text-sm text-[var(--slate)]">
                                Public inquiry link: Share on your website or social media to
                                intake prospective inquiries.
                              </p>
                            ) : (
                              <p className="text-sm text-[var(--slate)]">
                                Shareable link: Send directly to families via email/message, or
                                parents can complete it in their Parent Portal.
                              </p>
                            ))}
                          {reminders[form.id] && (
                            <p
                              role="status"
                              className={`text-sm font-medium ${
                                reminders[form.id].tone === 'error'
                                  ? 'text-red-600'
                                  : 'text-[var(--emerald-dark)]'
                              }`}
                            >
                              {reminders[form.id].text}
                            </p>
                          )}
                        </div>
                      ) : completed ? (
                        /* Parent View - Submitted */
                        <div className="mt-5 rounded-[10px] bg-[var(--emerald-tint)] p-4 text-sm text-[var(--emerald-dark)]">
                          <p className="font-semibold">
                            Submitted
                            {responses[0]
                              ? ` on ${new Date(responses[0].submitted_at).toLocaleDateString()}`
                              : ''}
                            . Your school can see your answers.
                          </p>
                          <dl className="mt-3 space-y-2 text-[var(--navy)]">
                            {stringFields.map((field) => (
                              <div key={field}>
                                <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--slate)]">
                                  {field}
                                </dt>
                                <dd className="whitespace-pre-line">
                                  {responses[0]?.answers?.[field] || '—'}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      ) : (
                        /* Parent View - Form To Complete */
                        <div className="mt-5 space-y-4">
                          {/* Learner selector */}
                          {learners.length > 1 && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-[var(--slate)] uppercase tracking-wider">
                                Paperwork for:
                              </span>
                              {learners.map((l) => (
                                <button
                                  key={l.id}
                                  type="button"
                                  onClick={() => setSelectedLearnerId(l.id)}
                                  className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
                                    selectedLearnerId === l.id
                                      ? 'bg-[var(--navy)] text-white border-[var(--navy)]'
                                      : 'bg-white text-[var(--navy)] border-[var(--line)] hover:border-[var(--navy)]'
                                  }`}
                                >
                                  {l.name}
                                </button>
                              ))}
                            </div>
                          )}
                          {/* Pre-fill banner */}
                          {selectedLearner && (
                            <div className="rounded-lg bg-[var(--emerald-tint)] border border-emerald-200 px-4 py-3 text-sm text-[var(--emerald-dark)]">
                              <span className="font-semibold">Pre-filled</span> from {selectedLearner.name}&apos;s enrolment application (allergies, emergency contacts, pediatrician, etc.). Please review, adjust anything needed, and submit.
                            </div>
                          )}
                          {(structuredFields.length > 0
                            ? structuredFields
                            : stringFields.map((label, idx): FormFieldDefinition => ({
                                id: `legacy_${idx}`,
                                label,
                                type: 'text',
                                required: true,
                              }))
                          ).map((field) => (
                            <div key={field.id || field.label} className="space-y-1">
                              <label className="block text-sm font-medium text-[var(--navy)]">
                                {field.label}{' '}
                                {field.required && (
                                  <span className="text-red-500">*</span>
                                )}
                                {selectedLearner &&
                                  getPrefilled(form.id)[field.label] &&
                                  !activeAnswers[form.id]?.[field.label] && (
                                    <span className="ml-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                                      pre-filled
                                    </span>
                                  )}
                              </label>

                              {field.type === 'textarea' ? (
                                <Textarea
                                  value={getPrefilled(form.id)[field.label] || ''}
                                  onChange={(e) =>
                                    updateAnswer(form.id, field.label, e.target.value)
                                  }
                                  placeholder="Type your notes or details..."
                                />
                              ) : field.type === 'date' ? (
                                <Input
                                  type="date"
                                  value={getPrefilled(form.id)[field.label] || ''}
                                  onChange={(e) =>
                                    updateAnswer(form.id, field.label, e.target.value)
                                  }
                                />
                              ) : field.type === 'file' ? (
                                <div className="space-y-2">
                                  <Input
                                    type="file"
                                    onChange={(e) => {
                                      const uploaded = e.target.files?.[0]
                                      updateAnswer(
                                        form.id,
                                        field.label,
                                        uploaded ? `Attached: ${uploaded.name}` : '',
                                      )
                                    }}
                                    className="cursor-pointer file:mr-4 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[var(--emerald-tint)] file:text-[var(--emerald-dark)] hover:file:bg-[var(--emerald-tint)]/80"
                                  />
                                  {getPrefilled(form.id)[field.label] && (
                                    <p className="text-xs font-medium text-[var(--emerald-dark)]">
                                      ✓ {getPrefilled(form.id)[field.label]}
                                    </p>
                                  )}
                                </div>
                              ) : field.type === 'select' && field.options && field.options.length > 0 ? (
                                <Select
                                  value={getPrefilled(form.id)[field.label] || ''}
                                  onValueChange={(val) =>
                                    updateAnswer(form.id, field.label, val)
                                  }
                                >
                                  <SelectTrigger>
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
                                <label className="flex cursor-pointer items-center gap-2.5 pt-1">
                                  <input
                                    type="checkbox"
                                    checked={
                                      getPrefilled(form.id)[field.label] === 'Yes' ||
                                      getPrefilled(form.id)[field.label] === 'I agree'
                                    }
                                    onChange={(e) =>
                                      updateAnswer(
                                        form.id,
                                        field.label,
                                        e.target.checked ? 'Yes' : 'No',
                                      )
                                    }
                                    className="h-4 w-4 rounded border-[var(--line)] text-[var(--emerald)] focus:ring-[var(--emerald)]"
                                  />
                                  <span className="text-sm text-[var(--navy)]">
                                    I confirm and acknowledge this requirement
                                  </span>
                                </label>
                              ) : field.type === 'signature' ? (
                                <div className="space-y-1">
                                  <Input
                                    value={getPrefilled(form.id)[field.label] || ''}
                                    onChange={(e) =>
                                      updateAnswer(form.id, field.label, e.target.value)
                                    }
                                    placeholder="Type your full legal name as digital signature"
                                    className="font-serif italic"
                                  />
                                  <p className="text-[11px] text-[var(--slate)]">
                                    Typing your full legal name acts as a verified digital signature.
                                  </p>
                                </div>
                              ) : (
                                <Input
                                  value={getPrefilled(form.id)[field.label] || ''}
                                  onChange={(e) =>
                                    updateAnswer(form.id, field.label, e.target.value)
                                  }
                                  placeholder="Type your answer..."
                                />
                              )}
                            </div>
                          ))}
                          <Button
                            onClick={() => submitForm(form)}
                            disabled={saving}
                          >
                            Submit form
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: TEMPLATES GALLERY (Operator Only) */}
      {isOperator && activeTab === 'templates' && (
        <div className="space-y-6">
          <div className="rounded-[13px] border border-[var(--line)] bg-[var(--bg)] p-6">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-[var(--emerald)]" />
              <h2 className="text-lg font-bold text-[var(--navy)]">
                Starter Form Templates Library
              </h2>
            </div>
            <p className="mt-1 max-w-2xl text-sm text-[var(--slate)]">
              Choose from standardized, compliant microschool paperwork. Each template comes
              with pre-configured fields that you can launch immediately or customize in the Form Builder.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {ALL_FORM_TEMPLATES.map((template) => {
              const fields = template.fields
                .map((raw, idx) => parseFormField(raw, idx))
                .filter((f): f is FormFieldDefinition => f !== null)
              const isEoi = template.id === 'expression-of-interest'

              return (
                <Card key={template.id} className="flex flex-col justify-between">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <Badge variant="secondary" className="uppercase text-[10px] tracking-wider mb-2">
                          {template.category}
                        </Badge>
                        <h3 className="text-lg font-bold text-[var(--navy)]">
                          {template.title}
                        </h3>
                      </div>
                      <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--slate)]">
                        {fields.length} fields
                      </span>
                    </div>

                    <p className="mt-2 text-sm text-[var(--slate)]">
                      {template.description}
                    </p>

                    <div className="mt-4 border-t border-[var(--line)] pt-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)] mb-2">
                        Included Questions & Fields:
                      </p>
                      <ul className="space-y-1.5">
                        {fields.map((f, i) => (
                          <li key={i} className="flex items-center justify-between text-xs text-[var(--navy)]">
                            <span className="truncate max-w-[280px]">{f.label}</span>
                            <span className="ml-2 rounded bg-[var(--bg-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--slate)] uppercase">
                              {FIELD_TYPE_LABELS[f.type] || f.type}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-6 pt-4 border-t border-[var(--line)] flex flex-wrap items-center justify-end gap-2">
                      {isEoi && showEoi && (
                        <Button
                          variant="outline"
                          onClick={() => setEoiOpen(true)}
                          className="gap-2 w-full sm:w-auto"
                        >
                          <Copy className="h-4 w-4" /> Clone as Expression of Interest
                        </Button>
                      )}
                      <Button
                        onClick={() => applyTemplateToBuilder(template)}
                        className="gap-2 w-full sm:w-auto"
                      >
                        <Plus className="h-4 w-4" /> Use Template in Builder
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {/* TAB 3: FORM BUILDER / CREATE FORM (In-Tab Workspace, Not a Popup Modal) */}
      {isOperator && activeTab === 'builder' && (
        <div className="space-y-6">
          {/* Builder Details Header Card */}
          <div className="rounded-[13px] border border-[var(--line)] bg-white p-6 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--line)] pb-4">
              <div>
                <button
                  type="button"
                  onClick={cancelBuilder}
                  className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)] hover:text-[var(--navy)]"
                >
                  ← Back to active forms
                </button>
                <h2 className="mt-1 text-2xl font-bold text-[var(--navy)]">
                  {editingFormId ? 'Edit Form' : 'Form Builder / Create Form'}
                </h2>
                <p className="mt-1 text-sm text-[var(--slate)]">
                  Design forms for parents with structured field types, quick presets, and real-time live preview.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={cancelBuilder}>
                  Cancel
                </Button>
                <Button onClick={saveBuilderForm} disabled={saving} className="gap-2">
                  <Check className="h-4 w-4" />
                  {saving
                    ? 'Saving...'
                    : editingFormId
                      ? 'Update form'
                      : 'Save & publish form'}
                </Button>
              </div>
            </div>

            {/* Quick Starter Templates Bar inside Builder */}
            {!editingFormId && (
              <div className="rounded-lg bg-[var(--bg)] p-3.5 border border-[var(--line)]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
                      Start from a template:
                    </span>
                    <p className="text-xs text-[var(--slate)]">
                      Pre-populate this builder with standard microschool paperwork
                    </p>
                  </div>
                  <select
                    aria-label="Start from a template"
                    value=""
                    onChange={(e) => {
                      const tpl = ALL_FORM_TEMPLATES.find((t) => t.id === e.target.value);
                      if (tpl) applyTemplateToBuilder(tpl);
                    }}
                    className="rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-[var(--navy)] shadow-sm hover:border-[var(--forest)] focus:border-[var(--forest)] focus:outline-none focus:ring-1 focus:ring-[var(--forest)] min-w-[280px]"
                  >
                    <option value="" disabled>
                      Choose a template to pre-populate…
                    </option>
                    {ALL_FORM_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.id === 'missing-information'
                          ? 'Missing Information Request (Smart Paperwork Audit)'
                          : tpl.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Target Learner / Family Selector for Missing Information Request */}
            {!editingFormId &&
              (isMissingInfoTemplate || builderTitle.toLowerCase().includes('missing')) && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-amber-900">
                        Target Learner / Family
                      </label>
                      <p className="text-xs text-amber-700">
                        Select a learner to dynamically audit their records and adapt this form with only their missing fields.
                      </p>
                    </div>
                    <select
                      value={selectedMissingInfoStudentId}
                      onChange={(e) => handleSelectMissingInfoStudent(e.target.value)}
                      className="rounded-md border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium text-[var(--navy)] shadow-sm focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    >
                      <option value="">All Students / Generic (Audit All Paperwork Fields)</option>
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.first_name} {s.last_name} {s.grade_level ? `(${s.grade_level})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedMissingInfoStudent && (
                    <div className="border-t border-amber-200/80 pt-3">
                      <p className="text-xs font-semibold text-amber-900 mb-2">
                        🎯 Missing Information Detected for {selectedMissingInfoStudent.first_name}{' '}
                        {selectedMissingInfoStudent.last_name} ({detectedMissingFields.length}{' '}
                        {detectedMissingFields.length === 1 ? 'field' : 'fields'}):
                      </p>
                      {detectedMissingFields.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {detectedMissingFields.map((f) => (
                            <span
                              key={f.key}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-xs font-medium text-amber-800"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              {f.label}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-emerald-700 font-medium">
                          ✅ All audited records are already on file for this student! You can still request verification if needed.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

            {/* Form Title & Description & Status */}
            <div className="grid gap-5 sm:grid-cols-3">
              <div className="sm:col-span-2 space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-[var(--navy)]">
                    Form Title <span className="text-red-500">*</span>
                  </label>
                  <Input
                    value={builderTitle}
                    onChange={(e) => setBuilderTitle(e.target.value)}
                    placeholder="e.g. Walking & Community Field Trip Liability Waiver"
                    className="font-medium text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-[var(--navy)]">
                    Description & Instructions
                  </label>
                  <Textarea
                    value={builderDescription}
                    onChange={(e) => setBuilderDescription(e.target.value)}
                    placeholder="Tell families why this form is required and how it will be kept on file."
                    rows={2}
                  />
                </div>
              </div>

              <div className="space-y-4 rounded-lg bg-[var(--bg)] p-4 border border-[var(--line)]">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-[var(--navy)]">
                    Form Status
                  </label>
                  <Select
                    value={builderStatus}
                    onValueChange={(val) =>
                      setBuilderStatus(val as 'draft' | 'published')
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="published">Publish to parents</SelectItem>
                      <SelectItem value="draft">Save as draft (hidden)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="mt-1.5 text-xs text-[var(--slate)]">
                    {builderStatus === 'published'
                      ? 'Visible to parents in their family paperwork portal.'
                      : 'Saved in draft mode. Only operators can see it.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--line)] text-xs text-[var(--slate)]">
                  <p className="font-semibold text-[var(--navy)]">Audience</p>
                  <p className="mt-0.5">Enrolled microschool families</p>
                </div>
              </div>
            </div>
          </div>

          {/* Structured Field Builder Workspace with Side-by-Side Live Parent Preview */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[var(--navy)]">
                  Form Fields ({builderFields.length})
                </h3>
                <p className="text-xs text-[var(--slate)]">
                  Configure fields, input types, and required validation. Preview updates automatically.
                </p>
              </div>
              <Button
                type="button"
                onClick={addNewField}
                variant="outline"
                size="sm"
                className="gap-1.5 self-start sm:self-auto border-[var(--navy)] text-[var(--navy)] hover:bg-[var(--bg-soft)]"
              >
                <Plus className="h-4 w-4" /> Add custom field
              </Button>
            </div>

            {/* 1-Click Quick Preset Chips */}
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[var(--bg-soft)] p-3 border border-[var(--line)]">
              <span className="text-xs font-semibold text-[var(--slate)] uppercase tracking-wider">
                Quick Presets:
              </span>
              {PRESET_CHIPS.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => addPresetField(chip.field)}
                  className="rounded-full bg-white px-3 py-1 text-xs font-medium text-[var(--navy)] border border-[var(--line)] hover:border-[var(--emerald)] hover:text-[var(--emerald-dark)] transition-colors shadow-2xs"
                >
                  {chip.name}
                </button>
              ))}
            </div>

            {/* Split View: Left = Field Configuration Cards, Right = Live Parent Preview */}
            <div className="grid gap-6 xl:grid-cols-12 items-start">
              {/* Left Column: Form Field Builder Cards (7 cols) */}
              <div className="xl:col-span-7 space-y-4">
                {builderFields.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center p-8 text-center">
                      <p className="font-semibold text-[var(--navy)]">
                        No fields added yet
                      </p>
                      <p className="mt-1 text-xs text-[var(--slate)] max-w-sm">
                        Click &ldquo;+ Add custom field&rdquo; or click one of the quick presets above to add questions to this form.
                      </p>
                      <Button onClick={addNewField} size="sm" className="mt-4 gap-1.5">
                        <Plus className="h-4 w-4" /> Add first field
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {builderFields.map((field, idx) => (
                      <div
                        key={field.id}
                        className="group relative rounded-[13px] border border-[var(--line)] bg-white p-5 shadow-xs transition-all hover:border-[var(--slate-light)]"
                      >
                        {/* Header Row: Field Index, Type Badge, Reorder / Delete Controls */}
                        <div className="mb-4 flex items-center justify-between border-b border-[var(--line)] pb-3">
                          <div className="flex items-center gap-2">
                            <span className="rounded-md bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-bold text-[var(--navy)]">
                              Field {idx + 1}
                            </span>
                            <span className="text-xs font-semibold text-[var(--slate)]">
                              {FIELD_TYPE_LABELS[field.type] || field.type}
                            </span>
                            {field.required ? (
                              <span className="rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                                Required
                              </span>
                            ) : (
                              <span className="rounded-full bg-[var(--bg-soft)] border border-[var(--line)] px-2 py-0.5 text-[10px] font-medium text-[var(--slate)]">
                                Optional
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-[var(--slate)] hover:text-[var(--navy)]"
                              disabled={idx === 0}
                              onClick={() => moveField(idx, -1)}
                              title="Move field up"
                            >
                              <ChevronUp className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-[var(--slate)] hover:text-[var(--navy)]"
                              disabled={idx === builderFields.length - 1}
                              onClick={() => moveField(idx, 1)}
                              title="Move field down"
                            >
                              <ChevronDown className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-red-500 hover:bg-red-50 hover:text-red-700"
                              onClick={() => removeField(field.id)}
                              title="Delete field"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        {/* Field Configuration Inputs */}
                        <div className="grid gap-4 sm:grid-cols-12 items-start">
                          {/* Field Label */}
                          <div className="sm:col-span-6">
                            <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                              Field Label <span className="text-red-500">*</span>
                            </label>
                            <Input
                              value={field.label}
                              onChange={(e) =>
                                updateField(field.id, { label: e.target.value })
                              }
                              placeholder="e.g. Student full name, Medical notes"
                            />
                          </div>

                          {/* Field Type Select */}
                          <div className="sm:col-span-3">
                            <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                              Field Type
                            </label>
                            <Select
                              value={field.type}
                              onValueChange={(val) =>
                                updateField(field.id, {
                                  type: val as FormFieldType,
                                  options:
                                    val === 'select'
                                      ? field.options || ['Option 1', 'Option 2']
                                      : undefined,
                                })
                              }
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="text">Text</SelectItem>
                                <SelectItem value="textarea">Long Text / Notes</SelectItem>
                                <SelectItem value="signature">Signature</SelectItem>
                                <SelectItem value="checkbox">Yes/No Checkbox</SelectItem>
                                <SelectItem value="date">Date</SelectItem>
                                <SelectItem value="file">File Upload</SelectItem>
                                <SelectItem value="select">
                                  Multiple Choice / Dropdown
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Required Toggle */}
                          <div className="sm:col-span-3">
                            <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                              Required Toggle
                            </label>
                            <div className="flex items-center gap-2 pt-2">
                              <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--navy)]">
                                <input
                                  type="checkbox"
                                  checked={field.required}
                                  onChange={(e) =>
                                    updateField(field.id, {
                                      required: e.target.checked,
                                    })
                                  }
                                  className="h-4 w-4 rounded border-[var(--line)] text-[var(--emerald)] focus:ring-[var(--emerald)]"
                                />
                                <span className="text-xs font-medium">
                                  {field.required ? 'Required answer' : 'Optional answer'}
                                </span>
                              </label>
                            </div>
                          </div>

                          {/* Select Options Editor (if type === 'select') */}
                          {field.type === 'select' && (
                            <div className="sm:col-span-12 rounded-lg bg-[var(--bg)] p-3.5 border border-[var(--line)] space-y-2">
                              <label className="block text-xs font-semibold text-[var(--navy)]">
                                Multiple Choice Choices (comma-separated)
                              </label>
                              <Input
                                value={(field.options || []).join(', ')}
                                onChange={(e) =>
                                  updateField(field.id, {
                                    options: e.target.value
                                      .split(',')
                                      .map((opt) => opt.trim())
                                      .filter(Boolean),
                                  })
                                }
                                placeholder="e.g. Yes, No, Needs review"
                                className="text-xs"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Bottom Add Field & Save Bar */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-[var(--line)]">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={addNewField}
                    className="gap-2 w-full sm:w-auto"
                  >
                    <Plus className="h-4 w-4" /> Add another field
                  </Button>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    <Button variant="outline" onClick={cancelBuilder}>
                      Cancel
                    </Button>
                    <Button onClick={saveBuilderForm} disabled={saving} className="gap-2">
                      <Check className="h-4 w-4" />
                      {saving
                        ? 'Saving...'
                        : editingFormId
                          ? 'Update form'
                          : 'Save & publish form'}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Right Column: Live Parent Preview (5 cols) */}
              <div className="xl:col-span-5 sticky top-6">
                <div className="rounded-[13px] border border-[var(--line)] bg-[var(--bg)] shadow-sm overflow-hidden">
                  {/* Live Preview Header */}
                  <div className="border-b border-[var(--line)] bg-white px-5 py-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Eye className="h-4 w-4 text-[var(--emerald)]" />
                      <span className="text-xs font-bold uppercase tracking-wider text-[var(--navy)]">
                        Live Parent Preview
                      </span>
                    </div>
                    <span className="flex items-center gap-1.5 rounded-full bg-[var(--emerald-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--emerald-dark)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--emerald)] animate-pulse" />
                      Updates Live
                    </span>
                  </div>

                  {/* Simulated Parent Form View */}
                  <div className="p-5 space-y-5 bg-white max-h-[75vh] overflow-y-auto">
                    <div>
                      <h4 className="text-lg font-bold text-[var(--navy)]">
                        {builderTitle.trim() || 'Untitled Form'}
                      </h4>
                      <p className="mt-1 text-xs text-[var(--slate)]">
                        {builderDescription.trim() || 'No instructions provided yet.'}
                      </p>
                      <div className="mt-2 text-[11px] text-[var(--slate)]">
                        Fields marked with <span className="text-red-500 font-bold">*</span> are required.
                      </div>
                    </div>

                    <div className="border-t border-[var(--line)] pt-4 space-y-4">
                      {builderFields.length === 0 ? (
                        <p className="text-center py-8 text-xs italic text-[var(--slate)]">
                          Add fields on the left to see the live parent preview here.
                        </p>
                      ) : (
                        builderFields.map((f, i) => (
                          <div key={f.id || i} className="space-y-1.5">
                            <label className="block text-xs font-medium text-[var(--navy)]">
                              {f.label || `(Field ${i + 1} prompt missing)`}
                              {f.required && <span className="ml-1 text-red-500">*</span>}
                            </label>

                            {f.type === 'textarea' ? (
                              <Textarea
                                disabled
                                placeholder="Type your response here..."
                                rows={2}
                                className="text-xs resize-none bg-stone-50 cursor-not-allowed"
                              />
                            ) : f.type === 'date' ? (
                              <Input
                                type="date"
                                disabled
                                className="text-xs bg-stone-50 cursor-not-allowed"
                              />
                            ) : f.type === 'signature' ? (
                              <div className="rounded-md border border-[var(--line)] bg-stone-50 p-3 space-y-1">
                                <div className="border-b border-stone-300 py-1 font-serif italic text-xs text-stone-400">
                                  Parent / Guardian Full Legal Signature
                                </div>
                                <p className="text-[10px] text-[var(--slate)]">
                                  Typing full legal name acts as digital signature
                                </p>
                              </div>
                            ) : f.type === 'checkbox' ? (
                              <label className="flex items-center gap-2 pt-1 text-xs text-[var(--navy)]">
                                <input
                                  type="checkbox"
                                  disabled
                                  className="h-4 w-4 rounded border-stone-300 text-[var(--emerald)]"
                                />
                                <span>I confirm and acknowledge this requirement</span>
                              </label>
                            ) : f.type === 'file' ? (
                              <div className="rounded-lg border-2 border-dashed border-[var(--line)] bg-stone-50 p-3 text-center space-y-1">
                                <Upload className="mx-auto h-4 w-4 text-[var(--slate)]" />
                                <p className="text-xs text-[var(--navy)] font-medium">
                                  Upload attachment
                                </p>
                                <p className="text-[10px] text-[var(--slate)]">
                                  PDF, DOC, PNG, or JPG up to 10MB
                                </p>
                              </div>
                            ) : f.type === 'select' ? (
                              <Select disabled>
                                <SelectTrigger className="text-xs bg-stone-50">
                                  <SelectValue
                                    placeholder={
                                      f.options && f.options.length > 0
                                        ? `Select an option (${f.options.length} choices)`
                                        : 'Choose an option...'
                                    }
                                  />
                                </SelectTrigger>
                              </Select>
                            ) : (
                              <Input
                                disabled
                                placeholder="Type your answer..."
                                className="text-xs bg-stone-50 cursor-not-allowed"
                              />
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    <div className="pt-3 border-t border-[var(--line)]">
                      <Button disabled className="w-full text-xs">
                        Submit form
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* View Responses Modal */}
      <Dialog
        open={Boolean(viewing)}
        onOpenChange={(next) => !next && setViewing(null)}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{viewing?.title}</DialogTitle>
            <DialogDescription>
              {viewing?.form_responses?.length ?? 0} response
              {viewing?.form_responses?.length === 1 ? '' : 's'}
              {viewing && !isInquiryForm(viewing) && (viewing.pending_families?.length ?? 0) > 0 &&
                ` · ${viewing.pending_families?.length} waiting`}
            </DialogDescription>
          </DialogHeader>
          {viewing && (
            <div className="space-y-4">
              {(viewing.form_responses || []).length === 0 && (
                <p className="rounded-lg bg-[var(--bg)] px-4 py-3 text-sm text-[var(--slate)]">
                  No one has answered yet.
                </p>
              )}
              {(viewing.form_responses || []).map((response) => (
                <div
                  key={response.id}
                  className="rounded-[13px] border border-[var(--line)] p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-[var(--navy)]">
                      {response.responder_name || response.parent_email}
                    </p>
                    <p className="text-xs text-[var(--slate)]">
                      Submitted{' '}
                      {new Date(response.submitted_at).toLocaleDateString()}
                    </p>
                  </div>
                  <dl className="mt-3 space-y-2">
                    {getFormFields(viewing).map((field) => (
                      <div key={field}>
                        <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--slate)]">
                          {field}
                        </dt>
                        <dd className="whitespace-pre-line text-sm text-[var(--navy)]">
                          {response.answers?.[field] || '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
              {(viewing.pending_families?.length ?? 0) > 0 && (
                <div>
                  <p className="mb-1 text-sm font-semibold text-[var(--navy)]">
                    Not answered yet
                  </p>
                  <p className="text-sm text-[var(--slate)]">
                    {viewing.pending_families?.join(', ')}
                  </p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Import Template Dialog */}
      {isOperator && (
        <Dialog open={importTemplateOpen} onOpenChange={setImportTemplateOpen}>
          <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl font-bold text-[var(--navy)]">
                <LayoutTemplate className="h-5 w-5 text-[var(--emerald)]" />
                Import form template
              </DialogTitle>
              <DialogDescription>
                Choose from standardized microschool templates or public inquiry forms to launch in the builder.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2 sm:grid-cols-2">
              {ALL_FORM_TEMPLATES.map((template) => {
                const isEoi = template.id === 'expression-of-interest'
                return (
                  <div
                    key={template.id}
                    className="flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 transition-all hover:border-[var(--emerald)] hover:shadow-sm"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <Badge variant="secondary" className="uppercase text-[10px] tracking-wider">
                          {template.category}
                        </Badge>
                        <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--slate)]">
                          {template.fields.length} fields
                        </span>
                      </div>
                      <h4 className="mt-2 text-base font-bold text-[var(--navy)]">
                        {template.title}
                      </h4>
                      <p className="mt-1 text-xs text-[var(--slate)]">
                        {template.description}
                      </p>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
                      <Button
                        size="sm"
                        onClick={() => {
                          applyTemplateToBuilder(template)
                          setImportTemplateOpen(false)
                        }}
                        className="gap-1.5 text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" /> Use in Builder
                      </Button>
                      {isEoi && showEoi && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setImportTemplateOpen(false)
                            setEoiOpen(true)
                          }}
                          className="gap-1.5 text-xs"
                        >
                          <Copy className="h-4 w-4" /> Clone as Expression of Interest
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Expression of Interest Dialog */}
      {showEoi && (
        <Dialog open={eoiOpen} onOpenChange={setEoiOpen}>
          <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Expression of Interest form</DialogTitle>
              <DialogDescription>
                A stripped-down public inquiry form that captures a lead without the family creating an account.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-5">
              <div>
                <p className="mb-2 text-sm font-medium text-[var(--navy)]">
                  What families are asked
                </p>
                <div className="flex flex-wrap gap-2">
                  {EOI_CORE_FIELDS.map((field) => (
                    <Badge key={field} variant="outline">
                      {field}
                    </Badge>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-[var(--navy)]">
                  Shareable link
                </p>
                <p className="mb-2 text-sm text-[var(--slate)]">
                  Share this public link anywhere families can click it.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    readOnly
                    value={eoiLink}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <Button
                    type="button"
                    onClick={copyEoiLink}
                    className="gap-1.5 whitespace-nowrap"
                    disabled={!eoiLink}
                  >
                    {eoiCopied ? (
                      <Check className="h-4 w-4" aria-hidden />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden />
                    )}
                    {eoiCopied ? 'Copied' : 'Copy link'}
                  </Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
