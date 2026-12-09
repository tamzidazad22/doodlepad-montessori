export type BillingInvoice = {
  status: 'draft' | 'sent' | 'paid' | 'void'
  amount: number | string
  offline_paid_amount?: number | string | null
  currency: string | null
  due_date: string | null
  paid_at: string | null
}

export const BILLING_FILTERS = ['all', 'open', 'overdue', 'draft', 'paid', 'void'] as const
export type BillingFilter = (typeof BILLING_FILTERS)[number]

export const FILTER_LABELS: Record<BillingFilter, string> = {
  all: 'All',
  open: 'Open',
  overdue: 'Overdue',
  draft: 'Drafts',
  paid: 'Paid',
  void: 'Void',
}

/** yyyy-mm-dd in the viewer's own time zone. */
export const dayString = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** An open invoice whose due date is before today. */
export const isOverdue = (invoice: BillingInvoice, today = dayString()) =>
  invoice.status === 'sent' && Boolean(invoice.due_date) && (invoice.due_date as string) < today

/** "Open" holds every unpaid sent invoice, late ones included; "Overdue" narrows to the late ones. */
export function matchesFilter(invoice: BillingInvoice, filter: BillingFilter, today = dayString()) {
  if (filter === 'all') return true
  if (filter === 'open') return invoice.status === 'sent'
  if (filter === 'overdue') return isOverdue(invoice, today)
  return invoice.status === filter
}

export function countByFilter(invoices: BillingInvoice[], today = dayString()) {
  return Object.fromEntries(
    BILLING_FILTERS.map((f) => [f, invoices.filter((i) => matchesFilter(i, f, today)).length]),
  ) as Record<BillingFilter, number>
}

export type CurrencyTotals = { currency: string; outstanding: number; overdue: number; collected: number }

const cents = (amount: number | string) => Math.round(Number(amount || 0) * 100)

/**
 * Money totals per currency, in major units. Currencies are never added together.
 * `collected` is what was paid in the same month as `today`.
 */
export function summarize(
  invoices: BillingInvoice[],
  today = dayString(),
  offlinePayments?: { amount: number; currency: string | null; paid_at: string }[],
): CurrencyTotals[] {
  const month = today.slice(0, 7)
  const by = new Map<string, { outstanding: number; overdue: number; collected: number }>()
  for (const invoice of invoices) {
    const currency = (invoice.currency || 'USD').toUpperCase()
    const row = by.get(currency) ?? { outstanding: 0, overdue: 0, collected: 0 }
    if (invoice.status === 'sent') {
      const remaining = cents(invoice.amount) - cents(invoice.offline_paid_amount ?? 0)
      row.outstanding += remaining
      if (isOverdue(invoice, today)) row.overdue += remaining
    }
    if (invoice.status === 'paid' && invoice.paid_at) {
      const paidOn = dayString(new Date(invoice.paid_at))
      if (paidOn.slice(0, 7) === month) {
        row.collected += cents(invoice.amount) - (offlinePayments ? cents(invoice.offline_paid_amount ?? 0) : 0)
      }
    }
    by.set(currency, row)
  }
  for (const payment of offlinePayments ?? []) {
    if (payment.paid_at.slice(0, 7) !== month) continue
    const currency = (payment.currency || 'USD').toUpperCase()
    const row = by.get(currency) ?? { outstanding: 0, overdue: 0, collected: 0 }
    row.collected += cents(payment.amount)
    by.set(currency, row)
  }
  return [...by.entries()]
    .map(([currency, v]) => ({
      currency,
      outstanding: v.outstanding / 100,
      overdue: v.overdue / 100,
      collected: v.collected / 100,
    }))
    .filter((t) => t.outstanding || t.overdue || t.collected)
    .sort((a, b) => a.currency.localeCompare(b.currency))
}

export type InvoiceSortField = 'due_date' | 'created_at' | 'amount' | 'family' | 'status'
export type InvoiceSortDirection = 'asc' | 'desc'

export function sortInvoices<
  T extends {
    due_date: string | null
    created_at?: string
    amount: number | string
    status: string
    parent_email?: string
  },
>(
  invoices: T[],
  sortBy: InvoiceSortField,
  direction: InvoiceSortDirection = 'asc',
  familyByEmail?: Map<string, string>,
): T[] {
  const dir = direction === 'asc' ? 1 : -1
  return [...invoices].sort((a, b) => {
    switch (sortBy) {
      case 'due_date': {
        const da = a.due_date || '9999-99-99'
        const db = b.due_date || '9999-99-99'
        return da.localeCompare(db) * dir
      }
      case 'created_at': {
        const ca = a.created_at || ''
        const cb = b.created_at || ''
        return ca.localeCompare(cb) * dir
      }
      case 'amount': {
        const na = Number(a.amount || 0)
        const nb = Number(b.amount || 0)
        return (na - nb) * dir
      }
      case 'family': {
        const fa = familyByEmail?.get(a.parent_email?.toLowerCase() || '') || a.parent_email || ''
        const fb = familyByEmail?.get(b.parent_email?.toLowerCase() || '') || b.parent_email || ''
        return fa.localeCompare(fb) * dir
      }
      case 'status': {
        return a.status.localeCompare(b.status) * dir
      }
      default:
        return 0
    }
  })
}

