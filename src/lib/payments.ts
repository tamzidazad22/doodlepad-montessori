// Explicitly supported invoice currencies. All use two decimal places.
export const PAYMENT_CURRENCIES = ['USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD'] as const
export function paymentAmount(amount: unknown, currency: string) {
  if (!(PAYMENT_CURRENCIES as readonly string[]).includes(currency.toUpperCase()))
    throw new Error('Choose a supported billing currency.')
  const value = Number(amount)
  const minor = Math.round(value * 100)
  if (
    !Number.isFinite(value) ||
    minor <= 0 ||
    minor > 99999999 ||
    Math.abs(value * 100 - minor) > 0.000001
  )
    throw new Error('Enter a positive amount with at most two decimal places.')
  return minor
}
export function literalEmail(email: string) {
  return email.replace(/[\\%_]/g, '\\$&')
}
export function invoiceBalanceDue(invoice: { amount: unknown; offline_paid_amount?: unknown }) {
  const invoiceCents = Math.round(Number(invoice.amount) * 100)
  const offlineCents = Math.round(Number(invoice.offline_paid_amount ?? 0) * 100)
  return Math.max(0, invoiceCents - offlineCents) / 100
}

export function paymentMatches(
  session: {
    payment_status: string
    amount_total: number | null
    currency: string | null
    metadata: Record<string, string> | null
    client_reference_id: string | null
  },
  invoice: { id: string; school_id: string; amount: unknown; offline_paid_amount?: unknown; currency: string },
) {
  return (
    session.payment_status === 'paid' &&
    session.metadata?.invoice_id === invoice.id &&
    session.metadata?.school_id === invoice.school_id &&
    session.client_reference_id === invoice.id &&
    session.currency?.toUpperCase() === invoice.currency.toUpperCase() &&
    session.amount_total === paymentAmount(invoiceBalanceDue(invoice), invoice.currency)
  )
}

export function parentInvoice<T extends Record<string, unknown>>(invoice: T) {
  const visible = { ...invoice }
  delete visible.payment_note
  delete visible.payment_recorded_by
  return visible
}
