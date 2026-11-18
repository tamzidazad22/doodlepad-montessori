import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ToolContext } from '@/lib/copilot/context'
import { buildMissingFormsResponse } from '@/lib/copilot/tools'
import { STARTER_FORM_TEMPLATES } from '@/lib/form-templates'

export const missingFormsTool = defineTool({
  name: 'missing_forms',
  description:
    'Report which required parent forms (medical, waiver, media release, voucher split-pay) are still missing across active students.',
  input: z.object({}),
  roles: ['operator'],
  risk: 'read',
  kind: 'read',
  async run(_input, ctx: ToolContext) {
    const { admin, schoolId } = ctx
    const [studentsRes, formsRes] = await Promise.all([
      admin.from('students').select('id, first_name, last_name, parent_email, status').eq('school_id', schoolId).eq('status', 'active'),
      admin.from('forms').select('id, title, status, form_responses(student_id, parent_email)').eq('school_id', schoolId),
    ])

    const rawStudents = studentsRes.data || []
    const students = rawStudents.map((s) => ({
      id: s.id,
      name: `${s.first_name || ''} ${s.last_name || ''}`.trim(),
    }))

    const titleToKey = new Map(STARTER_FORM_TEMPLATES.map((t) => [t.title.toLowerCase(), t.id]))
    const formSubmissions: Array<{ studentId: string; templateKey: string }> = []
    for (const form of formsRes.data || []) {
      const key = titleToKey.get(String(form.title || '').toLowerCase())
      if (!key) continue
      for (const response of (form.form_responses || []) as Array<{ student_id: string | null; parent_email?: string | null }>) {
        if (response.student_id) {
          formSubmissions.push({ studentId: response.student_id, templateKey: key })
        } else if (response.parent_email) {
          const emailLower = response.parent_email.toLowerCase()
          for (const s of rawStudents) {
            if (s.parent_email && s.parent_email.toLowerCase() === emailLower) {
              formSubmissions.push({ studentId: s.id, templateKey: key })
            }
          }
        }
      }
    }

    const q = buildMissingFormsResponse({ ...ctx.school, students, formSubmissions })
    return { message: q.message, card: q.actionCard }
  },
  modelOutput: (r) => ({ message: r.message }),
})
