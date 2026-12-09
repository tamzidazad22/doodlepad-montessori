export interface OperationalPhaseInfo {
  phase: string
  description: string
  color: 'emerald' | 'sky' | 'amber' | 'indigo' | 'purple' | 'slate'
  dotAnimate: boolean
}

/**
 * Derives current microschool operational phase based on hour of day (decimal 0-24).
 *
 * Operational schedule:
 * - 6:00 - 8:59: Morning Arrival (Student check-in & door supervision)
 * - 9:00 - 11:59: Morning Learning Blocks (Core studio & small-group pods)
 * - 12:00 - 13:29: Lunch & Outdoor Exploration (Recess & community meal)
 * - 13:30 - 15:15: Afternoon Projects (Hands-on studios & project work)
 * - 15:16 - 17:30: Dismissal & Family Pickup (Authorized pickup & sign-out)
 * - 17:31+: Extended Care & Facilities Close (Late pickup & end-of-day audit)
 */
export function getSchoolOperationalPhase(currentHour?: number): OperationalPhaseInfo {
  const hour =
    currentHour !== undefined
      ? currentHour
      : (() => {
          const now = new Date()
          return now.getHours() + now.getMinutes() / 60
        })()

  if (hour >= 6 && hour < 9) {
    return {
      phase: 'Morning Arrival',
      description: 'Student check-in & door supervision',
      color: 'emerald',
      dotAnimate: true,
    }
  }

  if (hour >= 9 && hour < 12) {
    return {
      phase: 'Morning Learning Blocks',
      description: 'Core studio & small-group pods',
      color: 'sky',
      dotAnimate: false,
    }
  }

  if (hour >= 12 && hour < 13.5) {
    return {
      phase: 'Lunch & Outdoor Exploration',
      description: 'Recess & community meal',
      color: 'amber',
      dotAnimate: false,
    }
  }

  if (hour >= 13.5 && hour <= 15.25) {
    return {
      phase: 'Afternoon Projects',
      description: 'Hands-on studios & project work',
      color: 'indigo',
      dotAnimate: false,
    }
  }

  if (hour > 15.25 && hour <= 17.5) {
    return {
      phase: 'Dismissal & Family Pickup',
      description: 'Authorized pickup & sign-out',
      color: 'purple',
      dotAnimate: true,
    }
  }

  return {
    phase: 'Extended Care & Facilities Close',
    description: 'Late pickup & end-of-day audit',
    color: 'slate',
    dotAnimate: false,
  }
}

export interface CommandItem {
  id: string
  title: string
  description?: string
  category: string
  href?: string
  keywords?: string[]
  badge?: string
  actionId?: string
}

/**
 * Fuzzy/keyword matcher over title, description, category, and keywords.
 */
export function filterCommandPaletteItems(
  query: string,
  items: CommandItem[]
): CommandItem[] {
  const trimmed = query.trim().toLowerCase()
  if (!trimmed) return items

  const tokens = trimmed.split(/\s+/).filter(Boolean)

  return items.filter((item) => {
    const title = (item.title || '').toLowerCase()
    const description = (item.description || '').toLowerCase()
    const category = (item.category || '').toLowerCase()
    const keywords = (item.keywords || []).map((k) => k.toLowerCase())

    const combined = `${title} ${description} ${category} ${keywords.join(' ')}`
    if (combined.includes(trimmed)) return true

    return tokens.every(
      (token) =>
        title.includes(token) ||
        description.includes(token) ||
        category.includes(token) ||
        keywords.some((k) => k.includes(token))
    )
  })
}

export type AttendanceRosterFilter = 'all' | 'present' | 'absent' | 'checked_out'

export interface AttendanceStatusRecord {
  check_in_at?: string | null
  check_out_at?: string | null
}

/**
 * Filter helper for student check-in tablet.
 */
export function filterAttendanceRoster<
  T extends { id: string; attendance?: AttendanceStatusRecord | null }
>(
  students: T[],
  filter: AttendanceRosterFilter,
  attendanceMap?: Map<string, AttendanceStatusRecord | undefined | null>
): T[] {
  if (filter === 'all') return students

  return students.filter((student) => {
    const record = attendanceMap ? attendanceMap.get(student.id) : student.attendance
    const isCheckedIn = Boolean(record?.check_in_at)
    const isCheckedOut = Boolean(record?.check_out_at)

    switch (filter) {
      case 'present':
        return isCheckedIn && !isCheckedOut
      case 'absent':
        return !isCheckedIn
      case 'checked_out':
        return isCheckedOut
      default:
        return true
    }
  })
}

/**
 * Standard command palette actions and destinations across operator, teacher, and admin roles.
 */