export function searchInvoices<
  T extends {
    title?: string
    description?: string | null
    parent_email?: string
    payment_reference?: string | null
    students?: { first_name?: string; last_name?: string } | null
  },
>(invoices: T[], query: string, familyByEmail?: Map<string, string>): T[] {
  const q = query.trim().toLowerCase()
  if (!q) return invoices
  return invoices.filter((inv) => {
    const family = (familyByEmail?.get(inv.parent_email?.toLowerCase() || '') || '').toLowerCase()
    const email = (inv.parent_email || '').toLowerCase()
    const title = (inv.title || '').toLowerCase()
    const desc = (inv.description || '').toLowerCase()
    const ref = (inv.payment_reference || '').toLowerCase()
    const student = `${inv.students?.first_name || ''} ${inv.students?.last_name || ''}`.toLowerCase()

    return (
      family.includes(q) ||
      email.includes(q) ||
      title.includes(q) ||
      desc.includes(q) ||
      ref.includes(q) ||
      student.includes(q)
    )
  })
}

export type TuitionCalculationParams = {
  baseTuition: number
  period?: 'monthly' | 'annual' | 'term' | 'one_time'

  // Multi-item recipe toggles & inputs
  enableMilitaryDiscount?: boolean
  militaryDiscountPercent?: number // e.g. 15
  militaryDiscountAmount?: number

  enableSiblingDiscount?: boolean
  siblingDiscountPercent?: number // e.g. 10
  siblingDiscountAmount?: number

  enableStateScholarship?: boolean
  scholarshipProgram?: 'fl_step_up_pep' | 'fl_fes_ua' | 'ma_eec' | 'private_scholarship' | 'custom'
  scholarshipName?: string
  scholarshipReference?: string
  scholarshipAmount?: number

  enableSupplyKitFee?: boolean
  supplyKitFeeAmount?: number // e.g. 75
  supplyKitFeeDescription?: string

  enableProration?: boolean
  prorationAmount?: number
  prorationNote?: string

  // Legacy single-item fields
  discountType?: 'none' | 'military' | 'sibling' | 'staff' | 'sliding_scale' | 'financial_aid' | 'custom'
  discountLabel?: string
  discountAmount?: number
  discountPercent?: number
  voucherProgram?: 'none' | 'ma_eec' | 'fl_step_up_pep' | 'fl_fes_ua' | 'private_scholarship' | 'custom'
  voucherName?: string
  voucherReference?: string
  voucherAmount?: number
}

export type TuitionCalculationResult = {
  baseAmount: number
  discountDeduction: number
  voucherDeduction: number
  feeAmount: number
  proration: number
  finalAmount: number
  breakdownText: string
}

