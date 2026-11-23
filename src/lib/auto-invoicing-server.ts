import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  parseBillingCycle,
  calculateStudentTuition,
  isStudentInvoicedForCycle,
  type BillingCycle,
  type StudentBillingProfile,
  type PlanSummary,
  type ExistingInvoiceCheck,
} from '@/lib/auto-invoicing'
import { emailConfigured } from '@/lib/email'
import { emailInvoices } from '@/lib/invoice-mail-server'
import { serializeInvoiceWithLineItems, type InvoiceLineItem } from '@/lib/billing'

export type AutoInvoiceStudentPreview = {
  student_id: string
  student_name: string
  first_name: string
  last_name: string
  grade_level: string | null
  family_id: string
  parent_email: string
  parent_name: string
  amount: number
  base_amount: number
  currency: string
  plan_name: string | null
  description: string
  line_items?: InvoiceLineItem[]
  already_invoiced: boolean
  existing_invoice_id: string | null
}

export type AutoInvoicePreviewResult = {
  cycle: BillingCycle
  currency: string
  eligibleCount: number
  alreadyInvoicedCount: number
  totalAmount: number
  students: AutoInvoiceStudentPreview[]
}

export type AutoInvoiceGenerationOptions = {
  cycleMonth?: string
  dueDate?: string
  status?: 'draft' | 'open' | 'sent'
  origin?: string
}

export type AutoInvoiceGenerationResult = {
  success: boolean
  cycle: BillingCycle
  currency: string
  createdCount: number
  skippedCount: number
  invoices: Record<string, unknown>[]
  emailing: boolean
}

/**
 * Loads all active enrolled students, their active families, tuition plans,
 * and checks existing invoices to return an auto-invoice preview for the given cycle month.
 */
export async function getAutoInvoicePreview(
  admin: SupabaseClient,
  schoolId: string,
  cycleMonth?: string,
): Promise<AutoInvoicePreviewResult> {
  const cycle = parseBillingCycle(cycleMonth)

  // 1. Fetch school settings
  const { data: school } = await admin
    .from('schools')
    .select('id,currency,monthly_fee,time_zone')
    .eq('id', schoolId)
    .maybeSingle()

  const currency = (school?.currency || 'USD').toUpperCase()
  const schoolMonthlyFee = school?.monthly_fee ?? null

  // 2. Fetch tuition plans (graceful if table missing)
  let plans: PlanSummary[] = []
  const plansRes = await admin
    .from('tuition_plans')
    .select('id,name,amount,currency,is_active')
    .eq('school_id', schoolId)
    .eq('is_active', true)
  if (!plansRes.error && plansRes.data) {
    plans = plansRes.data.map((p) => ({
      id: p.id,
      name: p.name,
      amount: Number(p.amount) || 0,
      currency: p.currency,
      is_active: p.is_active,
    }))
  }

  // 3. Fetch school grades
  const gradeFees = new Map<string, number>()
  const gradesRes = await admin
    .from('school_grades')
    .select('id,admission_fee')
    .eq('school_id', schoolId)
    .eq('archived', false)
  if (!gradesRes.error && gradesRes.data) {
    for (const g of gradesRes.data) {
      if (g.admission_fee != null) gradeFees.set(g.id, Number(g.admission_fee))
    }
  }

  // 4. Fetch active families
  const { data: familyRows } = await admin
    .from('families')
    .select('id,name,email,status')
    .eq('school_id', schoolId)
    .eq('status', 'active')

  const familyMap = new Map<string, { id: string; name: string; email: string }>()
  for (const f of familyRows ?? []) {
    if (f.id && f.email) {
      familyMap.set(f.id, {
        id: f.id,
        name: f.name || 'Family',
        email: String(f.email).toLowerCase().trim(),
      })
    }
  }

  // 5. Fetch active enrolled students
  let studentsQuery = admin
    .from('students')
    .select(
      'id,first_name,last_name,family_id,grade_level,grade_id,tuition_plan_id,state_voucher_program,state_voucher_id,state_voucher_amount,sibling_discount_pct,status,admission_status',
    )
    .eq('school_id', schoolId)
    .eq('status', 'active')

  let studentsRes = await studentsQuery
  if (['42703', 'PGRST204'].includes(studentsRes.error?.code ?? '')) {
    // Fallback if newer columns don't exist yet
    studentsRes = (await admin
      .from('students')
      .select('id,first_name,last_name,family_id,grade_level,status')
      .eq('school_id', schoolId)
      .eq('status', 'active')) as unknown as typeof studentsRes
  }

  const students = (studentsRes.data ?? []) as StudentBillingProfile[]

  // 6. Fetch existing invoices covering this cycle to prevent duplicates
  const { data: existingInvoicesData } = await admin
    .from('invoices')
    .select('id,student_id,family_id,status,title,billing_period,period_start,period_end')
    .eq('school_id', schoolId)
    .neq('status', 'void')

  const existingInvoices = (existingInvoicesData ?? []) as ExistingInvoiceCheck[]

  const previewList: AutoInvoiceStudentPreview[] = []
  let eligibleCount = 0
  let alreadyInvoicedCount = 0
  let totalAmount = 0

  for (const student of students) {
    if (!student.family_id) continue
    const family = familyMap.get(student.family_id)
    if (!family) continue

    const tuition = calculateStudentTuition(student, plans, gradeFees, schoolMonthlyFee, 1000)
    const { invoiced, existingInvoiceId } = isStudentInvoicedForCycle(
      student.id,
      existingInvoices,
      cycle,
    )

    if (invoiced) {
      alreadyInvoicedCount++
    } else {
      eligibleCount++
      totalAmount = Math.round((totalAmount + tuition.amount) * 100) / 100
    }

    const studentName = `${student.first_name || ''} ${student.last_name || ''}`.trim() || 'Student'

    previewList.push({
      student_id: student.id,
      student_name: studentName,
      first_name: student.first_name,
      last_name: student.last_name,
      grade_level: student.grade_level || null,
      family_id: family.id,
      parent_email: family.email,
      parent_name: family.name,
      amount: tuition.amount,
      base_amount: tuition.baseAmount,
      currency,
      plan_name: tuition.planName,
      description: tuition.description,
      line_items: tuition.lineItems,
      already_invoiced: invoiced,
      existing_invoice_id: existingInvoiceId,
    })
  }

  return {
    cycle,
    currency,
    eligibleCount,
    alreadyInvoicedCount,
    totalAmount,
    students: previewList,
  }
}

