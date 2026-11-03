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
