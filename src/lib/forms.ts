export type SchoolForm = {
  id: string
  school_id: string
  title: string
  description: string | null
  fields: string[] | Array<{ label?: string; type?: string }>
  audience: 'parents' | 'all'
  status: 'draft' | 'published' | 'archived'
  created_by: string | null
  created_at: string
  updated_at: string | null
  form_responses?: FormResponse[]
}

export type FormResponse = {
  id: string
  form_id: string
  school_id: string
  student_id: string | null
  parent_email: string
  answers: Record<string, string>
  submitted_at: string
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
