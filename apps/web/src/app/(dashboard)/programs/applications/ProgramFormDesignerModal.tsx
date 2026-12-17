import { useEffect, useState, type FormEvent, type ReactElement } from 'react'
import Link from 'next/link'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import * as Tabs from '@radix-ui/react-tabs'
import { Info, LockKeyhole, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogOverlay, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { DEFAULT_PROGRAM_FORM_CONFIG, type ProgramFormConfig } from '@/lib/program-form-builder'

type ConfigSection = Exclude<keyof ProgramFormConfig, 'custom_questions'>
type CustomQuestion = ProgramFormConfig['custom_questions'][number]
type DesignerTab = 'questions' | 'deposit'

const questionTypes: { value: CustomQuestion['type']; label: string }[] = [
  { value: 'text', label: 'Short answer' },
  { value: 'textarea', label: 'Long answer' },
  { value: 'select', label: 'Dropdown' },
  { value: 'checkbox', label: 'Checkbox' },
]

const triggerClass = 'rounded-[7px] px-3 py-2 text-left text-sm font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600 data-[state=active]:bg-emerald-50 data-[state=active]:text-emerald-800'
const sectionClass = 'space-y-2 rounded-[13px] border border-slate-200 p-4'
const labelClass = 'block space-y-1.5 text-sm font-medium text-slate-700'

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5 text-sm text-slate-700">
      {label}
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span
        aria-hidden="true"
        className="relative h-5 w-9 shrink-0 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:bg-emerald-600 peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-600 peer-disabled:opacity-50"
      />
    </label>
  )
}

interface FormDesignerProps {
  programId: string
  programName: string
  trigger: ReactElement
}

export default function ProgramFormDesignerModal({ programId, programName, trigger }: FormDesignerProps) {
  const [open, setOpen] = useState(false)

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      {open && (
        <FormDesignerDialog programId={programId} programName={programName} onSaved={() => setOpen(false)} />
      )}
    </DialogPrimitive.Root>
  )
}