export function calculateTuitionBreakdown(params: TuitionCalculationParams): TuitionCalculationResult {
  const base = Math.max(0, Number(params.baseTuition) || 0)

  // 1. Military discount
  let militaryDeduction = 0
  const isMilitary = Boolean(params.enableMilitaryDiscount || params.discountType === 'military')
  if (isMilitary) {
    const pct = params.militaryDiscountPercent ?? (params.discountType === 'military' ? params.discountPercent : undefined)
    const amt = params.militaryDiscountAmount ?? (params.discountType === 'military' ? params.discountAmount : undefined)
    if (pct && pct > 0) {
      militaryDeduction = Math.round(((base * pct) / 100) * 100) / 100
    } else if (amt && amt > 0) {
      militaryDeduction = Math.min(base, Number(amt))
    }
  }

  // 2. Sibling discount
  let siblingDeduction = 0
  const isSibling = Boolean(params.enableSiblingDiscount || params.discountType === 'sibling')
  if (isSibling) {
    const pct = params.siblingDiscountPercent ?? (params.discountType === 'sibling' ? params.discountPercent : undefined)
    const amt = params.siblingDiscountAmount ?? (params.discountType === 'sibling' ? params.discountAmount : undefined)
    if (pct && pct > 0) {
      siblingDeduction = Math.round(((base * pct) / 100) * 100) / 100
    } else if (amt && amt > 0) {
      siblingDeduction = Math.min(base, Number(amt))
    }
  }

  // 3. Other legacy discount
  let otherDiscountDeduction = 0
  if (!isMilitary && !isSibling && params.discountType && params.discountType !== 'none') {
    if (params.discountPercent && params.discountPercent > 0) {
      otherDiscountDeduction = Math.round(((base * params.discountPercent) / 100) * 100) / 100
    } else if (params.discountAmount && params.discountAmount > 0) {
      otherDiscountDeduction = Math.min(base, Number(params.discountAmount))
    }
  }

  const discountDeduction = Math.round((militaryDeduction + siblingDeduction + otherDiscountDeduction) * 100) / 100

  // 4. Voucher / Scholarship
  let voucherDeduction = 0
  const hasVoucher = Boolean(
    params.enableStateScholarship ||
    (params.voucherProgram && params.voucherProgram !== 'none')
  )
  if (hasVoucher) {
    const vAmt = params.scholarshipAmount ?? params.voucherAmount ?? 0
    voucherDeduction = Math.max(0, Number(vAmt) || 0)
  }

  // 5. Tactile Materials & Supply Kit Fee
  let feeAmount = 0
  const hasFee = Boolean(params.enableSupplyKitFee || (params.supplyKitFeeAmount && params.supplyKitFeeAmount > 0))
  if (hasFee) {
    feeAmount = Math.max(0, Number(params.supplyKitFeeAmount ?? 75) || 0)
  }

  // 6. Proration
  const proration = Number(params.prorationAmount) || 0

  const finalAmount = Math.max(0, Math.round((base - discountDeduction - voucherDeduction + feeAmount + proration) * 100) / 100)

  const lines: string[] = ['Tuition Calculation Breakdown:']
  const periodLabel =
    params.period === 'annual'
      ? 'Annual'
      : params.period === 'term'
        ? 'Term'
        : params.period === 'one_time'
          ? 'One-Time'
          : 'Monthly'

  lines.push(`• Base Tuition (${periodLabel}): $${base.toFixed(2)}`)

  if (militaryDeduction > 0) {
    const pct = params.militaryDiscountPercent ?? (params.discountType === 'military' ? params.discountPercent : undefined)
    const pctStr = pct ? ` (${pct}%)` : ''
    lines.push(`• Active-Duty Military Discount${pctStr}: -$${militaryDeduction.toFixed(2)}`)
  }

  if (siblingDeduction > 0) {
    const pct = params.siblingDiscountPercent ?? (params.discountType === 'sibling' ? params.discountPercent : undefined)
    const pctStr = pct ? ` (${pct}%)` : ''
    lines.push(`• Sibling Discount${pctStr}: -$${siblingDeduction.toFixed(2)}`)
  }

  if (otherDiscountDeduction > 0) {
    const defaultDiscountLabel =
      params.discountType === 'staff'
        ? 'Staff / Guide Discount'
        : params.discountType === 'sliding_scale'
          ? 'Indexed Sliding-Scale Adjustment'
          : params.discountType === 'financial_aid'
            ? 'Need-Based Financial Aid'
            : 'Discount'
    const label = params.discountLabel || defaultDiscountLabel
    const pctStr = params.discountPercent ? ` (${params.discountPercent}%)` : ''
    lines.push(`• ${label}${pctStr}: -$${otherDiscountDeduction.toFixed(2)}`)
  }

  if (voucherDeduction > 0) {
    const prog = params.scholarshipProgram || params.voucherProgram
    const defaultVoucherName =
      prog === 'ma_eec'
        ? 'Massachusetts EEC State Childcare Voucher'
        : prog === 'fl_step_up_pep'
          ? 'Florida Step Up / PEP Scholarship'
          : prog === 'fl_fes_ua'
            ? 'Florida FES-UA Unique Abilities Scholarship'
            : prog === 'private_scholarship'
              ? 'Private Foundation Scholarship'
              : 'State / Scholarship Voucher Credit'

    const vName = params.scholarshipName || params.voucherName || defaultVoucherName
    const ref = (params.scholarshipReference || params.voucherReference || '').trim()
    const refStr = ref ? ` (Ref: ${ref})` : ''
    lines.push(`• ${vName}${refStr}: -$${voucherDeduction.toFixed(2)}`)
  }

  if (feeAmount > 0) {
    const feeDesc = params.supplyKitFeeDescription || 'Quarterly Tactile Materials & Supply Kit Fee'
    lines.push(`• ${feeDesc}: +$${feeAmount.toFixed(2)}`)
  }

  if (proration !== 0) {
    const sign = proration > 0 ? '+' : '-'
    const absVal = Math.abs(proration).toFixed(2)
    const noteStr = params.prorationNote ? ` (${params.prorationNote.trim()})` : ''
    lines.push(`• Proration / Schedule Adjustment${noteStr}: ${sign}$${absVal}`)
  }

  lines.push('--------------------------------------------------')
  lines.push(`Total Family Due: $${finalAmount.toFixed(2)}`)

  return {
    baseAmount: base,
    discountDeduction,
    voucherDeduction,
    feeAmount,
    proration,
    finalAmount,
    breakdownText: lines.join('\n'),
  }
}

export type InvoiceLineItem = {
  id: string
  description: string
  amount: number // positive = charge/fee, negative = discount/scholarship
  kind: 'tuition' | 'discount' | 'scholarship' | 'fee' | 'proration'
}

export function sumLineItems(items: InvoiceLineItem[]): number {
  return Math.round(items.reduce((sum, item) => sum + item.amount, 0) * 100) / 100
}