export const STANDARD_COMMAND_ITEMS: CommandItem[] = [
  // Emergency
  {
    id: 'emergency-evacuation',
    title: 'Emergency Evacuation Roll Call',
    description: 'Instant head count of students and staff on campus',
    category: '🚨 Emergency',
    href: '/attendance?view=headcount',
    keywords: ['emergency', 'evacuation', 'fire', 'drill', 'safety', 'headcount', 'roll call', 'lockdown'],
    badge: 'Urgent',
  },
  // Quick Actions
  {
    id: 'school-copilot',
    title: 'School Copilot',
    description: 'AI microschool co-director for inquiry studios, tuition & compliance',
    category: '⚡ Quick Actions',
    actionId: 'open-copilot',
    keywords: ['copilot', 'ai', 'assistant', 'bot', 'brainstorm', 'chat'],
    badge: '⌘J',
  },
  {
    id: 'door-check-in',
    title: 'Door Check-In Tablet',
    description: '1-tap student kiosk check-in and check-out',
    category: '⚡ Quick Actions',
    href: '/attendance',
    keywords: ['attendance', 'check-in', 'checkin', 'checkout', 'kiosk', 'tablet', 'door', 'arrival', 'roster'],
  },
  {
    id: 'staff-timeclock',
    title: 'Staff Time Clock',
    description: 'Guide shift clock in/out & active entries',
    category: '⚡ Quick Actions',
    href: '/attendance#staff-timeclock',
    keywords: ['staff', 'shift', 'clock', 'time clock', 'hours', 'timesheet', 'guide'],
  },
  {
    id: 'operator-payroll',
    title: 'Payroll & ADP Integration',
    description: 'Operator payroll center, earning codes, audits & direct ADP sync',
    category: '⚡ Quick Actions',
    href: '/payroll',
    keywords: ['payroll', 'adp', 'gross pay', 'compensation', 'timesheets', 'gusto', 'wave', 'audit'],
  },
  {
    id: 'pre-payroll-audit',
    title: 'Pre-Payroll Audit',
    description: 'Review timesheets, overtime & export payroll CSV',
    category: '⚡ Quick Actions',
    href: '/payroll',
    keywords: ['staff', 'payroll', 'pre-payroll', 'audit', 'overtime', 'timesheets', 'gusto', 'adp'],
  },
  {
    id: 'family-household-360',
    title: 'Family Household 360',
    description: 'Guardians, emergency contacts & pickup permissions',
    category: '⚡ Quick Actions',
    href: '/families',
    keywords: ['families', 'household', 'parents', 'guardians', 'emergency contacts', 'pickup'],
  },
  {
    id: 'tuition-billing',
    title: 'Tuition & Billing',
    description: 'Invoices, Stripe payments & recurring tuition',
    category: '⚡ Quick Actions',
    href: '/billing',
    keywords: ['billing', 'tuition', 'invoices', 'stripe', 'ledger', 'payments'],
  },
  {
    id: 'school-announcements',
    title: 'Announcements',
    description: 'Broadcast news, bulletin updates & alerts to families',
    category: '⚡ Quick Actions',
    href: '/parents?tab=announcements',
    keywords: ['announcements', 'bulletin', 'broadcast', 'news', 'parent update', 'notice'],
  },
  {
    id: 'school-settings',
    title: 'School Settings',
    description: 'Microschool profile, calendar timezone & branding',
    category: '⚡ Quick Actions',
    href: '/school',
    keywords: ['settings', 'school', 'profile', 'timezone', 'branding', 'configuration'],
  },
  // Navigation
  {
    id: 'nav-dashboard',
    title: 'Dashboard Command Center',
    description: 'Real-time microschool metrics & operational overview',
    category: '🧭 Navigation',
    href: '/dashboard',
    keywords: ['dashboard', 'home', 'overview', 'command center', 'metrics', 'kpis'],
  },
  {
    id: 'nav-classes',
    title: 'Classes & Cohorts',
    description: 'Manage studio pods, cohorts, and student rosters',
    category: '🧭 Navigation',
    href: '/classes',
    keywords: ['classes', 'cohorts', 'studios', 'pods', 'groups', 'grades'],
  },
  {
    id: 'nav-schedule',
    title: 'Timetable & Schedule',
    description: 'Weekly studio timetable, sessions & calendar',
    category: '🧭 Navigation',
    href: '/schedule',
    keywords: ['schedule', 'timetable', 'calendar', 'sessions', 'week'],
  },
  {
    id: 'nav-teacher-workspace',
    title: 'Teacher Workspace',
    description: 'Curriculum planning, learner profiles & feedback',
    category: '🧭 Navigation',
    href: '/teacher-home',
    keywords: ['teacher', 'guide', 'workspace', 'curriculum', 'learner profiles'],
  },
  {
    id: 'nav-student-portals',
    title: 'Student Portals',
    description: 'Student roster, learning quests & attendance status',
    category: '🧭 Navigation',
    href: '/students',
    keywords: ['students', 'portals', 'learners', 'kids', 'children'],
  },
  // Shortcuts & Help
  {
    id: 'keyboard-shortcuts',
    title: 'Keyboard Navigation Shortcuts',
    description: 'View hotkey cheatsheet & quick jumps',
    category: '⌨️ Shortcuts & Help',
    actionId: 'open-shortcuts',
    keywords: ['keyboard', 'shortcuts', 'hotkeys', 'help', 'cheatsheet', 'navigation', 'keys'],
  },
]
