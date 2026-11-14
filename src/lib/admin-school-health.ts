export interface InvoiceLike {
  id?: string
  school_id: string
  amount: number | string
  status: string
  paid_at?: string | null
  due_date?: string | null
  created_at?: string | null
}

export interface ActivityLike {
  school_id: string
  timestamp?: string | null
  created_at?: string | null
  date?: string | null
}

/**
 * Formats a numeric currency amount into standard USD currency string ($X,XXX).
 */
export function formatCurrency(amount: number): string {
  const safeAmount = isNaN(amount) ? 0 : amount
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(safeAmount)
}

/**
 * Calculates 30-day MRR for a school by summing paid invoices within the last 30 days.
 */
export function calculateSchoolMrr(
  invoices: InvoiceLike[],
  schoolId: string,
  now: Date = new Date(),
): { mrr: string; mrrAmount: number } {
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  const paidLast30Days = invoices.filter((inv) => {
    if (inv.school_id !== schoolId) return false
    if (inv.status !== 'paid') return false

    const dateStr = inv.paid_at || inv.created_at
    if (!dateStr) return false

    const paidDate = new Date(dateStr)
    if (isNaN(paidDate.getTime())) return false

    return paidDate.getTime() >= thirtyDaysAgo.getTime() && paidDate.getTime() <= now.getTime()
  })

  const mrrAmount = paidLast30Days.reduce((sum, inv) => {
    const val = typeof inv.amount === 'number' ? inv.amount : parseFloat(String(inv.amount))
    return sum + (isNaN(val) ? 0 : val)
  }, 0)

  return {
    mrr: formatCurrency(mrrAmount),
    mrrAmount,
  }
}

/**
 * Counts unpaid/sent invoices whose due date has passed.
 */
export function calculateOverdueInvoices(
  invoices: InvoiceLike[],
  schoolId: string,
  now: Date = new Date(),
): number {
  const todayYmd = now.toISOString().split('T')[0]

  return invoices.filter((inv) => {
    if (inv.school_id !== schoolId) return false
    if (inv.status !== 'sent') return false
    if (!inv.due_date) return false

    // Compare date strings directly or via Date parse
    const dueDate = new Date(inv.due_date)
    if (isNaN(dueDate.getTime())) {
      return inv.due_date < todayYmd
    }

    return dueDate.getTime() < now.getTime() || inv.due_date < todayYmd
  }).length
}

/**
 * Computes the most recent activity timestamp across daily feed entries and attendance records.
 */
export function calculateLastActivityAt(inputs: {
  feedItems?: ActivityLike[]
  attendanceItems?: ActivityLike[]
  schoolId: string
}): string | null {
  const { feedItems = [], attendanceItems = [], schoolId } = inputs

  const timestamps: number[] = []

  for (const item of feedItems) {
    if (item.school_id !== schoolId) continue
    const dateStr = item.timestamp || item.created_at
    if (dateStr) {
      const t = new Date(dateStr).getTime()
      if (!isNaN(t)) timestamps.push(t)
    }
  }

  for (const item of attendanceItems) {
    if (item.school_id !== schoolId) continue
    const dateStr = item.created_at || (item.date ? `${item.date}T12:00:00Z` : null)
    if (dateStr) {
      const t = new Date(dateStr).getTime()
      if (!isNaN(t)) timestamps.push(t)
    }
  }

  if (timestamps.length === 0) return null

  const maxTimestamp = Math.max(...timestamps)
  return new Date(maxTimestamp).toISOString()
}