export function buildTuitionRecipe(params: TuitionCalculationParams): InvoiceLineItem[] {
  const result = calculateTuitionBreakdown(params)
  const items: InvoiceLineItem[] = []

  const periodLabel =
    params.period === 'annual'
      ? 'Annual'
      : params.period === 'term'
        ? 'Term'
        : params.period === 'one_time'
          ? 'One-Time'
          : 'Monthly'

  items.push({
    id: 'base_tuition',
    description: `Base Tuition (${periodLabel})`,
    amount: result.baseAmount,
    kind: 'tuition',
  })

  // Military discount
  const isMilitary = Boolean(params.enableMilitaryDiscount || params.discountType === 'military')
  if (isMilitary) {
    const pct = params.militaryDiscountPercent ?? (params.discountType === 'military' ? params.discountPercent : undefined)
    const amt = params.militaryDiscountAmount ?? (params.discountType === 'military' ? params.discountAmount : undefined)
    let deduction = 0
    if (pct && pct > 0) {
      deduction = Math.round(((result.baseAmount * pct) / 100) * 100) / 100
    } else if (amt && amt > 0) {
      deduction = Math.min(result.baseAmount, Number(amt))
    }
    if (deduction > 0) {
      const pctStr = pct ? ` (${pct}%)` : ''
      items.push({
        id: 'discount_military',
        description: `Active-Duty Military Discount${pctStr}`,
        amount: -deduction,
        kind: 'discount',
      })
    }
  }

  // Sibling discount
  const isSibling = Boolean(params.enableSiblingDiscount || params.discountType === 'sibling')
  if (isSibling) {
    const pct = params.siblingDiscountPercent ?? (params.discountType === 'sibling' ? params.discountPercent : undefined)
    const amt = params.siblingDiscountAmount ?? (params.discountType === 'sibling' ? params.discountAmount : undefined)
    let deduction = 0
    if (pct && pct > 0) {
      deduction = Math.round(((result.baseAmount * pct) / 100) * 100) / 100
    } else if (amt && amt > 0) {
      deduction = Math.min(result.baseAmount, Number(amt))
    }
    if (deduction > 0) {
      const pctStr = pct ? ` (${pct}%)` : ''
      items.push({
        id: 'discount_sibling',
        description: `Sibling Discount${pctStr}`,
        amount: -deduction,
        kind: 'discount',
      })
    }
  }

  // Other legacy discounts
  if (!isMilitary && !isSibling && params.discountType && params.discountType !== 'none' && result.discountDeduction > 0) {
    const defaultDiscountLabel =
      params.discountType === 'staff'
        ? 'Staff / Guide Discount'
        : params.discountType === 'sliding_scale'
          ? 'Indexed Sliding-Scale Adjustment'
          : params.discountType === 'financial_aid'
            ? 'Need-Based Financial Aid'
            : 'Discount'
    const label = params.discountLabel || defaultDiscountLabel
    const pctStr = params.discountPercent ? ` (${params.discountPercent}%)` : ''
    items.push({
      id: 'discount',
      description: `${label}${pctStr}`,
      amount: -result.discountDeduction,
      kind: 'discount',
    })
  }

  // State Scholarship / Voucher
  const isScholarship = Boolean(
    params.enableStateScholarship ||
    (params.voucherProgram && params.voucherProgram !== 'none')
  )
  if (isScholarship) {
    const prog = params.scholarshipProgram || params.voucherProgram
    const defaultVoucherName =
      prog === 'ma_eec'
        ? 'Massachusetts EEC State Childcare Voucher'
        : prog === 'fl_step_up_pep'
          ? 'Florida Step Up / PEP Scholarship'
          : prog === 'fl_fes_ua'
            ? 'Florida FES-UA Unique Abilities Scholarship'
            : prog === 'private_scholarship'
              ? 'Private Foundation Scholarship'
              : 'State / Scholarship Voucher Credit'

    const vName = params.scholarshipName || params.voucherName || defaultVoucherName
    const ref = (params.scholarshipReference || params.voucherReference || '').trim()
    const refStr = ref ? ` (Ref: ${ref})` : ''
    const amount = params.scholarshipAmount ?? params.voucherAmount ?? result.voucherDeduction
    if (amount > 0) {
      items.push({
        id: 'scholarship',
        description: `${vName}${refStr}`,
        amount: -amount,
        kind: 'scholarship',
      })
    }
  }

  // Tactile Materials & Supply Kit Fee
  const isFee = Boolean(params.enableSupplyKitFee || (params.supplyKitFeeAmount && params.supplyKitFeeAmount > 0))
  if (isFee) {
    const feeAmt = params.supplyKitFeeAmount ?? 75
    if (feeAmt > 0) {
      items.push({
        id: 'supply_kit_fee',
        description: params.supplyKitFeeDescription || 'Quarterly Tactile Materials & Supply Kit Fee',
        amount: feeAmt,
        kind: 'fee',
      })
    }
  }

  // Proration
  const isProration = Boolean(params.enableProration || (params.prorationAmount && params.prorationAmount !== 0))
  if (isProration) {
    const proAmt = Number(params.prorationAmount) || 0
    if (proAmt !== 0) {
      const noteStr = params.prorationNote?.trim() ? ` (${params.prorationNote.trim()})` : ''
      items.push({
        id: 'proration',
        description: `Proration / Schedule Adjustment${noteStr}`,
        amount: proAmt,
        kind: 'proration',
      })
    }
  }

  return items
}

