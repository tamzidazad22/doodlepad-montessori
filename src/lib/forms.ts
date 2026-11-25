export type FormFieldType =
  | 'text'
  | 'textarea'
  | 'date'
  | 'select'
  | 'checkbox'
  | 'signature'
  | 'file'

export type FormFieldDefinition = {
  id: string
  label: string
  type: FormFieldType
  required: boolean
  options?: string[]
}

export type SchoolForm = {
  id: string
  school_id: string
  title: string
  description: string | null
  fields: Array<string | FormFieldDefinition | { label?: string; type?: string; required?: boolean; options?: string[] }>
  audience: 'parents' | 'all'
  status: 'draft' | 'published' | 'archived'
  created_by: string | null
  created_at: string
  updated_at: string | null
  form_responses?: FormResponse[]
  /** Added for the school: families that have not answered yet. */
  pending_families?: string[]
}

export type FormResponse = {
  id: string
  form_id: string
  school_id: string
  student_id: string | null
  parent_email: string
  answers: Record<string, string>
  submitted_at: string
  /** Added for the school: the family that answered. */
  responder_name?: string
}

export function isInquiryForm(form: Pick<SchoolForm, 'title'> & { description?: string | null }): boolean {
  const inquiryTerms = /expression of interest|inquiry|prospective|waitlist/i
  return inquiryTerms.test(form.title) || inquiryTerms.test(form.description ?? '')
}

/**
 * Builds the public, no-account enrollment link families can use to submit an expression of
 * interest. Matches the existing `/enrol/<token>?mode=eoi` pattern used across the app.
 */
export function buildPublicFormLink(origin: string, token: string): string {
  return `${origin}/enrol/${token}?mode=eoi`
}

/**
 * For the school's view: names each response by its family and lists the active families that have
 * not answered a published form assigned to enrolled families. Families are matched by email.
 */
export function attachResponders(
  forms: SchoolForm[],
  families: Array<{ name: string; email: string }>,
): SchoolForm[] {
  const byEmail = new Map(families.map((f) => [f.email.toLowerCase(), f.name]))
  return forms.map((form) => {
    const responses = (form.form_responses || []).map((r) => ({
      ...r,
      responder_name: byEmail.get(r.parent_email.toLowerCase()) ?? r.parent_email,
    }))
    const answered = new Set(responses.map((r) => r.parent_email.toLowerCase()))
    return {
      ...form,
      form_responses: responses,
      pending_families:
        form.status === 'published' && !isInquiryForm(form)
          ? families.filter((f) => !answered.has(f.email.toLowerCase())).map((f) => f.name)
          : [],
    }
  })
}

export function getFormFields(form: Pick<SchoolForm, 'fields'>) {
  if (!Array.isArray(form.fields)) return []

  return form.fields
    .map((field) => {
      if (typeof field === 'string') return field
      return typeof field?.label === 'string' ? field.label : ''
    })
    .map((field) => field.trim())
    .filter(Boolean)
}

export function parseFormField(field: unknown, index = 0): FormFieldDefinition | null {
  if (typeof field === 'string') {
    const trimmed = field.trim()
    if (!trimmed) return null
    let type: FormFieldType = 'text'
    const lower = trimmed.toLowerCase()
    if (lower.includes('signature')) {
      type = 'signature'
    } else if (lower.includes('(yes / no)') || lower.includes('consent') || lower.includes('i authorize')) {
      type = 'checkbox'
    } else if (
      lower.includes('allerg') ||
      lower.includes('notes') ||
      lower.includes('restrictions') ||
      lower.includes('considerations') ||
      lower.includes('medication')
    ) {
      type = 'textarea'
    } else if (lower.includes('date of birth') || lower.includes('dob')) {
      type = 'date'
    } else if (
      lower.includes('upload') ||
      lower.includes('attachment') ||
      lower.includes('document') ||
      lower.includes('immunization') ||
      lower.includes('file')
    ) {
      type = 'file'
    }
    return {
      id: `f_${index}_${Math.random().toString(36).slice(2, 8)}`,
      label: trimmed,
      type,
      required: true,
    }
  }

  if (field && typeof field === 'object' && 'label' in field) {
    const item = field as Record<string, unknown>
    const label = String(item.label || '').trim()
    if (!label) return null
    const validTypes: FormFieldType[] = ['text', 'textarea', 'date', 'select', 'checkbox', 'signature', 'file']
    const type = (typeof item.type === 'string' && validTypes.includes(item.type as FormFieldType))
      ? (item.type as FormFieldType)
      : 'text'
    const options = Array.isArray(item.options)
      ? item.options.map((opt) => String(opt).trim()).filter(Boolean)
      : undefined
    return {
      id: typeof item.id === 'string' && item.id ? item.id : `f_${index}_${Math.random().toString(36).slice(2, 8)}`,
      label,
      type,
      required: item.required !== false,
      options,
    }
  }

  return null
}

export function getStructuredFormFields(form: Pick<SchoolForm, 'fields'>): FormFieldDefinition[] {
  if (!Array.isArray(form.fields)) return []
  return form.fields
    .map((field, idx) => parseFormField(field, idx))
    .filter((f): f is FormFieldDefinition => f !== null)
}

/**
 * Pre-fills a form's answers from a Central Student Record. Returns a partial answers map
 * (field label → value) for every field whose label matches a known profile field. Fields
 * with no matching value are omitted so the caller can merge over existing answers.
 *
 * Import CentralStudentRecord and autoFillFields from central-student-record to use this.
 * This overload accepts an already-computed fill map to keep forms.ts dependency-free.
 */
export function mergeAutoFill(
  existing: Record<string, string>,
  prefilled: Record<string, string>,
): Record<string, string> {
  return { ...prefilled, ...existing }
}
