/**
 * Deterministic copilot path used when the agent cannot run (no model key, the
 * kill switch is set, or the model/provider failed). Moved from the copilot
 * route; behaviour is unchanged apart from reusing shared image generation and
 * the missing-forms read tool instead of inline copies.
 *
 * SECURITY: school, user and role come only from `ctx`. Teachers never reach
 * operator-only branches (payroll, forms, invoices, enrollment, setup).
 */
import type { ToolContext } from '@/lib/copilot/context'
import {
  buildDraftInvoicesCard,
  buildScheduleSessionCard,
  buildSetupCurriculumCard,
  buildSetupSchoolSuiteCard,
  buildDraftFormTemplateCard,
  buildPayrollSummaryCard,
  cleanConversationalText,
  buildConversationalResponse,
  isExplicitActionRequest,
  extractScheduleParameters,
  extractInvoiceParameters,
  prepareCopilotEnrollment,
  extractSetupSchoolSuiteParameters,
  type ActionCard,
} from '@/lib/copilot/tools'
import { getStaffWeeklyHours } from '@/lib/copilot/staff-hours'
import { generateEducationalImage } from '@/lib/copilot/image-generation'
import { missingFormsTool } from '@/lib/copilot/registry/tools/missing-forms'

export interface OfflineCopilotArgs {
  ctx: ToolContext
  message: string
  history?: unknown
  lastActionCard?: ActionCard
}

export interface OfflineCopilotResult {
  reply: string
  actionCard?: ActionCard
  imageUrl?: string
  imageCaption?: string
}

export function checkImageIntent(message: string): { isImage: boolean; prompt: string } {
  const m = message.trim()
  const match1 = m.match(
    /^(?:please\s+)?(?:can you\s+)?(?:create|generate|draw|make|show me|illustrate)\s+(?:an?\s+)?(?:image|picture|drawing|illustration|photo|diagram|visual aid)(?:\s+of|\s+for|\s*:)?\s*(.+)$/i,
  )
  if (match1 && match1[1]) {
    return { isImage: true, prompt: match1[1].trim() }
  }

  const match2 = m.match(/^(?:please\s+)?(?:can you\s+)?(?:draw|illustrate)\s+(?:a|an|the)?\s*(.+)$/i)
  if (match2 && match2[1]) {
    return { isImage: true, prompt: match2[1].trim() }
  }

  if (/\b(?:generate|draw|create|illustrate)\s+(?:an?\s+)?(?:image|picture|drawing|illustration)\b/i.test(m)) {
    return { isImage: true, prompt: m }
  }

  return { isImage: false, prompt: m }
}