/**
 * Auto-creates invoices for all eligible active students for the target billing cycle.
 * Prevents duplicate invoices for the same cycle.
 */
export async function generateAutoInvoices(
  admin: SupabaseClient,
  schoolId: string,
  options: AutoInvoiceGenerationOptions = {},
): Promise<AutoInvoiceGenerationResult> {
  const preview = await getAutoInvoicePreview(admin, schoolId, options.cycleMonth)
  const cycle = preview.cycle
  const dueDate = options.dueDate || cycle.defaultDueDate
  const targetStatus = options.status === 'open' || options.status === 'sent' ? 'sent' : 'draft'
  const now = new Date().toISOString()

  const eligible = preview.students.filter((s) => !s.already_invoiced && s.amount > 0)
  if (!eligible.length) {
    return {
      success: true,
      cycle,
      currency: preview.currency,
      createdCount: 0,
      skippedCount: preview.students.length,
      invoices: [],
      emailing: false,
    }
  }

  const rowsToInsert = eligible.map((s) => {
    const title = `Tuition — ${cycle.monthYear} — ${s.student_name}`
    let desc = `${s.description}\nCoverage Period: ${cycle.period_start} to ${cycle.period_end}`

    if (s.line_items && s.line_items.length > 0) {
      desc = serializeInvoiceWithLineItems(desc, s.line_items)
    }

    const row: Record<string, unknown> = {
      school_id: schoolId,
      student_id: s.student_id,
      family_id: s.family_id,
      parent_email: s.parent_email,
      title,
      description: desc,
      amount: s.amount,
      currency: preview.currency,
      due_date: dueDate,
      status: targetStatus,
      period_start: cycle.period_start,
      period_end: cycle.period_end,
      billing_period: cycle.billing_period,
      sent_at: targetStatus === 'sent' ? now : null,
      updated_at: now,
    }

    if (s.line_items && s.line_items.length > 0) {
      row.line_items = s.line_items
    }

    return row
  })

  let { data: created, error } = await admin
    .from('invoices')
    .insert(rowsToInsert)
    .select('*, students(first_name,last_name,grade_level)')

  if (error && (error.code === '42703' || error.message?.includes('line_items'))) {
    // Retry without line_items column if column does not exist
    const rowsWithoutCol = rowsToInsert.map(({ line_items, ...rest }) => rest)
    const retry = await admin
      .from('invoices')
      .insert(rowsWithoutCol)
      .select('*, students(first_name,last_name,grade_level)')
    created = retry.data
    error = retry.error
  }

  if (error) {
    throw new Error(`Failed to create auto-invoices: ${error.message}`)
  }

  const createdInvoices = created ?? []
  const emailing = targetStatus === 'sent' && emailConfigured()

  if (emailing && createdInvoices.length && options.origin) {
    const invoiceIds = createdInvoices.map((inv) => inv.id as string)
    // Email in background
    try {
      await emailInvoices(admin, schoolId, invoiceIds, 'new', options.origin)
    } catch (err) {
      console.error('[AutoInvoice] Error sending invoice emails:', err)
    }
  }

  return {
    success: true,
    cycle,
    currency: preview.currency,
    createdCount: createdInvoices.length,
    skippedCount: preview.alreadyInvoicedCount,
    invoices: createdInvoices,
    emailing,
  }
}
