// Pure rules for the monthly draft invoices. Billing day is fixed: the 1st of each month.

export const GENERATE_FROM_DAY = 25

export type BillingChild = { first_name: string; last_name: string }

/** yyyy-mm-dd of the 1st of the month after `today` (a yyyy-mm-dd string). */
export function nextBillingPeriod(today: string) {
  const [year, month] = today.split('-').map(Number)
  const next = month === 12 ? [year + 1, 1] : [year, month + 1]
  return `${next[0]}-${String(next[1]).padStart(2, '0')}-01`
}

/**
 * True when the monthly job should prepare drafts for the coming 1st: from the 25th on, so the
 * operator has days to review before the due date. A family that just joined is drafted at once.
 */
export const isGenerationDay = (today: string) => Number(today.slice(8, 10)) >= GENERATE_FROM_DAY

export function periodLabel(period: string) {
  const [year, month] = period.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  )
}

/** Today's date in the school's time zone, as yyyy-mm-dd. */
export function schoolToday(timeZone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

const cents = (amount: number) => Math.round(amount * 100)

/** The draft for one family: a line per child at the school's fee. Null when nothing is owed. */
export function buildDraftInvoice(
  children: BillingChild[],
  monthlyFee: number | null,
  currency: string,
  period: string,
) {
  if (!monthlyFee || monthlyFee <= 0 || children.length === 0) return null
  const fee = cents(monthlyFee)
  const label = periodLabel(period)
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(monthlyFee)
  return {
    title: `Tuition for ${label}`,
    description: children
      .map((c) => `${`${c.first_name} ${c.last_name}`.trim()}: ${money}`)
      .join('\n'),
    amount: (fee * children.length) / 100,
    currency,
    due_date: period,
    billing_period: period,
  }
}
