export type BillingInvoice = {
  status: 'draft' | 'sent' | 'paid' | 'void'
  amount: number | string
  currency: string | null
  due_date: string | null
  paid_at: string | null
}

export const BILLING_FILTERS = ['open', 'overdue', 'draft', 'paid', 'void'] as const
export type BillingFilter = (typeof BILLING_FILTERS)[number]

export const FILTER_LABELS: Record<BillingFilter, string> = {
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
export function summarize(invoices: BillingInvoice[], today = dayString()): CurrencyTotals[] {
  const month = today.slice(0, 7)
  const by = new Map<string, { outstanding: number; overdue: number; collected: number }>()
  for (const invoice of invoices) {
    const currency = (invoice.currency || 'USD').toUpperCase()
    const row = by.get(currency) ?? { outstanding: 0, overdue: 0, collected: 0 }
    if (invoice.status === 'sent') {
      row.outstanding += cents(invoice.amount)
      if (isOverdue(invoice, today)) row.overdue += cents(invoice.amount)
    }
    if (invoice.status === 'paid' && invoice.paid_at) {
      const paidOn = dayString(new Date(invoice.paid_at))
      if (paidOn.slice(0, 7) === month) row.collected += cents(invoice.amount)
    }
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
  discountType?: 'none' | 'military' | 'sibling' | 'staff' | 'sliding_scale' | 'financial_aid' | 'custom'
  discountLabel?: string
  discountAmount?: number
  discountPercent?: number
  voucherProgram?: 'none' | 'ma_eec' | 'fl_step_up_pep' | 'fl_fes_ua' | 'private_scholarship' | 'custom'
  voucherName?: string
  voucherReference?: string
  voucherAmount?: number
  prorationAmount?: number
  prorationNote?: string
}

export type TuitionCalculationResult = {
  baseAmount: number
  discountDeduction: number
  voucherDeduction: number
  proration: number
  finalAmount: number
  breakdownText: string
}

export function calculateTuitionBreakdown(params: TuitionCalculationParams): TuitionCalculationResult {
  const base = Math.max(0, Number(params.baseTuition) || 0)
  let discountDeduction = 0

  if (params.discountType && params.discountType !== 'none') {
    if (params.discountPercent && params.discountPercent > 0) {
      discountDeduction = Math.round(((base * params.discountPercent) / 100) * 100) / 100
    } else if (params.discountAmount && params.discountAmount > 0) {
      discountDeduction = Math.min(base, Number(params.discountAmount))
    }
  }

  let voucherDeduction = 0
  if (params.voucherProgram && params.voucherProgram !== 'none' && params.voucherAmount) {
    voucherDeduction = Math.max(0, Number(params.voucherAmount) || 0)
  }

  const proration = Number(params.prorationAmount) || 0
  const finalAmount = Math.max(0, Math.round((base - discountDeduction - voucherDeduction + proration) * 100) / 100)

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

  if (discountDeduction > 0) {
    const defaultDiscountLabel =
      params.discountType === 'military'
        ? 'Active-Duty Military Discount'
        : params.discountType === 'sibling'
          ? 'Sibling Discount'
          : params.discountType === 'staff'
            ? 'Staff / Guide Discount'
            : params.discountType === 'sliding_scale'
              ? 'Indexed Sliding-Scale Adjustment'
              : params.discountType === 'financial_aid'
                ? 'Need-Based Financial Aid'
                : 'Discount'

    const label = params.discountLabel || defaultDiscountLabel
    const pctStr = params.discountPercent ? ` (${params.discountPercent}%)` : ''
    lines.push(`• ${label}${pctStr}: -$${discountDeduction.toFixed(2)}`)
  }

  if (voucherDeduction > 0) {
    const defaultVoucherName =
      params.voucherProgram === 'ma_eec'
        ? 'Massachusetts EEC State Childcare Voucher'
        : params.voucherProgram === 'fl_step_up_pep'
          ? 'Florida Step Up / PEP Scholarship'
          : params.voucherProgram === 'fl_fes_ua'
            ? 'Florida FES-UA Unique Abilities Scholarship'
            : params.voucherProgram === 'private_scholarship'
              ? 'Private Foundation Scholarship'
              : 'State / Scholarship Voucher Credit'

    const vName = params.voucherName || defaultVoucherName
    const refStr = params.voucherReference ? ` (Ref: ${params.voucherReference.trim()})` : ''
    lines.push(`• ${vName}${refStr}: -$${voucherDeduction.toFixed(2)}`)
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
    proration,
    finalAmount,
    breakdownText: lines.join('\n'),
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
    students?: { first_name?: string; last_name?: string; grade_level?: string | null } | null
  }>,
  familyByEmail: Map<string, string>,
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
  ]

  const escapeCsv = (val: unknown) => {
    if (val === null || val === undefined) return '""'
    const str = String(val).replace(/"/g, '""')
    return `"${str}"`
  }

  const rows = invoices.map((inv) => {
    const familyName = familyByEmail.get(inv.parent_email?.toLowerCase() || '') || ''
    const studentName = inv.students ? `${inv.students.first_name || ''} ${inv.students.last_name || ''}`.trim() : ''
    return [
      escapeCsv(inv.id),
      escapeCsv(familyName),
      escapeCsv(inv.parent_email),
      escapeCsv(studentName),
      escapeCsv(inv.title),
      escapeCsv(inv.description || ''),
      escapeCsv(Number(inv.amount || 0).toFixed(2)),
      escapeCsv((inv.currency || 'USD').toUpperCase()),
      escapeCsv(inv.status),
      escapeCsv(inv.due_date || ''),
      escapeCsv(inv.paid_at || ''),
      escapeCsv(inv.payment_method || ''),
      escapeCsv(inv.payment_reference || ''),
      escapeCsv(inv.created_at || ''),
    ].join(',')
  })

  return [headers.map(escapeCsv).join(','), ...rows].join('\r\n')
}
