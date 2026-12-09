// Write tool: add a child to an existing family. Operator only.
//
// `run` calls addChildToFamily, the one add-child flow the product uses (src/lib/add-child-server.ts),
// so admission behavior is identical: a school with grades needs a grade, a grade with an admission
// fee leaves the child pending payment with an admission invoice, otherwise the child is admitted.
import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ActionCard } from '@/lib/copilot/tools'
import type { PreviewResult } from '../types'
import type { ToolContext } from '@/lib/copilot/context'
import { addChildToFamily } from '@/lib/add-child-server'
import { planAdmissions } from '@/lib/admission'
import { MAX_CHILDREN_PER_FAMILY, parseChild } from '@/lib/family-input'
import { siteOrigin } from '@/lib/site-origin'
import { cleanName, normalizeText } from '@/lib/copilot/lookup'
import { toolFailure, type ToolRunResult } from './result'

export const addChildToFamilyInput = z.object({
  familyId: z.uuid().describe('Id of an active family (from find_student_or_family). Never invent one.'),
  firstName: z.string().min(1).max(80).describe('Child first name exactly as the user wrote it. Never invent or placeholder it.'),
  lastName: z.string().min(1).max(80).describe('Child last name exactly as the user wrote it.'),
  gradeLevel: z.string().max(60).optional().describe('Grade name as the user said it, e.g. "Grade 3" or "Kindergarten". Required when the school has grades set up.'),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Optional date of birth as YYYY-MM-DD.'),
})
export type AddChildToFamilyInput = z.infer<typeof addChildToFamilyInput>

/** Stored card payload. The grade id is re-checked against the school's grades in `run`. */
const payloadSchema = z.object({
  familyId: z.uuid(),
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  gradeId: z.uuid().nullable().optional(),
  gradeLevel: z.string().max(60).nullable().optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
})

const MISSING_TABLE = ['42P01', 'PGRST205']

type GradeRow = { id: string; name: string; sort_order: number; admission_fee: number | null }

/** Names that are clearly placeholders or not names at all. */
function looksLikeName(value: string): boolean {
  const v = value.trim()
  return v.length > 0 && v.length <= 80 && /\p{L}/u.test(v) && !/[<>@\d]/.test(v)
}
const PLACEHOLDER = /^(?:student learner|new student|test student|child|student|unknown)$/i

const money = (currency: string, fee: number) => `${currency} ${fee.toFixed(2)}`

async function loadGrades(ctx: ToolContext): Promise<GradeRow[] | null> {
  const { data, error } = await ctx.admin
    .from('school_grades')
    .select('id,name,sort_order,admission_fee')
    .eq('school_id', ctx.schoolId)
    .eq('archived', false)
  if (error) return MISSING_TABLE.includes(error.code ?? '') ? [] : null
  return ((data || []) as Array<Record<string, unknown>>)
    .map((g) => ({
      id: String(g.id),
      name: String(g.name ?? ''),
      sort_order: Number(g.sort_order) || 0,
      admission_fee: g.admission_fee == null ? null : Number(g.admission_fee),
    }))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
}

function matchGrade(grades: GradeRow[], text: string | undefined): GradeRow | null {
  const wanted = normalizeText(text ?? '')
  if (!wanted) return null
  const exact = grades.find((g) => normalizeText(g.name) === wanted)
  if (exact) return exact
  const partial = grades.filter((g) => normalizeText(g.name).includes(wanted) || wanted.includes(normalizeText(g.name)))
  return partial.length === 1 ? partial[0] : null
}

async function siblingCheck(ctx: ToolContext, familyId: string, first: string, last: string): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { data, error } = await ctx.admin.from('students').select('id,first_name,last_name').eq('school_id', ctx.schoolId).eq('family_id', familyId)
  if (error) return { ok: false, status: 503, error: 'I could not check the family just now. Please try again in a moment.' }
  const rows = (data || []) as Array<{ first_name?: unknown; last_name?: unknown }>
  if (rows.length >= MAX_CHILDREN_PER_FAMILY)
    return { ok: false, status: 400, error: `A family can have up to ${MAX_CHILDREN_PER_FAMILY} children.` }
  const key = normalizeText(`${first} ${last}`)
  if (rows.some((r) => normalizeText(`${String(r.first_name ?? '')} ${String(r.last_name ?? '')}`) === key))
    return { ok: false, status: 409, error: `${cleanName(first)} ${cleanName(last)} is already a child in this family.` }
  return { ok: true }
}