function FormDesignerDialog({ programId, programName, onSaved }: Omit<FormDesignerProps, 'trigger'> & {
  onSaved: () => void
}) {
  const [config, setConfig] = useState<ProgramFormConfig | null>(null)
  const [depositAmount, setDepositAmount] = useState('')
  const [activeTab, setActiveTab] = useState<DesignerTab>('questions')
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const endpoint = `/api/programs/${encodeURIComponent(programId)}/form-config`

  useEffect(() => {
    const controller = new AbortController()

    async function loadConfig() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal, cache: 'no-store' })
        if (!response.ok) {
          if (controller.signal.aborted) return
          setConfig(DEFAULT_PROGRAM_FORM_CONFIG)
          setDepositAmount(DEFAULT_PROGRAM_FORM_CONFIG.deposit.amount ? String(DEFAULT_PROGRAM_FORM_CONFIG.deposit.amount) : '')
          return
        }
        const result = await response.json()
        if (controller.signal.aborted) return
        const current = result?.form_config ?? DEFAULT_PROGRAM_FORM_CONFIG
        setConfig(current)
        setDepositAmount(current.deposit.amount ? String(current.deposit.amount) : '')
      } catch {
        if (controller.signal.aborted) return
        setConfig(DEFAULT_PROGRAM_FORM_CONFIG)
        setDepositAmount(DEFAULT_PROGRAM_FORM_CONFIG.deposit.amount ? String(DEFAULT_PROGRAM_FORM_CONFIG.deposit.amount) : '')
      }
    }

    void loadConfig()
    return () => controller.abort()
  }, [endpoint, loadAttempt])

  function updateSection<Section extends ConfigSection>(section: Section, patch: Partial<ProgramFormConfig[Section]>) {
    setConfig((current) => current && { ...current, [section]: { ...current[section], ...patch } })
  }

  function updateQuestion(id: string, patch: Partial<CustomQuestion>) {
    setConfig((current) => current && {
      ...current,
      custom_questions: current.custom_questions.map((question) => question.id === id ? { ...question, ...patch } : question),
    })
  }

  function addQuestion() {
    const question: CustomQuestion = { id: crypto.randomUUID(), label: '', type: 'text', required: false }
    setConfig((current) => current && { ...current, custom_questions: [...current.custom_questions, question] })
  }

  function removeQuestion(id: string) {
    setConfig((current) => current && {
      ...current,
      custom_questions: current.custom_questions.filter((question) => question.id !== id),
    })
  }

  async function saveConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!config || saving) return
    setSaveError('')

    const customQuestions = config.custom_questions.map((question) => ({
      ...question,
      label: question.label.trim(),
      options: question.type === 'select'
        ? [...new Set(question.options?.map((option) => option.trim()).filter(Boolean))]
        : undefined,
    }))
    if (customQuestions.some((question) => !question.label || (question.type === 'select' && !question.options?.length))) {
      setActiveTab('questions')
      setSaveError('Enter a label for each custom question and at least one option for each dropdown.')
      return
    }

    const amount = Number(depositAmount)
    const validAmount = Number.isInteger(amount) && amount > 0 && amount <= 2147483647
    if (config.deposit.enabled && !validAmount) {
      setActiveTab('deposit')
      setSaveError('Enter a positive whole-dollar deposit amount up to $2,147,483,647.')
      return
    }

    setSaving(true)
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          form_config: {
            ...config,
            custom_questions: customQuestions,
            deposit: { ...config.deposit, amount: validAmount ? amount : config.deposit.amount },
          },
        }),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        setSaveError(result?.error || 'Could not save the application form. Try again.')
        return
      }
      onSaved()
    } catch {
      setSaveError('Could not save the application form. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        className="fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[13px] border border-slate-200 bg-white shadow-xl outline-none"
        onEscapeKeyDown={(event) => { if (saving) event.preventDefault() }}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <header className="relative px-5 pb-4 pt-5 sm:px-6">
          <DialogTitle className="pr-9 text-xl font-bold text-[var(--navy)]">Design application form</DialogTitle>
          <DialogDescription className="mt-1 pr-9 text-sm text-slate-600">{programName}</DialogDescription>
          <DialogPrimitive.Close
            type="button"
            aria-label="Close form designer"
            disabled={saving}
            className="absolute right-4 top-4 rounded-[7px] p-2 text-slate-500 hover:bg-slate-100 hover:text-[var(--navy)] focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-50"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </DialogPrimitive.Close>
        </header>

        <form onSubmit={saveConfig} className="flex min-h-0 flex-col" noValidate>
          {config ? (
            <Tabs.Root value={activeTab} onValueChange={(value) => setActiveTab(value as DesignerTab)} className="flex min-h-0 flex-col">
              <Tabs.List aria-label="Form settings" className="flex shrink-0 flex-wrap gap-1 border-b border-slate-200 px-3 pb-3 sm:px-6">
                <Tabs.Trigger value="questions" className={triggerClass}>Questions &amp; sections</Tabs.Trigger>
                <Tabs.Trigger value="deposit" className={triggerClass}>Advance registration deposit</Tabs.Trigger>
              </Tabs.List>

              <div className="min-h-0 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
                <fieldset disabled={saving}>
                  <Tabs.Content value="questions" className="space-y-4 focus-visible:outline-2 focus-visible:outline-emerald-600">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <section className={sectionClass}>
                        <h3 className="text-sm font-bold text-[var(--navy)]">Learner details</h3>
                        <p className="flex items-center justify-between gap-2 py-1.5 text-sm text-slate-700">
                          Full name
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            <LockKeyhole aria-hidden="true" className="h-3 w-3" /> Always included
                          </span>
                        </p>
                        <Toggle label="Birthdate" checked={config.child.birthdate} onChange={(birthdate) => updateSection('child', { birthdate })} />
                        <Toggle label="Grade" checked={config.child.grade} onChange={(grade) => updateSection('child', { grade })} />
                        <Toggle label="Photo" checked={config.child.photo} onChange={(photo) => updateSection('child', { photo })} />
                      </section>

                      <section className={sectionClass}>
                        <h3 className="text-sm font-bold text-[var(--navy)]">Caregiver details</h3>
                        <Toggle label="Phone number" checked={config.caregiver.phone} onChange={(phone) => updateSection('caregiver', { phone })} />
                        <Toggle label="Relationship to learner" checked={config.caregiver.relationship} onChange={(relationship) => updateSection('caregiver', { relationship })} />
                        <Toggle label="Second guardian" checked={config.caregiver.secondary_guardian} onChange={(secondary_guardian) => updateSection('caregiver', { secondary_guardian })} />
                        <Toggle label="Emergency contact" checked={config.caregiver.emergency_contact} onChange={(emergency_contact) => updateSection('caregiver', { emergency_contact })} />
                      </section>

                      <section className={sectionClass}>
                        <h3 className="text-sm font-bold text-[var(--navy)]">Health information</h3>
                        <Toggle label="Allergies" checked={config.health.allergies} onChange={(allergies) => updateSection('health', { allergies })} />
                        <Toggle label="Medications" checked={config.health.medications} onChange={(medications) => updateSection('health', { medications })} />
                        <Toggle label="Medical consent" checked={config.health.medical_consent} onChange={(medical_consent) => updateSection('health', { medical_consent })} />
                      </section>

                      <section className={sectionClass}>
                        <h3 className="text-sm font-bold text-[var(--navy)]">Waiver</h3>
                        <Toggle label="Require a waiver" checked={config.waiver.enabled} onChange={(enabled) => updateSection('waiver', { enabled })} />
                        {config.waiver.enabled && (
                          <label className={labelClass}>
                            <span>Custom waiver text <span className="font-normal text-slate-500">(optional)</span></span>
                            <Textarea
                              value={config.waiver.custom_text ?? ''}
                              onChange={(event) => updateSection('waiver', { custom_text: event.target.value })}
                              placeholder="Leave blank to use the default waiver"
                            />
                          </label>
                        )}
                      </section>
                    </div>

                    <section className={sectionClass}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[var(--navy)]">Custom questions</h3>
                        <Button type="button" variant="secondary" size="sm" className="gap-1.5" onClick={addQuestion}>
                          <Plus aria-hidden="true" className="h-3.5 w-3.5" /> Add question
                        </Button>
                      </div>
                      {config.custom_questions.map((question, index) => (
                        <fieldset key={question.id} className="space-y-3 rounded-[10px] border border-slate-200 bg-slate-50 p-3">
                          <legend className="sr-only">Custom question {index + 1}</legend>
                          <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
                            <label className={labelClass}>
                              <span>Question</span>
                              <Input value={question.label} onChange={(event) => updateQuestion(question.id, { label: event.target.value })} required />
                            </label>
                            <label className={labelClass}>
                              <span>Answer type</span>
                              <select
                                value={question.type}
                                onChange={(event) => updateQuestion(question.id, { type: event.target.value as CustomQuestion['type'] })}
                                className="min-h-[42px] w-full rounded-[7px] border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] focus-visible:outline-2 focus-visible:outline-emerald-600"
                              >
                                {questionTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                              </select>
                            </label>
                          </div>
                          <label className={labelClass}>
                            <span>Description <span className="font-normal text-slate-500">(optional)</span></span>
                            <Input value={question.description ?? ''} onChange={(event) => updateQuestion(question.id, { description: event.target.value })} />
                          </label>
                          {question.type === 'select' && (
                            <label className={labelClass}>
                              <span>Answer options <span className="font-normal text-slate-500">(one per line)</span></span>
                              <Textarea
                                value={question.options?.join('\n') ?? ''}
                                onChange={(event) => updateQuestion(question.id, { options: event.target.value.split('\n') })}
                                required
                              />
                            </label>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Toggle label="Required" checked={question.required} onChange={(required) => updateQuestion(question.id, { required })} />
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`Remove custom question ${index + 1}`}
                              onClick={() => removeQuestion(question.id)}
                            >
                              Remove question
                            </Button>
                          </div>
                        </fieldset>
                      ))}
                    </section>
                  </Tabs.Content>

                  <Tabs.Content value="deposit" className="space-y-4 focus-visible:outline-2 focus-visible:outline-emerald-600">
                    <section className={sectionClass}>
                      <Toggle label="Enable registration deposit" checked={config.deposit.enabled} onChange={(enabled) => updateSection('deposit', { enabled })} />

                      <div className="rounded-[8px] border border-emerald-100 bg-emerald-50/70 p-3 text-xs text-slate-700">
                        <p className="flex items-start gap-2">
                          <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <span>
                            Payouts are processed via Stripe Connect. Connect or manage your school&apos;s bank account in{' '}
                            <Link
                              href="/settings"
                              className="font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
                            >
                              School Settings &gt; Payments
                            </Link>
                            .
                          </span>
                        </p>
                      </div>

                      {config.deposit.enabled && (
                        <div className="space-y-4 border-t border-slate-200 pt-4">
                          <label className={labelClass}>
                            <span>Amount in whole dollars</span>
                            <Input
                              type="number"
                              min={1}
                              max={2147483647}
                              step={1}
                              inputMode="numeric"
                              value={depositAmount}
                              onChange={(event) => setDepositAmount(event.target.value)}
                              className="max-w-48"
                              required
                            />
                          </label>
                          <label className={labelClass}>
                            <span>Description <span className="font-normal text-slate-500">(optional)</span></span>
                            <Textarea value={config.deposit.description ?? ''} onChange={(event) => updateSection('deposit', { description: event.target.value })} />
                          </label>
                          <div>
                            <Toggle label="Require deposit to submit" checked={config.deposit.required} onChange={(required) => updateSection('deposit', { required })} />
                            <p className="text-xs text-slate-600">
                              {config.deposit.required
                                ? 'Families must finish the deposit step before they can submit.'
                                : 'Families can skip the deposit step and submit.'}
                            </p>
                          </div>
                        </div>
                      )}
                    </section>
                    <p className="flex items-start gap-2 rounded-[10px] border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                      <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                      Turn on the deposit to add a checkout step to registration. Checkout records a simulated payment reference.
                    </p>
                  </Tabs.Content>
                </fieldset>
              </div>
            </Tabs.Root>
          ) : (
            <div className="space-y-3 border-t border-slate-200 px-5 py-5 text-sm text-slate-600 sm:px-6">
              {loadError ? (
                <>
                  <p role="alert" className="text-red-700">{loadError}</p>
                  <Button type="button" size="sm" variant="secondary" onClick={() => { setLoadError(''); setLoadAttempt((attempt) => attempt + 1) }}>
                    Try again
                  </Button>
                </>
              ) : <p role="status">Loading application form…</p>}
            </div>
          )}

          <footer className="space-y-3 border-t border-slate-200 px-5 py-4 sm:px-6">
            {saveError && <p role="alert" className="rounded-[7px] bg-red-50 px-3 py-2 text-sm text-red-700">{saveError}</p>}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <DialogPrimitive.Close asChild>
                <Button type="button" variant="secondary" disabled={saving}>Cancel</Button>
              </DialogPrimitive.Close>
              <Button type="submit" disabled={!config || saving}>{saving ? 'Saving…' : 'Save form'}</Button>
            </div>
          </footer>
        </form>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}
