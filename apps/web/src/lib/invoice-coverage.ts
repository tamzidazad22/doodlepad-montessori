const coverageDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function dateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function parseInvoiceCoverage(
  start: unknown,
  end: unknown,
): { period_start: string | null; period_end: string | null } | null {
  if ((start == null || start === '') && (end == null || end === '')) {
    return { period_start: null, period_end: null }
  }
  if (!dateOnly(start) || !dateOnly(end) || start > end) return null
  return { period_start: start, period_end: end }
}

export function monthlyInvoiceCoverage(period: string) {
  const end = new Date(`${period}T00:00:00Z`)
  end.setUTCMonth(end.getUTCMonth() + 1, 0)
  return { period_start: period, period_end: end.toISOString().slice(0, 10) }
}

export function invoiceCoverageLabel(invoice: { period_start?: string | null; period_end?: string | null }) {
  const { period_start: start, period_end: end } = invoice
  if (!dateOnly(start) || !dateOnly(end)) return null
  const format = (date: string) => coverageDate.format(new Date(`${date}T00:00:00Z`))
  return `Coverage Period: ${format(start)} – ${format(end)}`
}
