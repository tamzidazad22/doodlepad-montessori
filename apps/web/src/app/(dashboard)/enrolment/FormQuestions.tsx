import type { ReactNode } from 'react'
import { Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  CORE_QUESTION_SECTIONS,
  CUSTOM_SECTION_DESCRIPTION_MAX,
  CUSTOM_SECTION_TITLE_MAX,
  type CustomSection,
} from '@/lib/enrolment-form-builder'
import {
  STARTER_INTAKE_QUESTIONS,
  type EnrolmentQuestion,
  type QuestionType,
  type SchoolEnrolmentSettings,
} from '@/lib/enrolment-custom-questions'

type Builder = NonNullable<SchoolEnrolmentSettings['form_builder']>
type CoreField = NonNullable<Builder['core_fields']>[string]
type QuestionSet = NonNullable<Builder['question_sets']>[number]
type CoreSection = (typeof CORE_QUESTION_SECTIONS)[number]

const control = 'w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)]'
const fieldLabel = 'grid min-w-0 gap-1 text-sm font-medium text-[var(--navy)]'
const badge = 'rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-medium text-[var(--slate)]'
const questionTypes: Record<string, string> = {
  text: 'Short text',
  textarea: 'Long text',
  select: 'Dropdown',
  checkbox: 'Checkbox',
  email: 'Email',
  tel: 'Phone',
  date: 'Date',
}
const customTypes: QuestionType[] = ['text', 'textarea', 'select', 'checkbox']
const presetSections: Record<string, string> = {
  'dietary-restrictions': 'health',
  'previous-schooling': 'child',
  'potty-training-status': 'health',
  'referral-source': 'guardian',
  'emergency-hospital-preference': 'health',
  'montessori-readiness': 'guardian',
}
const presets: EnrolmentQuestion[] = [
  ...STARTER_INTAKE_QUESTIONS,
  {
    id: 'montessori-readiness',
    label: 'Montessori readiness',
    description: 'Tell us about your child’s focus, curiosity, and preferred self-directed activities.',
    type: 'textarea',
    required: false,
  },
]

function QuestionSummary({
  label, description, type, required, core, locked, setTitle, included = true, compliance = false,
}: {
  label: string
  description?: string
  type: string
  required: boolean
  core?: boolean
  locked?: boolean
  setTitle?: string
  included?: boolean
  compliance?: boolean
}) {
  return (
    <span className="min-w-0 space-y-1">
      <span className="flex flex-wrap items-center gap-2">
        <span className="break-words text-sm font-semibold text-[var(--navy)]">{label}</span>
        <span className={badge}>{questionTypes[type] ?? type.replace(/[-_]/g, ' ')}</span>
        <span className={badge}>{included ? (required ? 'Required' : 'Optional') : 'Excluded'}</span>
        {core && <span className={badge}>Core</span>}
        {compliance && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--navy)]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            State Licensing / Compliance
          </span>
        )}
        {locked && <span className={badge}>Locked</span>}
        {setTitle && <span className={badge}>{setTitle}</span>}
      </span>
      {description && <span className="block text-xs text-[var(--slate)]">{description}</span>}
    </span>
  )
}

const row = 'rounded-lg border border-[var(--line)]'
const summary = 'flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 focus-visible:outline-2 focus-visible:outline-[var(--navy)]'
export const inclusionLabel = 'flex shrink-0 cursor-pointer items-center gap-2 text-sm font-medium text-[var(--navy)]'
export const inclusionInput = 'h-4 w-4 accent-[var(--emerald-dark)]'

export function SectionHeader({
  title, included, onToggle,
}: {
  title: string
  included: boolean
  onToggle?: (included: boolean) => void
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h2 className="break-words text-base font-bold text-[var(--navy)]">{title}</h2>
        {!included && <span className={badge}>Excluded</span>}
      </div>
      {onToggle ? (
        <label className={inclusionLabel}>
          <input
            type="checkbox"
            checked={included}
            onChange={(event) => onToggle(event.target.checked)}
            className={inclusionInput}
            aria-label={`Include section ${title} in form`}
          />
          Include section in form
        </label>
      ) : (
        <span className="rounded-full bg-[var(--emerald-tint)] px-2 py-1 text-xs font-medium text-[var(--emerald-dark)]">
          Always included
        </span>
      )}
    </header>
  )
}

