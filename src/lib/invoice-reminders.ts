// When automatic invoice reminders go out. Dates are yyyy-mm-dd in the school's time zone.

export const DUE_SOON_DAYS = 3
export const OVERDUE_AFTER_DAYS = 3

/** Adds whole days to a yyyy-mm-dd date. */
export function addDays(day: string, days: number) {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/**
 * Which automatic reminder an open invoice is due for today, or null. A reminder goes out once:
 * "due soon" in the last few days before the due date, "overdue" a few days after it. An invoice
 * sent less than a day ago is left alone, so a family is not emailed twice in one day.
 */
export function reminderDue(
  invoice: {
    due_date: string | null
    sent_at: string | null
    due_reminder_at: string | null
    overdue_reminder_at: string | null
  },
  today: string,
  now = new Date(),
): 'due_soon' | 'overdue' | null {
  const due = invoice.due_date
  if (!due) return null
  if (invoice.sent_at && now.getTime() - new Date(invoice.sent_at).getTime() < 24 * 3_600_000) return null
  if (due <= addDays(today, -OVERDUE_AFTER_DAYS))
    return invoice.overdue_reminder_at ? null : 'overdue'
  if (due >= today && due <= addDays(today, DUE_SOON_DAYS))
    return invoice.due_reminder_at ? null : 'due_soon'
  return null
}
