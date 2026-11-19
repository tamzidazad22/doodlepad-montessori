'use client'

import { useEffect, useMemo, useState } from 'react'
import { Bell, Check, Copy, FileText, Plus, Trash2 } from 'lucide-react'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { UserRole } from '@/lib/auth/roles'
import { getFormFields, type SchoolForm } from '@/lib/forms'
import { STARTER_FORM_TEMPLATES, type StarterFormTemplate } from '@/lib/form-templates'
import { EOI_CORE_FIELDS } from '@/lib/enrolment'

const TEMPLATE_CATEGORY_LABELS: Record<StarterFormTemplate['category'], string> = {
  health: 'Health & safety',
  liability: 'Liability waiver',
  consent: 'Media consent',
  billing: 'Billing / voucher',
}

type FormsClientProps = {
  viewerRole: UserRole
  initialForms: SchoolForm[]
  eoiToken?: string | null
}

export default function FormsClient({ viewerRole, initialForms, eoiToken }: FormsClientProps) {
  const [forms, setForms] = useState(initialForms)
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [fieldsText, setFieldsText] = useState('Student name\nEmergency contact\nSignature')
  const [status, setStatus] = useState<'draft' | 'published'>('published')
  const [activeAnswers, setActiveAnswers] = useState<Record<string, Record<string, string>>>({})
  const [viewing, setViewing] = useState<SchoolForm | null>(null)
  const [templatePreview, setTemplatePreview] = useState<StarterFormTemplate | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [remindingId, setRemindingId] = useState<string | null>(null)
  const [reminders, setReminders] = useState<Record<string, { tone: 'ok' | 'error'; text: string }>>({})
  const [eoiOpen, setEoiOpen] = useState(false)
  const [origin, setOrigin] = useState('')
  const [eoiCopied, setEoiCopied] = useState(false)
  const isOperator = viewerRole === 'operator'
  const showEoi = isOperator && Boolean(eoiToken)

  useEffect(() => {
    if (typeof window !== 'undefined') setOrigin(window.location.origin)
  }, [])

  const eoiLink = origin && eoiToken ? `${origin}/enrol/${eoiToken}?mode=eoi` : ''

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
        [form.id]: { tone: 'error', text: err instanceof Error ? err.message : 'Could not send the reminder.' },
      }))
    } finally {
      setRemindingId(null)
    }
  }

  const prefillTemplate = (template: StarterFormTemplate) => {
    setTitle(template.title)
    setDescription(template.description)
    setFieldsText(template.fields.join('\n'))
    setStatus('published')
    setError('')
    setTemplatePreview(null)
  }

  const orderedForms = useMemo(() => {
    const needsResponse = (form: SchoolForm) =>
      form.status === 'published' && (isOperator
        ? (form.pending_families?.length ?? 0) > 0
        : !(form.form_responses?.length ?? 0))
    return [...forms].sort((a, b) => Number(needsResponse(b)) - Number(needsResponse(a)))
  }, [forms, isOperator])

  const refreshForms = async () => {
    const res = await fetch('/api/forms')
    const data = await res.json()
    if (res.ok) setForms(data.forms || [])
  }

  const createForm = async () => {
    setSaving(true)
    setError('')

    const res = await fetch('/api/forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description,
        status,
        audience: 'parents',
        fields: fieldsText.split('\n'),
      }),
    })
    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Could not create form.')
      setSaving(false)
      return
    }

    setForms((current) => [data.form, ...current])
    setTitle('')
    setDescription('')
    setFieldsText('Student name\nEmergency contact\nSignature')
    setStatus('published')
    setOpen(false)
    setTemplatePreview(null)
    setSaving(false)
    await refreshForms().catch(() => undefined)
  }

  const deleteForm = async (id: string) => {
    const res = await fetch(`/api/forms?id=${id}`, { method: 'DELETE' })
    if (res.ok) setForms((current) => current.filter((form) => form.id !== id))
  }

  const submitForm = async (form: SchoolForm) => {
    setSaving(true)
    setError('')

    const fields = getFormFields(form)
    const answers = activeAnswers[form.id] || {}
    const missingField = fields.find((field) => !answers[field]?.trim())

    if (missingField) {
      setError(`Please complete "${missingField}" before submitting.`)
      setSaving(false)
      return
    }

    const res = await fetch('/api/forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formId: form.id, answers }),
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

  return (
    <div className="p-8">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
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
            {showEoi && (
              <Button variant="outline" onClick={() => setEoiOpen(true)} className="gap-2">
                <Copy className="h-4 w-4" /> Clone as Expression of Interest
              </Button>
            )}
            <Button onClick={() => setOpen(true)} className="gap-2">
              <Plus className="h-4 w-4" /> New form
            </Button>
          </div>
        )}
      </div>

      {error && <div className="mb-4 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}

      <div className="space-y-4">
        {forms.length === 0 ? (
          <Card>
            <CardContent className="flex min-h-[280px] flex-col items-center justify-center p-8 text-center">
              <FileText className="h-12 w-12 text-[var(--slate-light)]" />
              <h2 className="mt-4 text-xl font-bold text-[var(--navy)]">No forms yet</h2>
              <p className="mt-2 max-w-md text-[var(--slate)]">
                {isOperator ? 'Create the first parent form when your school needs a signed acknowledgement or updated family details.' : 'Your school has not shared any forms yet.'}
              </p>
              {isOperator && <Button onClick={() => setOpen(true)} className="mt-5 gap-2"><Plus className="h-4 w-4" /> Create form</Button>}
            </CardContent>
          </Card>
        ) : orderedForms.map((form) => {
          const fields = getFormFields(form)
          const responses = form.form_responses || []
          const completed = responses.length > 0
          const waiting = form.pending_families?.length ?? 0

          return (
            <Card key={form.id}>
              <CardContent className="p-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-[var(--navy)]">{form.title}</h2>
                      <Badge variant={form.status === 'published' ? 'success' : 'secondary'}>{form.status}</Badge>
                      {isOperator && form.status === 'published' && waiting > 0 && (
                        <span className="text-sm font-semibold text-[var(--navy)]">{waiting} awaiting response</span>
                      )}
                      {!isOperator && completed && <Badge variant="success">Completed</Badge>}
                    </div>
                    {form.description && <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--slate)]">{form.description}</p>}
                    {isOperator && <p className="mt-2 text-sm text-[var(--slate)]">{responses.length} response{responses.length === 1 ? '' : 's'}</p>}
                  </div>
                  {isOperator && (
                    <Button variant="outline" size="sm" onClick={() => deleteForm(form.id)} className="gap-2">
                      <Trash2 className="h-4 w-4" /> Delete
                    </Button>
                  )}
                </div>

                {isOperator ? (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {fields.map((field) => <Badge key={field} variant="outline">{field}</Badge>)}
                    </div>
                    {form.status === 'published' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setViewing(form)}>
                          View responses
                          {(form.pending_families?.length ?? 0) > 0 && ` · ${form.pending_families?.length} waiting`}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1.5"
                          disabled={remindingId === form.id || (form.pending_families?.length ?? 0) === 0}
                          onClick={() => remindFamilies(form)}
                        >
                          <Bell className="h-4 w-4" />
                          {remindingId === form.id ? 'Sending…' : 'Remind families'}
                        </Button>
                      </div>
                    )}
                    {reminders[form.id] && (
                      <p
                        role="status"
                        className={`text-sm font-medium ${
                          reminders[form.id].tone === 'error' ? 'text-red-600' : 'text-[var(--emerald-dark)]'
                        }`}
                      >
                        {reminders[form.id].text}
                      </p>
                    )}
                  </div>
                ) : completed ? (
                  <div className="mt-5 rounded-[10px] bg-[var(--emerald-tint)] p-4 text-sm text-[var(--emerald-dark)]">
                    <p className="font-semibold">
                      Submitted{responses[0] ? ` on ${new Date(responses[0].submitted_at).toLocaleDateString()}` : ''}. Your school can see your answers.
                    </p>
                    <dl className="mt-3 space-y-2 text-[var(--navy)]">
                      {fields.map((field) => (
                        <div key={field}>
                          <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--slate)]">{field}</dt>
                          <dd className="whitespace-pre-line">{responses[0]?.answers?.[field] || '—'}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : (
                  <div className="mt-5 space-y-4">
                    {fields.map((field) => (
                      <div key={field}>
                        <label className="mb-1 block text-sm font-medium text-[var(--navy)]">{field}</label>
                        <Textarea
                          value={activeAnswers[form.id]?.[field] || ''}
                          onChange={(e) => updateAnswer(form.id, field, e.target.value)}
                          placeholder="Type your answer..."
                        />
                      </div>
                    ))}
                    <Button onClick={() => submitForm(form)} disabled={saving}>Submit form</Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      <Dialog open={Boolean(viewing)} onOpenChange={(next) => !next && setViewing(null)}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{viewing?.title}</DialogTitle>
            <DialogDescription>
              {viewing?.form_responses?.length ?? 0} response{viewing?.form_responses?.length === 1 ? '' : 's'}
              {(viewing?.pending_families?.length ?? 0) > 0 && ` · ${viewing?.pending_families?.length} waiting`}
            </DialogDescription>
          </DialogHeader>
          {viewing && (
            <div className="space-y-4">
              {(viewing.form_responses || []).length === 0 && (
                <p className="rounded-lg bg-[var(--bg)] px-4 py-3 text-sm text-[var(--slate)]">No one has answered yet.</p>
              )}
              {(viewing.form_responses || []).map((response) => (
                <div key={response.id} className="rounded-[13px] border border-[var(--line)] p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-[var(--navy)]">{response.responder_name || response.parent_email}</p>
                    <p className="text-xs text-[var(--slate)]">Submitted {new Date(response.submitted_at).toLocaleDateString()}</p>
                  </div>
                  <dl className="mt-3 space-y-2">
                    {getFormFields(viewing).map((field) => (
                      <div key={field}>
                        <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--slate)]">{field}</dt>
                        <dd className="whitespace-pre-line text-sm text-[var(--navy)]">{response.answers?.[field] || '—'}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
              {(viewing.pending_families?.length ?? 0) > 0 && (
                <div>
                  <p className="mb-1 text-sm font-semibold text-[var(--navy)]">Not answered yet</p>
                  <p className="text-sm text-[var(--slate)]">{viewing.pending_families?.join(', ')}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={(next) => {
        if (!next) setTemplatePreview(null)
        setOpen(next)
      }}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create parent form</DialogTitle>
            <DialogDescription>Use one field per line. Parents will see each line as a required answer.</DialogDescription>
          </DialogHeader>
          <details className="mb-4 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2">
            <summary className="cursor-pointer text-sm font-semibold text-[var(--navy)]">Browse starter templates</summary>
            <ul className="mt-2 divide-y divide-[var(--line)]">
              {STARTER_FORM_TEMPLATES.map((template) => (
                <li key={template.id} className="py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm">
                      <p className="font-semibold text-[var(--navy)]">{template.title}</p>
                      <p className="text-xs text-[var(--slate)]">{TEMPLATE_CATEGORY_LABELS[template.category]}</p>
                    </div>
                    <Button type="button" variant="outline" size="sm" aria-expanded={templatePreview?.id === template.id}
                      aria-label={`Preview ${template.title}`}
                      onClick={() => setTemplatePreview((preview) => preview?.id === template.id ? null : template)}>
                      {templatePreview?.id === template.id ? 'Hide preview' : 'Preview'}
                    </Button>
                  </div>
                  {templatePreview?.id === template.id && (
                    <div className="mt-2 space-y-2 text-sm text-[var(--slate)]">
                      <p>{template.description}</p>
                      <ul className="list-disc pl-5">
                        {template.fields.map((field) => <li key={field}>{field}</li>)}
                      </ul>
                      <Button type="button" size="sm" onClick={() => prefillTemplate(template)}>Use this template</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </details>
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-[var(--navy)]">Title *</label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Enrollment update form" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[var(--navy)]">Description</label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Tell families what this form is for." />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[var(--navy)]">Fields</label>
              <Textarea className="min-h-[150px]" value={fieldsText} onChange={(e) => setFieldsText(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[var(--navy)]">Status</label>
              <Select value={status} onValueChange={(value) => setStatus(value as 'draft' | 'published')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="published">Publish to parents</SelectItem>
                  <SelectItem value="draft">Save as draft</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => { setTemplatePreview(null); setOpen(false) }}>Cancel</Button>
              <Button onClick={createForm} disabled={saving}>{saving ? 'Creating...' : 'Create form'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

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
                <p className="mb-2 text-sm font-medium text-[var(--navy)]">What families are asked</p>
                <div className="flex flex-wrap gap-2">
                  {EOI_CORE_FIELDS.map((field) => <Badge key={field} variant="outline">{field}</Badge>)}
                </div>
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-[var(--navy)]">Shareable link</p>
                <p className="mb-2 text-sm text-[var(--slate)]">Share this public link anywhere families can click it.</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input readOnly value={eoiLink} onFocus={(e) => e.currentTarget.select()} />
                  <Button type="button" onClick={copyEoiLink} className="gap-1.5 whitespace-nowrap" disabled={!eoiLink}>
                    {eoiCopied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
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
