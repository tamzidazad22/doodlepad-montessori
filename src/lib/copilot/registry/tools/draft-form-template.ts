// Write tool: create and publish one of the starter parent-form templates.
// Ported from the execute route's `draft_form_template` case. Operator only.
//
// DEVIATION from the old route: the route trusted `payload.fields`/`title`
// from the client. Here only a template id is accepted and the title,
// description and fields are rebuilt server-side from STARTER_FORM_TEMPLATES.
import { z } from 'zod'
import { defineTool } from '../define-tool'
import { buildDraftFormTemplateCard } from '@/lib/copilot/tools'
import { STARTER_FORM_TEMPLATES, getStarterTemplateById } from '@/lib/form-templates'
import type { ToolContext } from '@/lib/copilot/context'

// Local copy of the shared result shape (P1-6 may dedupe with ./result).
type ToolRunResult = {
  ok: boolean
  message?: string
  href?: string
  label?: string
  error?: string
  status?: number
  [k: string]: unknown
}

const templateIds = STARTER_FORM_TEMPLATES.map((t) => t.id) as [string, ...string[]]

const inputSchema = z.object({
  templateId: z
    .enum(templateIds)
    .optional()
    .describe(`Starter form template to publish to parents. One of: ${templateIds.join(', ')}.`),
})

export type DraftFormTemplateInput = z.infer<typeof inputSchema>

function fail(error: string, status = 400): ToolRunResult {
  return { ok: false, error, status }
}

export const draftFormTemplateTool = defineTool<DraftFormTemplateInput, ReturnType<typeof buildDraftFormTemplateCard>, ToolRunResult, ToolContext>({
  name: 'draft_form_template',
  description:
    'Propose creating and publishing a starter parent form (medical and emergency, field-trip waiver, media release, voucher split-pay) to parents. Shows a confirmation card; the form is only published after the operator confirms.',
  input: inputSchema,
  roles: ['operator'],
  risk: 'high',
  kind: 'write',
  preview: (input, ctx) => buildDraftFormTemplateCard(input, ctx.school),
  run: async (input, ctx) => {
    if (ctx.role !== 'operator') return fail('Only school operators can publish parent forms.', 403)
    const templateId = (input as { templateId?: unknown }).templateId
    if (typeof templateId !== 'string') return fail('Choose a starter form template to publish.')
    const template = getStarterTemplateById(templateId)
    if (!template) return fail('Unknown form template.')

    const { data: createdForm, error: formError } = await ctx.admin
      .from('forms')
      .insert({
        school_id: ctx.schoolId,
        title: template.title,
        description: template.description,
        fields: [...template.fields],
        audience: 'parents',
        status: 'published',
        created_by: ctx.userId,
      })
      .select('id, title')
      .maybeSingle()

    if (formError) throw new Error(`Failed to create form: ${formError.message}`)

    return {
      ok: true,
      message: `Parent form "${template.title}" created and published with ${template.fields.length} fields.`,
      href: '/forms',
      label: 'View in Forms →',
      form: createdForm,
    }
  },
})