export function CustomSectionCard({
  section, title, onChange, onDelete, focusTitle, hasQuestions, children,
}: {
  section: CustomSection
  title: string
  onChange: (patch: Partial<CustomSection>) => void
  onDelete: () => void
  focusTitle: boolean
  hasQuestions: boolean
  children: ReactNode
}) {
  const included = section.enabled !== false
  return (
    <section className={`space-y-4 rounded-[13px] border border-[var(--line)] p-5 ${included ? 'bg-white' : 'bg-[var(--bg)]'}`}>
      <SectionHeader title={title} included={included} onToggle={(enabled) => onChange({ enabled })} />
      {included && (
        <div className="grid gap-3">
          <label className={fieldLabel}>
            Section title
            <input
              ref={(element) => {
                if (element && focusTitle && !element.dataset.initialized) {
                  element.dataset.initialized = 'true'
                  element.focus()
                  element.select()
                }
              }}
              className={control}
              maxLength={CUSTOM_SECTION_TITLE_MAX}
              value={section.title}
              onChange={(event) => onChange({ title: event.target.value })}
            />
          </label>
          <label className={fieldLabel}>
            Description (optional)
            <Textarea
              rows={2}
              maxLength={CUSTOM_SECTION_DESCRIPTION_MAX}
              value={section.description ?? ''}
              onChange={(event) => onChange({ description: event.target.value })}
            />
          </label>
        </div>
      )}
      {children}
      <div className="flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-3">
        <Button type="button" variant="outline" size="sm" onClick={onDelete} aria-label={`Delete section ${title}`}>
          <Trash2 className="h-4 w-4" /> Delete section
        </Button>
        {hasQuestions && (
          <p className="text-xs text-[var(--slate)]">Deleting this section moves its questions to Additional questions.</p>
        )}
      </div>
    </section>
  )
}

const editPanel = 'grid gap-3 border-t border-[var(--line)] bg-[var(--bg)] p-3 sm:grid-cols-2'

export function CoreQuestions({
  section, values, onChange,
}: {
  section: CoreSection
  values: Builder['core_fields']
  onChange: (id: string, patch: CoreField) => void
}) {
  return (
    <div className="space-y-2">
      {section.questions.map((question) => {
        const override = values?.[question.id]
        const isChildPhoto = question.id === 'child_photo'
        const defaultLabel = isChildPhoto ? 'Student Photo' : question.label
        const displayLabel = override?.label?.trim() || defaultLabel
        const description = override?.description ?? question.description
        const required = question.locked ? question.required : override?.required ?? question.required
        const included = question.locked || override?.enabled !== false
        const details = (
          <QuestionSummary
            label={displayLabel}
            description={description}
            type={question.type}
            required={required}
            core
            locked={question.locked}
            included={included}
            compliance={isChildPhoto}
          />
        )
        if (question.locked) {
          return <div key={question.id} className={`${row} p-3`}>{details}</div>
        }
        return (
          <div key={question.id} className={`${row} grid items-start sm:grid-cols-[minmax(0,1fr)_auto] ${included ? '' : 'bg-[var(--bg-soft)]'}`}>
            <div className="flex flex-wrap items-center justify-self-start gap-2 px-3 pt-3 sm:col-start-2 sm:row-start-1 sm:justify-self-end sm:py-3">
              <label className={inclusionLabel}>
                <input
                  type="checkbox"
                  checked={included}
                  onChange={(event) => onChange(question.id, { enabled: event.target.checked })}
                  className={inclusionInput}
                  aria-label={`Include ${displayLabel} in form`}
                />
                Included in form
              </label>
              {isChildPhoto && (
                <label className={`${inclusionLabel} rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2`}>
                  <input
                    type="checkbox"
                    checked={required}
                    onChange={(event) => onChange(question.id, { required: event.target.checked })}
                    className={inclusionInput}
                    aria-label={`Require ${displayLabel}`}
                  />
                  Required
                </label>
              )}
            </div>
            <details className="min-w-0 sm:col-start-1 sm:row-start-1">
              <summary className={`${summary} ${included ? '' : 'opacity-70'}`}>
                {details}
                <span className="text-xs font-semibold text-[var(--slate)]">Edit field</span>
              </summary>
              <div className={editPanel}>
                <label className={fieldLabel}>
                  Field label
                  <input
                    className={control}
                    value={override?.label ?? defaultLabel}
                    onChange={(event) => onChange(question.id, { label: event.target.value })}
                  />
                </label>
                <label className={fieldLabel}>
                  Helper text
                  <input
                    className={control}
                    value={description ?? ''}
                    onChange={(event) => onChange(question.id, { description: event.target.value })}
                  />
                </label>
                {!isChildPhoto && (
                  <label className="flex items-center gap-2 text-sm text-[var(--navy)]">
                    <input
                      type="checkbox"
                      checked={required}
                      onChange={(event) => onChange(question.id, { required: event.target.checked })}
                      className="accent-[var(--emerald-dark)]"
                    />
                    Required
                  </label>
                )}
              </div>
            </details>
          </div>
        )
      })}
    </div>
  )
}