export const LINE_ITEMS_MARKER = '<!--LINE_ITEMS:'
export const LINE_ITEMS_END = ':END_LINE_ITEMS-->'

export function serializeInvoiceWithLineItems(
  description: string | null | undefined,
  lineItems: InvoiceLineItem[] | null | undefined,
): string {
  const baseDesc = (description || '').replace(/<!--LINE_ITEMS:[\s\S]*?:END_LINE_ITEMS-->/g, '').trim()
  if (!lineItems || lineItems.length === 0) return baseDesc
  const payload = JSON.stringify(lineItems)
  const meta = `${LINE_ITEMS_MARKER}${payload}${LINE_ITEMS_END}`
  return baseDesc ? `${baseDesc}\n\n${meta}` : meta
}

export function parseInvoiceLineItems(invoice: {
  line_items?: InvoiceLineItem[] | null
  description?: string | null
}): InvoiceLineItem[] {
  if (Array.isArray(invoice.line_items) && invoice.line_items.length > 0) {
    return invoice.line_items
  }
  if (invoice.description && invoice.description.includes(LINE_ITEMS_MARKER)) {
    try {
      const start = invoice.description.indexOf(LINE_ITEMS_MARKER) + LINE_ITEMS_MARKER.length
      const end = invoice.description.indexOf(LINE_ITEMS_END, start)
      if (end > start) {
        const json = invoice.description.slice(start, end)
        const parsed = JSON.parse(json)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch {}
  }
  return []
}

export function cleanInvoiceDescription(description: string | null | undefined): string {
  if (!description) return ''
  return description.replace(/<!--LINE_ITEMS:[\s\S]*?:END_LINE_ITEMS-->/g, '').trim()
}

export type OperatorInvoice = {
  id: string
  student_id?: string | null
  parent_email: string
  title: string
  description: string | null
  amount: number | string
  currency?: string | null
  due_date: string | null
  period_start?: string | null
  period_end?: string | null
  credit_applied_amount?: number | null
  status: 'draft' | 'sent' | 'paid' | 'void' | string
  paid_at?: string | null
  stripe_checkout_session_id?: string | null
  last_reminder_at?: string | null
  offline_paid_amount?: number | null
  payment_reference?: string | null
  payment_note?: string | null
  payment_method?: string | null
  receipt_url?: string | null
  created_at?: string
  line_items?: InvoiceLineItem[] | null
  students?: { first_name?: string; last_name?: string; grade_level?: string | null } | null
}

export type FinancialMetrics = {
  grossBilled: number
  discountsGranted: number
  netBilled: number
  totalPaid: number
  totalOutstanding: number
  voucherCredits: number
}

export function calculateFinancialMetrics(invoices: OperatorInvoice[]): FinancialMetrics {
  let grossBilled = 0
  let discountsGranted = 0
  let netBilled = 0
  let totalPaid = 0
  let totalOutstanding = 0
  let voucherCredits = 0

  for (const inv of invoices) {
    if (inv.status === 'void') continue

    const invAmount = Number(inv.amount || 0)
    const items = parseInvoiceLineItems(inv)

    if (items && items.length > 0) {
      let invGross = 0
      let invDiscounts = 0

      for (const item of items) {
        const itemAmt = Number(item.amount || 0)
        if (itemAmt > 0) {
          invGross += itemAmt
        } else if (itemAmt < 0) {
          const absAmt = Math.abs(itemAmt)
          invDiscounts += absAmt
          if (item.kind === 'scholarship') {
            voucherCredits += absAmt
          }
        }
      }

      grossBilled += invGross
      discountsGranted += invDiscounts
      netBilled += Math.max(0, invGross - invDiscounts)
    } else {
      grossBilled += invAmount
      netBilled += invAmount
    }

    if (inv.status === 'paid') {
      totalPaid += invAmount
    } else if (inv.status === 'sent') {
      const offline = Number(inv.offline_paid_amount || 0)
      const balance = Math.max(0, invAmount - offline)
      totalOutstanding += balance
      if (offline > 0) {
        totalPaid += offline
      }
    }
  }

  return {
    grossBilled: Math.round(grossBilled * 100) / 100,
    discountsGranted: Math.round(discountsGranted * 100) / 100,
    netBilled: Math.round(netBilled * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    totalOutstanding: Math.round(totalOutstanding * 100) / 100,
    voucherCredits: Math.round(voucherCredits * 100) / 100,
  }
}

export function exportInvoicesCsv(
  invoices: Array<{
    id: string
    parent_email: string
    title: string
    description: string | null
    amount: number | string
    currency: string | null
    due_date: string | null
    status: string
    paid_at: string | null
    payment_method?: string | null
    payment_reference?: string | null
    created_at?: string
    line_items?: InvoiceLineItem[] | null
    students?: { first_name?: string; last_name?: string; grade_level?: string | null } | null
  }>,
  familyByEmail?: Map<string, string> | null,
): string {
  const headers = [
    'Invoice ID',
    'Family Name',
    'Parent Email',
    'Student',
    'Title',
    'Description',
    'Amount',
    'Currency',
    'Status',
    'Due Date',
    'Paid At',
    'Payment Method',
    'Payment Reference',
    'Created At',
    'Gross Tuition',
    'Discounts & Scholarships',
    'Fees',
    'Line Items Breakdown',
  ]

  const escapeCsv = (val: unknown) => {
    if (val === null || val === undefined) return '""'
    const str = String(val).replace(/"/g, '""')
    return `"${str}"`
  }

  const rows = invoices.map((inv) => {
    const familyName = familyByEmail?.get?.(inv.parent_email?.toLowerCase() || '') || ''
    const studentName = inv.students ? `${inv.students.first_name || ''} ${inv.students.last_name || ''}`.trim() : ''
    
    const items = parseInvoiceLineItems(inv)
    let grossTuition = 0
    let discountsAndScholarships = 0
    let fees = 0
    const itemSummaries: string[] = []

    if (items && items.length > 0) {
      for (const item of items) {
        const amt = Number(item.amount || 0)
        const formattedAmt = amt >= 0 ? `+$${amt.toFixed(2)}` : `-$${Math.abs(amt).toFixed(2)}`
        itemSummaries.push(`${item.description}: ${formattedAmt}`)
        if (item.kind === 'tuition') {
          grossTuition += amt
        } else if (item.kind === 'discount' || item.kind === 'scholarship') {
          discountsAndScholarships += Math.abs(amt)
        } else if (item.kind === 'fee') {
          fees += amt
        } else if (amt > 0) {
          grossTuition += amt
        } else if (amt < 0) {
          discountsAndScholarships += Math.abs(amt)
        }
      }
    } else {
      grossTuition = Number(inv.amount || 0)
    }

    const lineItemsBreakdown = itemSummaries.join('; ')

    return [
      escapeCsv(inv.id),
      escapeCsv(familyName),
      escapeCsv(inv.parent_email),
      escapeCsv(studentName),
      escapeCsv(inv.title),
      escapeCsv(cleanInvoiceDescription(inv.description || '')),
      escapeCsv(Number(inv.amount || 0).toFixed(2)),
      escapeCsv((inv.currency || 'USD').toUpperCase()),
      escapeCsv(inv.status),
      escapeCsv(inv.due_date || ''),
      escapeCsv(inv.paid_at || ''),
      escapeCsv(inv.payment_method || ''),
      escapeCsv(inv.payment_reference || ''),
      escapeCsv(inv.created_at || ''),
      escapeCsv(grossTuition.toFixed(2)),
      escapeCsv(discountsAndScholarships.toFixed(2)),
      escapeCsv(fees.toFixed(2)),
      escapeCsv(lineItemsBreakdown),
    ].join(',')
  })

  return [headers.map(escapeCsv).join(','), ...rows].join('\r\n')
}

export type VoucherClaimRecord = {
  invoiceId: string
  parentEmail: string
  familyName: string
  studentName: string
  program: string
  programLabel: string
  reference: string
  voucherAmount: number
  parentDueAmount: number
  currency: string
  dueDate: string | null
  status: string
  createdAt: string
}

export type SplitPaySummary = {
  totalParentBilled: number
  totalVoucherClaims: number
  claimsByProgram: Record<string, { label: string; count: number; totalAmount: number }>
  claims: VoucherClaimRecord[]
}

/**
 * Parses the voucher program, case reference, and voucher amount from an invoice description
 * formatted by calculateTuitionBreakdown.
 */
export function extractVoucherClaimFromDescription(description: string | null | undefined): {
  program: string
  programLabel: string
  reference: string
  voucherAmount: number
} | null {
  if (!description) return null

  // Pattern: • <Program Label> (Ref: <Reference>): -$<Amount>
  // e.g.: • Massachusetts EEC State Childcare Voucher (Ref: EEC-2026-88): -$650.00
  // e.g.: • Florida Step Up / PEP Scholarship: -$750.00
  const match = description.match(
    /•\s*([A-Za-z0-9\s/–—-]+?)(?:\s*\((?:Ref:\s*)?([^)]+)\))?:\s*-\$([0-9]+(?:\.[0-9]{2})?)/i,
  )

  if (!match) return null

  const rawLabel = match[1].trim()
  const reference = (match[2] || '').trim()
  const voucherAmount = Number(match[3]) || 0

  if (voucherAmount <= 0) return null

  let program = 'state_voucher'
  const lower = rawLabel.toLowerCase()
  if (lower.includes('massachusetts') || lower.includes('eec')) {
    program = 'ma_eec'
  } else if (lower.includes('step up') || lower.includes('pep')) {
    program = 'fl_step_up_pep'
  } else if (lower.includes('fes-ua') || lower.includes('unique abilities')) {
    program = 'fl_fes_ua'
  } else if (lower.includes('private')) {
    program = 'private_scholarship'
  }

  return {
    program,
    programLabel: rawLabel,
    reference,
    voucherAmount,
  }
}

/**
 * Calculates dual-sided split-pay metrics: aggregating parent copay balances
 * and parallel state/scholarship remittance claims (e.g. Massachusetts EEC, Florida Step Up).
 */
export function calculateSplitPaySummary<
  T extends {
    id: string
    parent_email: string
    description?: string | null
    amount: number | string
    currency?: string | null
    due_date?: string | null
    status: string
    created_at?: string
    students?: { first_name?: string; last_name?: string } | null
  },
>(invoices: T[], familyByEmail: Map<string, string> = new Map()): SplitPaySummary {
  let totalParentBilled = 0
  let totalVoucherClaims = 0
  const claimsByProgram: Record<string, { label: string; count: number; totalAmount: number }> = {}
  const claims: VoucherClaimRecord[] = []

  for (const inv of invoices) {
    if (inv.status === 'void') continue
    const parentDue = Math.round(Number(inv.amount || 0) * 100) / 100
    totalParentBilled = Math.round((totalParentBilled + parentDue) * 100) / 100

    const voucherInfo = extractVoucherClaimFromDescription(inv.description)
    if (voucherInfo && voucherInfo.voucherAmount > 0) {
      totalVoucherClaims = Math.round((totalVoucherClaims + voucherInfo.voucherAmount) * 100) / 100

      if (!claimsByProgram[voucherInfo.program]) {
        claimsByProgram[voucherInfo.program] = {
          label: voucherInfo.programLabel,
          count: 0,
          totalAmount: 0,
        }
      }
      claimsByProgram[voucherInfo.program].count += 1
      claimsByProgram[voucherInfo.program].totalAmount =
        Math.round((claimsByProgram[voucherInfo.program].totalAmount + voucherInfo.voucherAmount) * 100) / 100

      const familyName = familyByEmail.get(inv.parent_email?.toLowerCase() || '') || ''
      const studentName = inv.students
        ? `${inv.students.first_name || ''} ${inv.students.last_name || ''}`.trim()
        : ''

      claims.push({
        invoiceId: inv.id,
        parentEmail: inv.parent_email,
        familyName,
        studentName,
        program: voucherInfo.program,
        programLabel: voucherInfo.programLabel,
        reference: voucherInfo.reference,
        voucherAmount: voucherInfo.voucherAmount,
        parentDueAmount: parentDue,
        currency: (inv.currency || 'USD').toUpperCase(),
        dueDate: inv.due_date || null,
        status: inv.status,
        createdAt: inv.created_at || new Date().toISOString(),
      })
    }
  }

  return {
    totalParentBilled,
    totalVoucherClaims,
    claimsByProgram,
    claims,
  }
}

/**
 * Generates an RFC-4180 CSV export of state voucher remittance claims
 * ready for state agencies (Massachusetts EEC, Florida Step Up / PEP) or accountants.
 */
export function exportVoucherClaimsCsv(claims: VoucherClaimRecord[]): string {
  const headers = [
    'Claim ID',
    'Invoice ID',
    'Voucher Program',
    'Case / Reference #',
    'Student Name',
    'Parent Email',
    'Family Name',
    'Voucher Claim Amount',
    'Parent Due Amount',
    'Currency',
    'Due Date',
    'Invoice Status',
    'Created At',
  ]

  const escapeCsv = (val: unknown) => {
    if (val === null || val === undefined) return '""'
    const str = String(val).replace(/"/g, '""')
    return `"${str}"`
  }

  const rows = claims.map((c, index) => [
    escapeCsv(`CLM-${String(index + 1).padStart(4, '0')}`),
    escapeCsv(c.invoiceId),
    escapeCsv(c.programLabel),
    escapeCsv(c.reference),
    escapeCsv(c.studentName),
    escapeCsv(c.parentEmail),
    escapeCsv(c.familyName),
    escapeCsv(c.voucherAmount.toFixed(2)),
    escapeCsv(c.parentDueAmount.toFixed(2)),
    escapeCsv(c.currency),
    escapeCsv(c.dueDate || ''),
    escapeCsv(c.status),
    escapeCsv(c.createdAt),
  ])

  return [headers.map(escapeCsv).join(','), ...rows.map((r) => r.join(','))].join('\r\n')
}

export type InvoiceCategory = 'Tuition' | 'Materials/Activity' | 'Field Trip'

/**
 * Classifies an invoice into clear microschool billing categories based on title/description keywords:
 * - "Field Trip": field trips, excursions, camp, zoo visits, museum outings.
 * - "Materials/Activity": supplies, materials, art kits, activity fees, books, lab fees.
 * - "Tuition": tuition terms, monthly tuition, enrollment fees, or default.
 */
export function classifyInvoiceCategory(invoice: {
  title?: string | null
  description?: string | null
}): InvoiceCategory {
  const text = `${invoice.title || ''} ${invoice.description || ''}`.toLowerCase()

  if (
    text.includes('field trip') ||
    text.includes('excursion') ||
    text.includes('zoo') ||
    text.includes('museum') ||
    text.includes('outing') ||
    text.includes('camp') ||
    text.includes('planetarium')
  ) {
    return 'Field Trip'
  }

  if (
    text.includes('material') ||
    text.includes('supplies') ||
    text.includes('supply') ||
    text.includes('activity') ||
    text.includes('activities') ||
    text.includes('art kit') ||
    text.includes('lab fee') ||
    text.includes('curriculum') ||
    text.includes('textbook') ||
    text.includes('workbook') ||
    text.includes('uniform')
  ) {
    return 'Materials/Activity'
  }

  return 'Tuition'
}

/**
 * Calculates how many whole days an invoice is overdue relative to reference date (today).
 * Returns positive integer for overdue days (e.g. 5 days overdue -> 5).
 * Returns 0 if due today or not overdue, or if due_date is missing / status is not 'sent'.
 */
export function calculateOverdueDays(
  invoice: { due_date: string | null; status?: string },
  today = dayString(),
): number {
  if (!invoice.due_date || (invoice.status && invoice.status !== 'sent')) return 0
  const due = new Date(`${invoice.due_date}T00:00:00Z`).getTime()
  const ref = new Date(`${today}T00:00:00Z`).getTime()
  const diffDays = Math.floor((ref - due) / (1000 * 60 * 60 * 24))
  return diffDays > 0 ? diffDays : 0
}

/**
 * Calculates days remaining until the invoice due date.
 * Returns positive integer for days in the future (e.g. due in 3 days -> 3).
 * Returns 0 if due today or past due, or if no due_date.
 */
export function calculateDaysUntilDue(
  invoice: { due_date: string | null },
  today = dayString(),
): number {
  if (!invoice.due_date) return 0
  const due = new Date(`${invoice.due_date}T00:00:00Z`).getTime()
  const ref = new Date(`${today}T00:00:00Z`).getTime()
  const diffDays = Math.floor((due - ref) / (1000 * 60 * 60 * 24))
  return diffDays > 0 ? diffDays : 0
}

export type DueStatusVariant = 'paid' | 'overdue' | 'due' | 'neutral'

export type InvoiceDueStatus = {
  label: string
  badgeText: string
  variant: DueStatusVariant
  overdueDays: number
  daysUntilDue: number
}

/**
 * Determines clean status pill metadata for an invoice:
 * - Emerald badge for "Paid"
 * - High-contrast red badge for "Overdue" (e.g. "Overdue (3 days)" or "Overdue")
 * - Slate badge for "Due in X days" (or "Due today")
 */
export function getInvoiceDueStatus(
  invoice: { status: string; due_date: string | null },
  today = dayString(),
): InvoiceDueStatus {
  if (invoice.status === 'paid') {
    return {
      label: 'Paid',
      badgeText: 'Paid',
      variant: 'paid',
      overdueDays: 0,
      daysUntilDue: 0,
    }
  }

  if (!invoice.due_date) {
    return {
      label: 'No due date',
      badgeText: 'No due date',
      variant: 'neutral',
      overdueDays: 0,
      daysUntilDue: 0,
    }
  }

  const overdue = calculateOverdueDays(invoice, today)
  if (overdue > 0) {
    return {
      label: `Overdue by ${overdue} ${overdue === 1 ? 'day' : 'days'}`,
      badgeText: overdue === 1 ? 'Overdue (1 day)' : `Overdue (${overdue} days)`,
      variant: 'overdue',
      overdueDays: overdue,
      daysUntilDue: 0,
    }
  }

  const daysRemaining = calculateDaysUntilDue(invoice, today)
  if (daysRemaining === 0) {
    return {
      label: 'Due today',
      badgeText: 'Due today',
      variant: 'due',
      overdueDays: 0,
      daysUntilDue: 0,
    }
  }

  return {
    label: `Due in ${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'}`,
    badgeText: `Due in ${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'}`,
    variant: 'due',
    overdueDays: 0,
    daysUntilDue: daysRemaining,
  }
}

/**
 * Resolves a reliable receipt URL for an invoice.
 * - For paid invoices with a valid receipt_url (e.g. Stripe checkout receipt), returns that URL.
 * - For paid invoices without an external receipt_url (e.g. offline recorded payment), generates
 *   the school portal internal printable receipt path (`/parents/billing/receipt/${invoice.id}`).
 * - For unpaid or draft/void invoices, returns null since no receipt is generated.
 * - Rejects insecure schemes (e.g. javascript:).
 */
export function getInvoiceReceiptUrl(invoice: {
  id: string
  status: string
  receipt_url?: string | null
}): string | null {
  if (invoice.status !== 'paid') return null

  if (invoice.receipt_url && typeof invoice.receipt_url === 'string') {
    const trimmed = invoice.receipt_url.trim()
    if (
      (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) &&
      !trimmed.toLowerCase().startsWith('javascript:')
    ) {
      return trimmed
    }
  }

  return `/parents/billing/receipt/${encodeURIComponent(invoice.id)}`
}


