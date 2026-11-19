import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { PreviewResult } from '../types'
import { buildDraftInvoicesCard } from '@/lib/copilot/tools'
import type { ToolContext } from '@/lib/copilot/context'
import { isUuid } from '@/lib/curriculum'
import { toolFailure, type ToolRunResult } from './result'

/** What the model supplies. School and user identity come from the context only. */
export const draftInvoicesInput = z.object({
  familyId: z.string().describe('Id of an active family, taken from the family list or a lookup. Never invent one.'),
  title: z.string().optional().describe('Invoice title, e.g. "Monthly Tuition (March 2026)".'),
  baseTuition: z.number().min(0).max(1_000_000).optional().describe('Base tuition amount in the school currency, before discounts. Ask the user if unknown.'),
  discountType: z.enum(['none', 'military', 'sliding_scale']).optional().describe('Discount kind. Omit to use the family billing profile.'),
  discountPercent: z.number().min(0).max(100).optional().describe('Discount percentage, 0 to 100.'),
  voucherProgram: z.enum(['none', 'ma_eec', 'fl_step_up_pep', 'fl_fes_ua', 'custom']).optional().describe('Voucher program, if the user mentioned one.'),
  voucherAmount: z.number().min(0).max(1_000_000).optional().describe('Voucher credit amount.'),
  voucherName: z.string().optional().describe('Display name of the voucher.'),
})
export type DraftInvoicesInput = z.infer<typeof draftInvoicesInput>

/** Stored ActionCard payload that the confirmed `run` receives. Not trusted. */
export const draftInvoicesPayload = z.object({
  familyId: z.unknown(),
  title: z.unknown().optional(),
  description: z.unknown().optional(),
  amount: z.unknown().optional(),
  currency: z.unknown().optional(),
  dueDate: z.unknown().optional(),
})

const ASK_FAMILY = 'Which active family should receive this invoice? Enter the family name or email.'
const ASK_AMOUNT = 'What base tuition amount should this invoice use?'

export const draftInvoicesTool = defineTool<DraftInvoicesInput, PreviewResult, ToolRunResult, ToolContext>({
  name: 'draft_invoices',
  description:
    'Prepare a tuition invoice for one active family for the operator to review and confirm. It is emailed to the parent only after confirmation. ' +
    'Requires a real familyId. If the user mentions a voucher, scholarship or sliding scale, set the matching fields; otherwise the family billing profile is applied. ' +
    'For a voucher or scholarship the user must also confirm the amount; do not guess one.',
  input: draftInvoicesInput,
  roles: ['operator'],
  risk: 'high',
  kind: 'write',
  preview(input, ctx) {
    const family = ctx.school.families.find((f) => f.id === input.familyId)
    if (!family?.email) return { reply: ASK_FAMILY }
    if (input.baseTuition === undefined) return { reply: ASK_AMOUNT }
    const card = buildDraftInvoicesCard({ ...input, baseTuition: input.baseTuition, period: 'monthly' }, ctx.school)
    return card ?? { reply: ASK_FAMILY }
  },
  async run(payload, ctx) {
    if (ctx.role !== 'operator') return toolFailure(403, 'Only school operators can issue invoices.')
    const p = draftInvoicesPayload.safeParse(payload)
    if (!p.success || !isUuid(p.data.familyId)) return toolFailure(400, 'Choose a family before issuing the invoice.')
    const familyId = p.data.familyId
    const { data: family, error: familyError } = await ctx.admin
      .from('families')
      .select('email')
      .eq('school_id', ctx.schoolId)
      .eq('id', familyId)
      .eq('status', 'active')
      .maybeSingle()
    if (familyError) return toolFailure(500, 'Could not verify the selected family.')
    if (!family?.email) return toolFailure(403, 'Choose an active family in this school.')

    const now = new Date().toISOString()
    const d = p.data
    const invoiceRow = {
      school_id: ctx.schoolId,
      family_id: familyId,
      parent_email: String(family.email).toLowerCase(),
      title: String(d.title || 'Monthly Tuition'),
      description: d.description ? String(d.description) : null,
      amount: Number(d.amount || 0),
      currency: String(d.currency || 'USD').toUpperCase(),
      due_date: d.dueDate ? String(d.dueDate) : null,
      status: 'sent',
      sent_at: now,
      created_at: now,
      updated_at: now,
    }
    const { data: invoice, error } = await ctx.admin.from('invoices').insert(invoiceRow).select().maybeSingle()
    if (error) throw new Error(`Failed to issue invoice: ${error.message}`)
    return {
      ok: true,
      message: `Invoice for $${invoiceRow.amount.toFixed(2)} sent to ${invoiceRow.parent_email}.`,
      href: '/billing',
      label: 'View in Billing →',
      invoice,
    }
  },
})
