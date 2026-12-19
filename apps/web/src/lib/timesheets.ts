/**
 * Doodlepad Microschools - Staff Hours & Timesheet Engine
 * 
 * Supports automated session hours derivation from scheduled learning sessions,
 * aggregation across teaching/prep/meeting categories, overtime calculations (>40 hrs/week),
 * proration, and gross pay estimation.
 */

export type TimeCategory =
  | 'teaching'
  | 'prep'
  | 'meeting'
  | 'field_trip'
  | 'admin'
  | 'farm'
  | 'media'
  | 'substitute'
  | 'professional_development'

export const NON_INSTRUCTIONAL_CATEGORIES = [
  'admin',
  'farm',
  'media',
  'substitute',
  'professional_development',
] as const satisfies readonly TimeCategory[]

export const TIME_CATEGORY_LABELS: Record<TimeCategory, string> = {
  teaching: 'Teaching',
  prep: 'Prep',
  meeting: 'Meeting',
  field_trip: 'Field Trip',
  admin: 'Admin',
  farm: 'Farm',
  media: 'Media',
  substitute: 'Substitutes',
  professional_development: 'Professional Development',
}

export type TimesheetStatus = 'draft' | 'submitted' | 'approved' | 'exported'

export interface TimeEntry {
  id: string
  staffId: string
  staffName?: string
  date: string // YYYY-MM-DD
  category: TimeCategory
  hours: number
  hourlyRate?: number
  notes?: string
  sessionId?: string
}

export interface StaffTimesheet {
  staffId: string
  staffName: string
  role: string
  payPeriodStart: string
  payPeriodEnd: string
  regularHours: number
  prepHours: number
  totalHours: number
  grossPay: number
  status: TimesheetStatus
  // Detailed breakdown
  overtimeHours?: number
  teachingHours?: number
  meetingHours?: number
  fieldTripHours?: number
  adminHours?: number
  farmHours?: number
  mediaHours?: number
  substituteHours?: number
  professionalDevelopmentHours?: number
  hourlyRate?: number
  overtimeRate?: number
  entries?: TimeEntry[]
}

export interface SessionRecord {
  id: string
  starts_at: string
  ends_at: string
  guide_ids?: string[] | null
  guide_id?: string | null
  teacher_id?: string | null
  staff_id?: string | null
  status?: string | null
  activity_snapshot?: { title?: string; name?: string } | null
  title?: string | null
  name?: string | null
}

export type PayPeriodType = 'current_week' | 'last_week' | 'biweekly' | 'monthly'

/**
 * Calculates duration in decimal hours between startsAt and endsAt.
 * Handles invalid timestamps and negative intervals safely.
 */
export function calculateSessionDurationHours(
  startsAt: string | Date,
  endsAt: string | Date
): number {
  const start = new Date(startsAt).getTime()
  const end = new Date(endsAt).getTime()
  if (isNaN(start) || isNaN(end) || end <= start) return 0
  const hours = (end - start) / (1000 * 60 * 60)
  return Math.round(hours * 100) / 100
}

/**
 * Derives teaching hours automatically from scheduled learning sessions
 * where the guide was assigned.
 */
export function calculateTeachingHoursFromSessions(
  sessions: SessionRecord[],
  staffId?: string,
  options?: {
    hourlyRate?: number
    staffName?: string
    startDate?: string
    endDate?: string
  }
): TimeEntry[] {
  if (!Array.isArray(sessions)) return []
  const entries: TimeEntry[] = []

  for (const session of sessions) {
    if (!session || !session.starts_at || !session.ends_at) continue
    if (session.status === 'cancelled') continue

    // If staffId is specified, check if staffId is assigned to this session
    if (staffId) {
      const isAssigned =
        (Array.isArray(session.guide_ids) && session.guide_ids.includes(staffId)) ||
        session.guide_id === staffId ||
        session.teacher_id === staffId ||
        session.staff_id === staffId

      if (!isAssigned) continue
    }

    const duration = calculateSessionDurationHours(session.starts_at, session.ends_at)
    if (duration <= 0) continue

    const dateStr =
      typeof session.starts_at === 'string'
        ? session.starts_at.slice(0, 10)
        : new Date(session.starts_at).toISOString().slice(0, 10)

    if (options?.startDate && dateStr < options.startDate) continue
    if (options?.endDate && dateStr > options.endDate) continue

    const title =
      session.activity_snapshot?.title ||
      session.activity_snapshot?.name ||
      session.title ||
      session.name ||
      'Teaching Session'

    const assignedStaffId =
      staffId ||
      (Array.isArray(session.guide_ids) && session.guide_ids[0]) ||
      session.guide_id ||
      session.teacher_id ||
      'unassigned'

    entries.push({
      id: `session-${session.id}${staffId ? `-${staffId}` : ''}`,
      staffId: assignedStaffId,
      staffName: options?.staffName,
      date: dateStr,
      category: 'teaching',
      hours: duration,
      hourlyRate: options?.hourlyRate,
      notes: title,
      sessionId: session.id,
    })
  }

  return entries
}