export const addChildToFamilyTool = defineTool<AddChildToFamilyInput, PreviewResult, ToolRunResult, ToolContext>({
  name: 'add_child_to_family',
  description:
    'Prepare adding a child to an existing family, for the operator to confirm. Needs a familyId from find_student_or_family, the real first and last name, and a grade when the school has grades set up. ' +
    'A grade with an admission fee leaves the child pending payment with an admission invoice. To create a new family together with the child, use quick_enroll instead.',
  input: addChildToFamilyInput,
  roles: ['operator'],
  risk: 'low',
  kind: 'write',
  async preview(input, ctx) {
    if (ctx.role !== 'operator') return { reply: 'Only school operators can add children to a family.' }
    const family = ctx.school.families.find((f) => f.id === input.familyId)
    if (!family) return { reply: 'I could not find that family among your active families. Tell me the family name and I will look it up.' }
    const first = input.firstName.trim()
    const last = input.lastName.trim()
    if (!looksLikeName(first) || !looksLikeName(last) || PLACEHOLDER.test(first) || PLACEHOLDER.test(last) || PLACEHOLDER.test(`${first} ${last}`)) {
      return { reply: 'What are the child’s real first and last names?' }
    }
    const grades = await loadGrades(ctx)
    if (grades === null) return { reply: 'I could not check your grades just now. Please try again in a moment.' }
    let grade: GradeRow | null = null
    if (grades.length) {
      grade = matchGrade(grades, input.gradeLevel)
      if (!grade) {
        const names = grades.slice(0, 15).map((g) => cleanName(g.name)).join(', ')
        return {
          reply: input.gradeLevel
            ? `I could not match "${cleanName(input.gradeLevel)}" to one of your grades. Which grade should ${cleanName(first)} join? Your grades are ${names}.`
            : `Which grade should ${cleanName(first)} join? Your school sets grades up, so I need one of: ${names}.`,
        }
      }
    }
    const siblings = await siblingCheck(ctx, input.familyId, first, last)
    if (!siblings.ok) return { reply: siblings.error }

    const planned = planAdmissions([0], [grade?.id ?? null], grades)
    if (!planned.ok) return { reply: planned.error }
    const plan = planned.plans[0]
    const status =
      plan.status === 'pending_payment' && plan.fee != null
        ? `Pending payment: ${money(ctx.school.currency, plan.fee)} admission fee. An admission invoice is created for the family.`
        : 'Admitted right away (no admission fee).'
    const familyName = cleanName(family.name)
    const breakdown: NonNullable<ActionCard['breakdown']> = [
      { label: 'Family', value: familyName },
      { label: 'Child', value: `${cleanName(first)} ${cleanName(last)}` },
    ]
    const gradeText = grade ? cleanName(grade.name) : input.gradeLevel?.trim() ? cleanName(input.gradeLevel) : ''
    if (gradeText) breakdown.push({ label: 'Grade', value: gradeText })
    if (input.dateOfBirth) breakdown.push({ label: 'Date of birth', value: input.dateOfBirth })
    breakdown.push({ label: 'Admission', value: status })
    return {
      id: 'add_child_to_family',
      type: 'add_child_to_family',
      title: 'Add Child to Family',
      summary: `Add ${cleanName(first)} ${cleanName(last)} to ${familyName}.`,
      breakdown,
      confirmLabel: 'Add Child',
      payload: {
        familyId: input.familyId,
        firstName: first,
        lastName: last,
        gradeId: grade?.id ?? null,
        gradeLevel: gradeText || null,
        dateOfBirth: input.dateOfBirth ?? null,
      },
      successHref: '/families',
      successLabel: 'View in Families →',
    }
  },
  async run(payload, ctx) {
    if (ctx.role !== 'operator') return toolFailure(403, 'Only school operators can add children to a family.')
    const parsed = payloadSchema.safeParse(payload)
    if (!parsed.success) return toolFailure(400, 'Enter the child’s first and last name before adding.')
    const p = parsed.data
    if (!looksLikeName(p.firstName) || !looksLikeName(p.lastName) || PLACEHOLDER.test(p.firstName.trim()) || PLACEHOLDER.test(p.lastName.trim())) {
      return toolFailure(400, 'Enter the child’s real first and last name.')
    }
    const child = parseChild({
      first_name: p.firstName,
      last_name: p.lastName,
      grade_level: p.gradeLevel ?? '',
      date_of_birth: p.dateOfBirth ?? '',
    })
    if ('error' in child) return toolFailure(400, child.error)

    const { data: family, error } = await ctx.admin
      .from('families')
      .select('id,email,user_id,status')
      .eq('school_id', ctx.schoolId)
      .eq('id', p.familyId)
      .maybeSingle()
    if (error) return toolFailure(503, 'The family could not be checked. Try again.')
    if (!family || (family.status && family.status !== 'active')) return toolFailure(404, 'That family could not be found among your active families.')

    const siblings = await siblingCheck(ctx, p.familyId, p.firstName, p.lastName)
    if (!siblings.ok) return toolFailure(siblings.status, siblings.error)

    const added = await addChildToFamily(ctx.admin, {
      schoolId: ctx.schoolId,
      family: { id: family.id, email: family.email, user_id: family.user_id ?? null },
      child: child.child,
      gradeId: p.gradeId ?? null,
      origin: siteOrigin(''),
    })
    if (!added.ok) return toolFailure(added.status, added.error)

    const name = `${cleanName(p.firstName)} ${cleanName(p.lastName)}`
    const pending = added.status === 'pending_payment'
    return {
      ok: true,
      message: pending
        ? `${name} was added and is pending payment. An admission invoice was created for the family, and ${name} can join classes once it is paid.`
        : `${name} was added and is admitted.`,
      href: '/families',
      label: 'View in Families →',
      admissionStatus: added.status,
      invoiceCreated: added.invoiceId !== null,
      student: { id: added.student.id, first_name: added.student.first_name, last_name: added.student.last_name, admission_status: added.status },
    }
  },
})
