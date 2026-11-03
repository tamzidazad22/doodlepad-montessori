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

/**
 * For the school's view: names each response by its family and lists the active families that have
 * not answered a published form. Families are matched by email, as responses are.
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
        form.status === 'published'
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