/**
 * Parses a YYYY-MM-DD date string safely in local time to avoid UTC-midnight timezone shifts.
 */
function parseLocalDate(dateStr: string): Date {
  const parts = dateStr.slice(0, 10).split('-')
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10)
    const m = parseInt(parts[1], 10) - 1
    const d = parseInt(parts[2], 10)
    return new Date(y, m, d)
  }
  return new Date(dateStr)
}

/**
 * Computes date ranges (YYYY-MM-DD) for common payroll cycles.
 */
export function getPayPeriodRange(
  periodType: PayPeriodType,
  referenceDate: Date | string = new Date()
): { start: string; end: string; label: string } {
  const ref = typeof referenceDate === 'string' ? parseLocalDate(referenceDate) : new Date(referenceDate)
  // Ensure valid date
  const validRef = isNaN(ref.getTime()) ? new Date() : ref
  const d = new Date(validRef.getFullYear(), validRef.getMonth(), validRef.getDate())

  const format = (dt: Date) => {
    const y = dt.getFullYear()
    const m = String(dt.getMonth() + 1).padStart(2, '0')
    const day = String(dt.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  if (periodType === 'current_week') {
    // Current Monday to Sunday
    const day = d.getDay() // 0 = Sun, 1 = Mon
    const diffToMon = day === 0 ? -6 : 1 - day
    const mon = new Date(d)
    mon.setDate(d.getDate() + diffToMon)
    const sun = new Date(mon)
    sun.setDate(mon.getDate() + 6)
    return {
      start: format(mon),
      end: format(sun),
      label: `Current Week (${format(mon)} - ${format(sun)})`,
    }
  }

  if (periodType === 'last_week') {
    // Previous Monday to Sunday
    const day = d.getDay()
    const diffToLastMon = (day === 0 ? -6 : 1 - day) - 7
    const lastMon = new Date(d)
    lastMon.setDate(d.getDate() + diffToLastMon)
    const lastSun = new Date(lastMon)
    lastSun.setDate(lastMon.getDate() + 6)
    return {
      start: format(lastMon),
      end: format(lastSun),
      label: `Last Week (${format(lastMon)} - ${format(lastSun)})`,
    }
  }

  if (periodType === 'biweekly') {
    // Two full weeks ending on recent Sunday
    const day = d.getDay()
    const diffToMon = day === 0 ? -6 : 1 - day
    const thisMon = new Date(d)
    thisMon.setDate(d.getDate() + diffToMon)
    const startMon = new Date(thisMon)
    startMon.setDate(thisMon.getDate() - 7) // Starts Monday 2 weeks ago
    const endSun = new Date(thisMon)
    endSun.setDate(thisMon.getDate() + 6) // Ends Sunday this week
    return {
      start: format(startMon),
      end: format(endSun),
      label: `Bi-Weekly (${format(startMon)} - ${format(endSun)})`,
    }
  }

  // Monthly: 1st of month to last of month
  const firstDay = new Date(d.getFullYear(), d.getMonth(), 1)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  return {
    start: format(firstDay),
    end: format(lastDay),
    label: `Monthly (${format(firstDay)} - ${format(lastDay)})`,
  }
}

export interface AggregateTimesheetOptions {
  staffId: string
  staffName: string
  role?: string
  payPeriodStart: string
  payPeriodEnd: string
  hourlyRate?: number
  overtimeRate?: number
  overtimeThreshold?: number // Default: 40 hours per week
  status?: TimesheetStatus
  prorationFactor?: number // Multiplier for proration (e.g. 0.5 for half period)
  salaryBase?: number // Optional base salary for exempt/salaried proration
}

/**
 * Combines automated session hours with manual prep/meeting logs for a given pay period.
 * Handles proration, overtime threshold (>40 hrs/week), and gross pay calculation.
 */
export function aggregateTimesheet(
  entries: TimeEntry[],
  options: AggregateTimesheetOptions
): StaffTimesheet {
  const {
    staffId,
    staffName,
    role = 'Lead Guide',
    payPeriodStart,
    payPeriodEnd,
    hourlyRate = 35,
    overtimeThreshold = 40,
    status = 'draft',
    prorationFactor,
    salaryBase,
  } = options

  const overtimeRate =
    options.overtimeRate !== undefined
      ? options.overtimeRate
      : Math.round(hourlyRate * 1.5 * 100) / 100

  // Filter entries belonging to this staffId and within pay period
  const staffEntries = entries.filter((entry) => {
    if (entry.staffId !== staffId) return false
    if (entry.date && payPeriodStart && entry.date < payPeriodStart) return false
    if (entry.date && payPeriodEnd && entry.date > payPeriodEnd) return false
    return true
  })

  let prepHours = 0
  let teachingHours = 0
  let meetingHours = 0
  let fieldTripHours = 0
  let adminHours = 0
  let farmHours = 0
  let mediaHours = 0
  let substituteHours = 0
  let professionalDevelopmentHours = 0

  for (const entry of staffEntries) {
    const hrs = typeof entry.hours === 'number' && !isNaN(entry.hours) ? entry.hours : 0
    switch (entry.category) {
      case 'prep':
        prepHours += hrs
        break
      case 'teaching':
        teachingHours += hrs
        break
      case 'meeting':
        meetingHours += hrs
        break
      case 'field_trip':
        fieldTripHours += hrs
        break
      case 'admin':
        adminHours += hrs
        break
      case 'farm':
        farmHours += hrs
        break
      case 'media':
        mediaHours += hrs
        break
      case 'substitute':
        substituteHours += hrs
        break
      case 'professional_development':
        professionalDevelopmentHours += hrs
        break
      default:
        prepHours += hrs
        break
    }
  }

  prepHours = Math.round(prepHours * 100) / 100
  teachingHours = Math.round(teachingHours * 100) / 100
  meetingHours = Math.round(meetingHours * 100) / 100
  fieldTripHours = Math.round(fieldTripHours * 100) / 100
  adminHours = Math.round(adminHours * 100) / 100
  farmHours = Math.round(farmHours * 100) / 100
  mediaHours = Math.round(mediaHours * 100) / 100
  substituteHours = Math.round(substituteHours * 100) / 100
  professionalDevelopmentHours = Math.round(professionalDevelopmentHours * 100) / 100

  const totalHours = Math.round((teachingHours + prepHours + meetingHours + fieldTripHours + adminHours + farmHours + mediaHours + substituteHours + professionalDevelopmentHours) * 100) / 100

  // Overtime Calculation:
  // FLSA standard: calculate overtime on a weekly basis (40 hrs/week).
  // If dates are provided, group by calendar week (Monday-Sunday).
  let regularHours = 0
  let overtimeHours = 0

  const weekBuckets = new Map<string, number>()
  let hasValidDates = false

  for (const entry of staffEntries) {
    if (entry.date && entry.date.length >= 10) {
      hasValidDates = true
      const d = parseLocalDate(entry.date)
      if (!isNaN(d.getTime())) {
        // Find Monday of that week
        const day = d.getDay()
        const diff = day === 0 ? -6 : 1 - day
        const mon = new Date(d)
        mon.setDate(d.getDate() + diff)
        const y = mon.getFullYear()
        const m = String(mon.getMonth() + 1).padStart(2, '0')
        const dayOfMonth = String(mon.getDate()).padStart(2, '0')
        const weekKey = `${y}-${m}-${dayOfMonth}`
        weekBuckets.set(weekKey, (weekBuckets.get(weekKey) || 0) + (entry.hours || 0))
      }
    }
  }

  if (hasValidDates && weekBuckets.size > 0) {
    weekBuckets.forEach((weekTotal) => {
      if (weekTotal > overtimeThreshold) {
        const ot = weekTotal - overtimeThreshold
        overtimeHours += ot
        regularHours += overtimeThreshold
      } else {
        regularHours += weekTotal
      }
    })
  } else {
    // If no dates, evaluate based on period threshold
    if (totalHours > overtimeThreshold) {
      overtimeHours = totalHours - overtimeThreshold
      regularHours = overtimeThreshold
    } else {
      regularHours = totalHours
      overtimeHours = 0
    }
  }

  regularHours = Math.round(regularHours * 100) / 100
  overtimeHours = Math.round(overtimeHours * 100) / 100

  // Gross Pay Calculation:
  let grossPay = 0
  if (salaryBase !== undefined) {
    // Base salary with optional proration + overtime
    const base = prorationFactor !== undefined ? salaryBase * prorationFactor : salaryBase
    grossPay = base + overtimeHours * overtimeRate
  } else {
    // Hourly calculation
    const hourlyGross = regularHours * hourlyRate + overtimeHours * overtimeRate
    grossPay = prorationFactor !== undefined ? hourlyGross * prorationFactor : hourlyGross
  }

  grossPay = Math.round(grossPay * 100) / 100

  return {
    staffId,
    staffName,
    role,
    payPeriodStart,
    payPeriodEnd,
    regularHours,
    prepHours,
    totalHours,
    grossPay,
    status,
    overtimeHours,
    teachingHours,
    meetingHours,
    fieldTripHours,
    adminHours,
    farmHours,
    mediaHours,
    substituteHours,
    professionalDevelopmentHours,
    hourlyRate,
    overtimeRate,
    entries: staffEntries,
  }
}
