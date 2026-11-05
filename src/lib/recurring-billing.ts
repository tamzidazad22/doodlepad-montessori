// Pure rules for the monthly draft invoices. Billing day is fixed: the 1st of each month.

/** The day of the month drafts start, unless the school picks another. */
export const GENERATE_FROM_DAY = 25
export const GENERATION_DAYS = { min: 1, max: 28 } as const

export type BillingChild = { first_name: string; last_name: string }

/** yyyy-mm-dd of the 1st of the month after `today` (a yyyy-mm-dd string). */
export function nextBillingPeriod(today: string) {
  const [year, month] = today.split('-').map(Number)
  const next = month === 12 ? [year + 1, 1] : [year, month + 1]
  return `${next[0]}-${String(next[1]).padStart(2, '0')}-01`
}

/**
 * True when the monthly job should prepare drafts for the coming 1st: from the school's chosen day
 * (the 25th unless changed) on, so the operator has days to review before the due date. A family
 * that just joined is drafted at once.
 */
export const isGenerationDay = (today: string, fromDay: number = GENERATE_FROM_DAY) =>
  Number(today.slice(8, 10)) >= fromDay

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

/**
 * The draft for one family: a line per child at the school's fee. With no fee set the amounts are
 * 0, so the operator fills them in before sending. Null only when the family has no children.
 */
export function buildDraftInvoice(
  children: BillingChild[],
  monthlyFee: number | null,
  currency: string,
  period: string,
) {
  if (children.length === 0) return null
  const perChild = monthlyFee && monthlyFee > 0 ? monthlyFee : 0
  const fee = cents(perChild)
  const label = periodLabel(period)
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(perChild)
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
