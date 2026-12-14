// Pure helpers for the parent portal: what to show a family and how to word it.

export type PortalSession = {
  id: string
  class_id: string
  student_ids: string[]
  starts_at: string
  ends_at: string
  timezone: string
  status: 'planned' | 'completed' | 'cancelled'
  title: string
  class_name: string
  assignments?: { id: string; title: string }[]
  resources?: any[]
  materials?: string
  meet_url?: string
}

export type PortalAttendance = {
  student_id: string
  session_id: string
  attendance: 'unknown' | 'present' | 'absent' | 'late' | 'excused'
  starts_at: string
}

export function greeting(hour: number) {
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

/** The first session for this child that has not finished yet and was not cancelled. */
export function nextSession(sessions: PortalSession[], studentId: string, now = new Date()) {
  return (
    sessions
      .filter(
        (s) =>
          s.student_ids.includes(studentId) &&
          s.status === 'planned' &&
          new Date(s.ends_at) > now,
      )
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0] ?? null
  )
}

const dayKey = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(iso),
  )

/** "Today, 10:00", "Tomorrow, 09:30", or "Wednesday, 09:30", in the session's own time zone. */
export function whenLabel(iso: string, timeZone: string, now = new Date()) {
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
  const day = dayKey(iso, timeZone)
  const today = dayKey(now.toISOString(), timeZone)
  const tomorrow = dayKey(new Date(now.getTime() + 86_400_000).toISOString(), timeZone)
  const name =
    day === today
      ? 'Today'
      : day === tomorrow
        ? 'Tomorrow'
        : new Intl.DateTimeFormat('en-GB', {
            timeZone,
            weekday: 'long',
            ...(new Date(iso).getTime() - now.getTime() > 6 * 86_400_000
              ? { day: 'numeric', month: 'short' }
              : {}),
          }).format(new Date(iso))
  return `${name}, ${time}`
}

export function timeRange(startIso: string, endIso: string, timeZone: string) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false })
  return `${f.format(new Date(startIso))}–${f.format(new Date(endIso))}`
}

/**
 * Recent attendance for one child. Sessions where attendance was never recorded ("unknown") are
 * left out, so the count only covers sessions the teacher actually marked. Late counts as attended.
 */
export function attendanceSummary(records: PortalAttendance[], studentId: string, limit = 10) {
  const marked = records
    .filter((r) => r.student_id === studentId && r.attendance !== 'unknown')
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
    .slice(0, limit)
  const attended = marked.filter((r) => r.attendance === 'present' || r.attendance === 'late').length
  return {
    total: marked.length,
    attended,
    late: marked.filter((r) => r.attendance === 'late').length,
    absent: marked.filter((r) => r.attendance === 'absent').length,
    excused: marked.filter((r) => r.attendance === 'excused').length,
  }
}

export type PortalInvoice = {
  id: string
  title: string
  amount: number | string
  currency: string | null
  due_date: string | null
  status: string
}

export type AttentionItem = {
  key: string
  text: string
  note: string
  href: string
  action: string
  primary?: boolean
}

const money = (amount: number | string, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(amount || 0))

const dayLabel = (due: string) =>
  new Date(`${due}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })

/**
 * What a family should do next: unanswered forms first, then open invoices (late ones first).
 * Only real tasks appear; an empty list means they are all caught up.
 */
export function attentionItems(input: {
  unansweredForms: number
  invoices: PortalInvoice[]
  today: string
  maxInvoices?: number
}): AttentionItem[] {
  const items: AttentionItem[] = []
  if (input.unansweredForms > 0)
    items.push({
      key: 'forms',
      text:
        input.unansweredForms === 1
          ? '1 form needs your answers'
          : `${input.unansweredForms} forms need your answers`,
      note: 'From your school',
      href: '/forms',
      action: 'Fill in',
      primary: true,
    })
  const open = input.invoices
    .filter((i) => i.status === 'sent')
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
    .slice(0, input.maxInvoices ?? 2)
  for (const invoice of open) {
    const late = Boolean(invoice.due_date) && (invoice.due_date as string) < input.today
    items.push({
      key: `invoice-${invoice.id}`,
      text: `${invoice.title}, ${money(invoice.amount, invoice.currency || 'USD')}`,
      note: invoice.due_date ? `${late ? 'Was due' : 'Due'} ${dayLabel(invoice.due_date)}` : 'Open invoice',
      href: '/parents/billing',
      action: 'View',
    })
  }
  return items
}

/** The chosen child's id if it belongs to this family, otherwise null (show everyone). */
export function pickChild(value: string | undefined, children: { id: string }[]) {
  return value && children.some((c) => c.id === value) ? value : null
}
