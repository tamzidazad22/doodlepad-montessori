import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { CORE_QUESTION_SECTIONS } from '@/lib/enrolment-form-builder'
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
const heading = 'text-base font-bold text-[var(--navy)]'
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
  label, description, type, required, core, locked, setTitle,
}: {
  label: string
  description?: string
  type: string
  required: boolean
  core?: boolean
  locked?: boolean
  setTitle?: string
}) {
  return (
    <span className="min-w-0 space-y-1">
      <span className="flex flex-wrap items-center gap-2">
        <span className="break-words text-sm font-semibold text-[var(--navy)]">{label}</span>
        <span className={badge}>{questionTypes[type] ?? type.replace(/[-_]/g, ' ')}</span>
        <span className={badge}>{required ? 'Required' : 'Optional'}</span>
        {core && <span className={badge}>Core</span>}
        {locked && <span className={badge}>Locked</span>}
        {setTitle && <span className={badge}>{setTitle}</span>}
      </span>
      {description && <span className="block text-xs text-[var(--slate)]">{description}</span>}
    </span>
  )
}

const row = 'rounded-lg border border-[var(--line)]'
const summary = 'flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 focus-visible:outline-2 focus-visible:outline-[var(--navy)]'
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
        const description = override?.description ?? question.description
        const required = question.locked ? question.required : override?.required ?? question.required
        const details = (
          <QuestionSummary
            label={override?.label?.trim() || question.label}
            description={description}
            type={question.type}
            required={required}
            core
            locked={question.locked}
          />
        )
        if (question.locked) {
          return <div key={question.id} className={`${row} p-3`}>{details}</div>
        }
        return (
          <details key={question.id} className={row}>
            <summary className={summary}>
              {details}
              <span className="text-xs font-semibold text-[var(--slate)]">Edit field</span>
            </summary>
            <div className={editPanel}>
              <label className={fieldLabel}>
                Field label
                <input
                  className={control}
                  value={override?.label ?? question.label}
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
              <label className="flex items-center gap-2 text-sm text-[var(--navy)]">
                <input
                  type="checkbox"
                  checked={required}
                  onChange={(event) => onChange(question.id, { required: event.target.checked })}
                  className="accent-[var(--emerald-dark)]"
                />
                Required
              </label>
            </div>
          </details>
        )
      })}
    </div>
  )
}

export function CustomQuestions({
  questions, sets, onQuestionsChange, onSetsChange,
}: {
  questions: EnrolmentQuestion[]
  sets: QuestionSet[]
  onQuestionsChange: (questions: EnrolmentQuestion[]) => void
  onSetsChange: (sets: QuestionSet[]) => void
}) {
  function updateQuestion(id: string, patch: Partial<EnrolmentQuestion>) {
    onQuestionsChange(questions.map((question) => question.id === id ? { ...question, ...patch } : question))
  }

  function removeSet(id: string) {
    onSetsChange(sets.filter((set) => set.id !== id))
    onQuestionsChange(questions.map((question) => question.set_id === id ? { ...question, set_id: undefined } : question))
  }

  function addQuestion() {
    onQuestionsChange([
      { id: `q-${crypto.randomUUID()}`, label: '', type: 'text', required: false },
      ...questions,
    ])
  }

  function addPresetQuestion(preset: EnrolmentQuestion) {
    onQuestionsChange([...questions, preset])
  }

  return (
    <>
      <div>
        <h2 className={heading}>Custom Intake Questions &amp; question sets</h2>
        <p className="mt-1 text-sm text-[var(--slate)]">Add questions for your school and group related questions into sets.</p>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--navy)]">Question sets</h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onSetsChange([...sets, { id: `set-${crypto.randomUUID()}`, title: 'New question set' }])}
          >
            <Plus className="h-4 w-4" /> Add question set
          </Button>
        </div>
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
        {sets.length > 0 && <p className="text-xs text-[var(--slate)]">Removing a set keeps its questions under No set.</p>}
      </div>

      <div className="space-y-2 border-t border-[var(--line)] pt-4">
        <h3 className="text-sm font-semibold text-[var(--navy)]">Quick Preset Library</h3>
        <div className="flex flex-wrap gap-2">
          {presets.map((preset) => (
            <Button
              key={preset.id}
              type="button"
              variant="outline"
              size="sm"
              className="h-auto min-h-8 whitespace-normal text-left"
              disabled={questions.some((question) => question.id === preset.id)}
              onClick={() => addPresetQuestion(preset)}
            >
              <Plus className="h-4 w-4" /> {preset.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-2 border-t border-[var(--line)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--navy)]">Custom questions</h3>
          <Button type="button" variant="outline" size="sm" onClick={addQuestion}>
            <Plus className="h-4 w-4" /> Add question
          </Button>
        </div>
        {questions.length === 0 && <p className="text-sm text-[var(--slate)]">No custom questions yet.</p>}
        {questions.map((question) => (
          <details key={question.id} className={row} ref={(element) => {
            if (element && !question.label && !element.dataset.initialized) {
              element.open = true
              element.querySelector('input')?.focus()
            }
            if (element) element.dataset.initialized = 'true'
          }}>
            <summary className={summary}>
              <QuestionSummary
                label={question.label.trim() || 'Untitled question'}
                description={question.description}
                type={question.type}
                required={question.required}
                setTitle={sets.find((set) => set.id === question.set_id)?.title}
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
                  id="new-q-type"
                  className={control}
                  value={question.type}
                  onChange={(event) => updateQuestion(question.id, { type: event.target.value as QuestionType })}
                >
                  {customTypes.map((type) => <option key={type} value={type}>{questionTypes[type]}</option>)}
                </select>
              </label>
              <label className={fieldLabel}>
                Question set
                <select
                  className={control}
                  value={question.set_id ?? ''}
                  onChange={(event) => updateQuestion(question.id, { set_id: event.target.value || undefined })}
                >
                  <option value="">No set</option>
                  {sets.map((set) => <option key={set.id} value={set.id}>{set.title.trim() || 'Untitled set'}</option>)}
                </select>
              </label>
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
        ))}
      </div>
    </>
  )
}