export async function runOfflineCopilot(args: OfflineCopilotArgs): Promise<OfflineCopilotResult> {
  const { ctx, message: userMessage, history, lastActionCard } = args
  const { admin, schoolId, role, school: context } = ctx
  const isTeacher = role === 'teacher_guide'

  let replyText = ''
  let actionCard: ActionCard | undefined
  let imageUrl: string | undefined
  let imageCaption: string | undefined

  const lower = userMessage.toLowerCase().replace(/[’‘]/g, "'").trim()

  // Heuristic intent check for image generation.
  const imageIntent = checkImageIntent(userMessage)
  if (imageIntent.isImage) {
    try {
      const imgResult = await generateEducationalImage(imageIntent.prompt)
      imageUrl = imgResult.imageUrl
      imageCaption = imageIntent.prompt
      replyText = imgResult.text ? cleanConversationalText(imgResult.text) : `Here is an educational illustration of ${imageIntent.prompt}.`
    } catch (imgErr) {
      console.error('Image generation error in offline flow:', imgErr instanceof Error ? imgErr.message : 'unknown error')
      replyText = `I attempted to generate an illustration for "${imageIntent.prompt}", but encountered an issue: ${imgErr instanceof Error ? imgErr.message : 'Unknown error'}.`
    }
  }

  if (!replyText && !imageUrl) {
    const actionCheck = isExplicitActionRequest(userMessage)

    if (actionCheck.isAction) {
      if (isTeacher && actionCheck.actionType !== 'schedule_session') {
        replyText = 'That action is available to school operators.'
      } else if (actionCheck.actionType === 'schedule_session') {
        if (isTeacher && context.activeClasses.length === 0) {
          replyText = 'An operator needs to assign you to a class before Copilot can prepare a session.'
        } else {
          const params = extractScheduleParameters(userMessage, context)
          actionCard = buildScheduleSessionCard(params, context)
          replyText = actionCard
            ? 'Review the class, activity and time before confirming.'
            : 'Open the Calendar to choose the class and an assigned activity for this session.'
        }
      } else if (actionCheck.actionType === 'draft_invoices') {
        const params = extractInvoiceParameters(userMessage, context)
        actionCard = buildDraftInvoicesCard(params, context)
        replyText = actionCard
          ? 'Review the recipient and amount before issuing the invoice.'
          : 'Which active family should receive this invoice? Enter the family name or email.'
      } else if (actionCheck.actionType === 'quick_enroll') {
        if (role === 'operator') {
          const enrollment = prepareCopilotEnrollment(userMessage)
          actionCard = enrollment.actionCard
          replyText = enrollment.reply
        } else {
          replyText = 'Only school operators can enroll students.'
        }
      } else if (actionCheck.actionType === 'setup_curriculum') {
        actionCard = buildSetupCurriculumCard({}, context)
        replyText = `I have prepared a starter curriculum plan with core thematic inquiry units so you can immediately begin scheduling sessions and adding student activities.`
      } else if (actionCheck.actionType === 'draft_form_template') {
        let templateId = 'medical-emergency'
        if (lower.includes('field trip') || lower.includes('waiver')) templateId = 'field-trip-waiver'
        else if (lower.includes('media') || lower.includes('photo') || lower.includes('portfolio')) templateId = 'media-release'
        else if (lower.includes('voucher') || lower.includes('esa') || lower.includes('split')) templateId = 'state-voucher-consent'
        actionCard = buildDraftFormTemplateCard({ templateId }, context)
        replyText = `I pre-filled a starter parent form from the template. Review the fields below and confirm to publish it to families.`
      } else if (actionCheck.actionType === 'summarize_payroll_hours') {
        const { weekLabel, staff } = await getStaffWeeklyHours(admin, schoolId)
        actionCard = buildPayrollSummaryCard({ weekLabel, staff }, context)
        replyText = `Here is the staff teaching-hours summary for ${weekLabel}. Open Staff to export it to Gusto, ADP, or Wave.`
      } else if (actionCheck.actionType === 'setup_school_suite') {
        const params = extractSetupSchoolSuiteParameters(userMessage, context)
        actionCard = buildSetupSchoolSuiteCard(params, context)
        replyText = `I prepared your school setup suite for ${params.schoolName || context.schoolName}. Review the studio cohorts, curriculum framework, and tuition rate below, and click Confirm & Launch School when you are ready.`
      }
    } else if (
      lower.includes('form') &&
      (lower.includes('missing') || lower.includes('pending') || lower.includes('unsubmitted') || lower.includes('outstanding') || lower.includes('who'))
    ) {
      if (isTeacher) {
        return { reply: 'School-wide form responses are available to school operators.' }
      }
      const q = await missingFormsTool.run({}, ctx)
      replyText = q.message
      actionCard = q.card
    } else {
      replyText = buildConversationalResponse(
        userMessage,
        context,
        lastActionCard,
        Array.isArray(history) ? (history as Array<{ role: string; content?: string; text?: string }>) : [],
        role,
      )
    }
  }

  return {
    reply: cleanConversationalText(replyText),
    ...(imageUrl ? { imageUrl } : {}),
    ...(imageCaption ? { imageCaption } : {}),
    ...(actionCard ? { actionCard } : {}),
  }
}