export function QuestionSets({
  questions, sets, onQuestionsChange, onSetsChange,
}: {
  questions: EnrolmentQuestion[]
  sets: QuestionSet[]
  onQuestionsChange: (questions: EnrolmentQuestion[]) => void
  onSetsChange: (sets: QuestionSet[]) => void
}) {
  function removeSet(id: string) {
    onSetsChange(sets.filter((set) => set.id !== id))
    onQuestionsChange(questions.map((question) => question.set_id === id ? { ...question, set_id: undefined } : question))
  }

  return (
    <details className="rounded-lg border border-[var(--line)] p-3">
      <summary className="cursor-pointer text-sm font-semibold text-[var(--navy)]">Question sets</summary>
      <div className="mt-3 space-y-3">
        {sets.map((set) => (
          <div key={set.id} className="flex items-end gap-2">
            <label className={`${fieldLabel} flex-1`}>
              Set title
              <input
                className={control}
                value={set.title}
                onChange={(event) => onSetsChange(sets.map((item) => item.id === set.id ? { ...item, title: event.target.value } : item))}
              />
            </label>
            <Button type="button" variant="outline" onClick={() => removeSet(set.id)} aria-label={`Remove question set ${set.title}`}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onSetsChange([...sets, { id: `set-${crypto.randomUUID()}`, title: 'New question set' }])}
        >
          <Plus className="h-4 w-4" /> Add question set
        </Button>
      </div>
    </details>
  )
}

type SectionOption = { id: string; title: string }

export function CustomQuestions({
  sectionId, sectionTitle, included, sections, questions, sets, onQuestionsChange, focusedQuestionId, focusQuestion,
}: {
  sectionId?: string
  sectionTitle: string
  included: boolean
  sections: SectionOption[]
  questions: EnrolmentQuestion[]
  sets: QuestionSet[]
  onQuestionsChange: (questions: EnrolmentQuestion[]) => void
  focusedQuestionId: string | null
  focusQuestion: (id: string) => void
}) {
  const knownSections = new Set(sections.map((section) => section.id))
  const sectionQuestions = questions.filter((question) => (
    sectionId
      ? question.section_id === sectionId
      : !question.section_id || !knownSections.has(question.section_id)
  ))
  const sectionPresets = presets.filter((preset) => (
    sectionId === presetSections[preset.id] || !CORE_QUESTION_SECTIONS.some((section) => section.id === sectionId)
  ))

  function updateQuestion(id: string, patch: Partial<EnrolmentQuestion>) {
    onQuestionsChange(questions.map((question) => question.id === id ? { ...question, ...patch } : question))
  }

  function addQuestion() {
    const id = `q-${crypto.randomUUID()}`
    focusQuestion(id)
    onQuestionsChange([
      ...questions,
      { id, section_id: sectionId, label: '', type: 'text', required: false },
    ])
  }

  function addPresetQuestion(preset: EnrolmentQuestion) {
    const id = questions.some((question) => question.id === preset.id) ? `q-${crypto.randomUUID()}` : preset.id
    focusQuestion(id)
    onQuestionsChange([...questions, { ...preset, id, section_id: sectionId }])
  }

  const questionEditors = sectionQuestions.map((question) => (
    <details key={question.id} className={row} ref={(element) => {
      if (element && question.id === focusedQuestionId && !element.dataset.initialized) {
        const sectionDisclosure = element.closest<HTMLDetailsElement>('[data-excluded-questions]')
        if (sectionDisclosure) sectionDisclosure.open = true
        element.open = true
        const input = element.querySelector('input')
        input?.focus()
        input?.select()
      }
      if (element) element.dataset.initialized = 'true'
    }}>
      <summary className={summary}>
        <QuestionSummary
          label={question.label.trim() || 'Untitled question'}
          description={question.description}
          type={question.type}
          required={question.required}
          setTitle={sectionId ? undefined : sets.find((set) => set.id === question.set_id)?.title}
        />
        <span className="text-xs font-semibold text-[var(--slate)]">Edit question</span>
      </summary>
      <div className={editPanel}>
        <label className={fieldLabel}>
          Question label
          <input
            className={control}
            value={question.label}
            onChange={(event) => updateQuestion(question.id, { label: event.target.value })}
          />
        </label>
        <label className={fieldLabel}>
          Helper text
          <input
            className={control}
            value={question.description ?? ''}
            onChange={(event) => updateQuestion(question.id, { description: event.target.value })}
          />
        </label>
        <label className={fieldLabel}>
          Question type
          <select
            className={control}
            value={question.type}
            onChange={(event) => updateQuestion(question.id, { type: event.target.value as QuestionType })}
          >
            {customTypes.map((type) => <option key={type} value={type}>{questionTypes[type]}</option>)}
          </select>
        </label>
        <label className={fieldLabel}>
          Section
          <select
            className={control}
            value={sectionId ?? ''}
            onChange={(event) => {
              focusQuestion(question.id)
              updateQuestion(question.id, { section_id: event.target.value || undefined })
            }}
          >
            <option value="">Additional questions</option>
            {sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}
          </select>
        </label>
        {!sectionId && sets.length > 0 && (
          <label className={fieldLabel}>
            Question set
            <select
              className={control}
              value={sets.some((set) => set.id === question.set_id) ? question.set_id : ''}
              onChange={(event) => updateQuestion(question.id, { set_id: event.target.value || undefined })}
            >
              <option value="">No set</option>
              {sets.map((set) => <option key={set.id} value={set.id}>{set.title.trim() || 'Untitled set'}</option>)}
            </select>
          </label>
        )}
        {question.type === 'select' && (
          <label className={`${fieldLabel} sm:col-span-2`}>
            Dropdown options (one per line)
            <Textarea
              rows={3}
              value={question.options?.join('\n') ?? ''}
              onChange={(event) => updateQuestion(question.id, { options: event.target.value.split('\n') })}
            />
          </label>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
          <label className="flex items-center gap-2 text-sm text-[var(--navy)]">
            <input
              type="checkbox"
              checked={question.required}
              onChange={(event) => updateQuestion(question.id, { required: event.target.checked })}
              className="accent-[var(--emerald-dark)]"
            />
            Required
          </label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onQuestionsChange(questions.filter((item) => item.id !== question.id))}
            aria-label={`Delete question ${question.label || 'Untitled question'}`}
          >
            <Trash2 className="h-4 w-4" /> Delete question
          </Button>
        </div>
      </div>
    </details>
  ))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={addQuestion} aria-label={`Add question to ${sectionTitle}`}>
          <Plus className="h-4 w-4" /> Add question
        </Button>
        {sectionPresets.length > 0 && (
          <details>
            <summary className="cursor-pointer rounded-lg px-3 py-2 text-sm font-medium text-[var(--navy)] hover:bg-[var(--bg-soft)]">
              Add from presets
            </summary>
            <div className="mt-2 flex flex-wrap gap-2">
              {sectionPresets.map((preset) => (
                <Button
                  key={preset.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-8 whitespace-normal text-left"
                  disabled={sectionQuestions.some((question) => question.label === preset.label)}
                  onClick={() => addPresetQuestion(preset)}
                  aria-label={`Add ${preset.label} to ${sectionTitle}`}
                >
                  <Plus className="h-4 w-4" /> {preset.label}
                </Button>
              ))}
            </div>
          </details>
        )}
      </div>
      {!sectionId && sectionQuestions.length === 0 && <p className="text-sm text-[var(--slate)]">No additional questions yet.</p>}
      {included ? questionEditors : sectionQuestions.length > 0 && (
        <details data-excluded-questions className="space-y-2">
          <summary className="cursor-pointer text-sm font-medium text-[var(--slate)]">
            Edit excluded questions ({sectionQuestions.length})
          </summary>
          {questionEditors}
        </details>
      )}
    </div>
  )
}
