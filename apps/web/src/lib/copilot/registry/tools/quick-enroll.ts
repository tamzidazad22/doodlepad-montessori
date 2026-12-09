import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { PreviewResult } from '../types'
import { buildEnrollStudentCard } from '@/lib/copilot/tools'
import { validateCopilotEnrollment } from '@/lib/copilot/enrollment'
import type { ToolContext } from '@/lib/copilot/context'
import { toolFailure, type ToolRunResult } from './result'

export const quickEnrollInput = z.object({
  firstName: z.string().describe('Student first name exactly as the user wrote it. Never invent or placeholder it.'),
  lastName: z.string().describe('Student last name exactly as the user wrote it.'),
  parentEmail: z.string().describe('Parent or guardian email address provided by the user.'),
  gradeLevel: z.string().optional().describe('Grade level if the user gave one, e.g. "Grade 3" or "Kindergarten".'),
})
export type QuickEnrollInput = z.infer<typeof quickEnrollInput>

const ASK_DETAILS =
  'Please include the student’s first and last name and a valid parent or guardian email in your enrollment request. You can also include the grade.'

export const quickEnrollTool = defineTool<QuickEnrollInput, PreviewResult, ToolRunResult, ToolContext>({
  name: 'quick_enroll',
  description:
    'Prepare enrollment of a new student, linked to a family by the parent email (the family is created if new), for the operator to confirm. ' +
    'Requires the real first name, last name and a valid parent email from the user. Scholarships, vouchers or discounts are not applied here; tell the user to set those up separately in Billing.',
  input: quickEnrollInput,
  roles: ['operator'],
  risk: 'low',
  kind: 'write',
  preview(input) {
    const card = buildEnrollStudentCard(input)
    return card ?? { reply: ASK_DETAILS }
  },
  async run(payload, ctx) {
    if (ctx.role !== 'operator') return toolFailure(403, 'Only school operators can enroll students.')
    const { details, error } = validateCopilotEnrollment((payload || {}) as Record<string, unknown>)
    if (!details) return toolFailure(400, error ?? 'Enter the student’s first and last name.')
    const { firstName, lastName, parentEmail, familyName, gradeLevel } = details

    let familyId = ''
    const { data: existing } = await ctx.admin
      .from('families')
      .select('id')
      .eq('school_id', ctx.schoolId)
      .eq('email', parentEmail)
      .maybeSingle()
    if (existing) {
      familyId = existing.id
    } else {
      const { data: created, error: famError } = await ctx.admin
        .from('families')
        .insert({ school_id: ctx.schoolId, name: familyName, email: parentEmail, status: 'active' })
        .select('id')
        .maybeSingle()
      if (famError || !created) throw new Error(`Failed to create family: ${famError?.message ?? 'no row returned'}`)
      familyId = created.id
    }

    const { data: student, error: studError } = await ctx.admin
      .from('students')
      .insert({
        school_id: ctx.schoolId,
        family_id: familyId,
        first_name: firstName,
        last_name: lastName,
        grade_level: gradeLevel,
        parent_name: familyName,
        parent_email: parentEmail,
        status: 'active',
        admission_status: 'admitted',
        enrollment_date: new Date().toISOString().split('T')[0],
      })
      .select('id, first_name, last_name')
      .maybeSingle()
    if (studError) throw new Error(`Failed to enroll student: ${studError.message}`)

    return {
      ok: true,
      message: `Student ${firstName} ${lastName} enrolled into ${familyName}.`,
      href: '/families',
      label: 'View in Families →',
      student,
    }
  },
})
