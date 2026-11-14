export type ShowcaseFeatureId =
  | 'door_attendance'
  | 'staff_payroll'
  | 'pickup_security'
  | 'command_center'

export interface ShowcaseMetric {
  label: string
  value: string
  subtext: string
}

export interface ShowcaseActionPill {
  label: string
  href: string
}

export interface ShowcaseCommandItem {
  title: string
  category: string
  shortcut: string
}

export interface ShowcaseFeature {
  id: ShowcaseFeatureId
  title: string
  subtitle: string
  badge: string
  tabLabel: string
  tabIcon: 'ClipboardCheck' | 'Clock' | 'ShieldCheck' | 'Command'
  metric: ShowcaseMetric
  bullets: string[]
  featureBullets: string[]
  actionPill: ShowcaseActionPill

  // Superpower 1: Door Tablet & Emergency Roll Call
  livePresence?: {
    checkedIn: number
    totalActive: number
    percentage: number
    display: string
    label: string
  }
  checkInPill?: string
  emergencyRollCallBadge?: string

  // Superpower 2: Staff Time Clock & Pre-Payroll Audit
  activeGuideShift?: {
    name: string
    role: string
    clockIn: string
    elapsed: string
    status: string
  }
  overtimeAlert?: {
    staffName: string
    hours: string
    threshold: string
    message: string
  }
  exportPills?: string[]

  // Superpower 3: Household 360 & Authorized Pickup
  secondaryGuardianBadge?: string
  oneTapPhoneLink?: {
    name: string
    phone: string
    href: string
  }

  // Superpower 4: Spotlight Command Palette & Real-Time Rhythm
  activePhase?: string
  phaseDetail?: string
  cmdKSearchItems?: ShowcaseCommandItem[]
  searchItems?: ShowcaseCommandItem[]
}

export const SHOWCASE_FEATURES: ShowcaseFeature[] = [
  {
    id: 'door_attendance',
    tabLabel: 'Door Tablet & Roll Call',
    tabIcon: 'ClipboardCheck',
    badge: 'Door Tablet Kiosk',
    title: 'Door Tablet & Emergency Roll Call',
    subtitle:
      'Ultra-fast morning check-in on any iPad or tablet, with an instantaneous live headcount ready if an alarm sounds.',
    metric: {
      label: 'Morning Presence',
      value: '28 / 32',
      subtext: '88% of enrolled learners present on site right now',
    },
    livePresence: {
      checkedIn: 28,
      totalActive: 32,
      percentage: 88,
      display: '28/32 (88%)',
      label: '28 of 32 present on site',
    },
    checkInPill: 'Rapid 1-Tap Check-In',
    emergencyRollCallBadge: 'Emergency Roll Call Ready · 100% Accounted',
    bullets: [
      '1-tap lobby door check-in and checkout designed for tablets, wall mounts, and mobile phones',
      'Real-time emergency roll call with instant evacuation headcounts, room locations, and family phones',
      'Licensing-ready daily attendance rosters with automated tardy, excused, and absence tracking',
    ],
    featureBullets: [
      '1-tap lobby door check-in and checkout designed for tablets, wall mounts, and mobile phones',
      'Real-time emergency roll call with instant evacuation headcounts, room locations, and family phones',
      'Licensing-ready daily attendance rosters with automated tardy, excused, and absence tracking',
    ],
    actionPill: {
      label: 'See Door Kiosk in Pilot',
      href: '/pilot',
    },
  },
  {
    id: 'staff_payroll',
    tabLabel: 'Staff Time Clock & Payroll',
    tabIcon: 'Clock',
    badge: 'Pre-Payroll Audit',
    title: 'Staff Time Clock & Pre-Payroll Audit',
    subtitle:
      'Accurate guide shift tracking that resolves stale clock-ins, flags overtime before it costs you, and exports cleanly into your payroll provider.',
    metric: {
      label: 'Pay Period Health',
      value: 'Audit Clear',
      subtext: '4 active guides on site · 0 unclosed shifts · No discrepancies',
    },
    activeGuideShift: {
      name: 'Elena Rostova',
      role: 'Lead Studio Guide · Lower Studio',
      clockIn: '08:00 AM',
      elapsed: '7h 15m',
      status: 'Active Shift',
    },
    overtimeAlert: {
      staffName: 'Marcus Vance',
      hours: '38.5 hrs',
      threshold: '40.0 hrs',
      message: 'Approaching 40h overtime threshold (1.5 hrs remaining)',
    },
    exportPills: ['Gusto 1-Click CSV', 'ADP Run Format', 'Wave Payroll'],
    bullets: [
      'Pin-protected or one-tap guide time clock with live shift status visible on the operator dashboard',
      'Automated pre-payroll audit flagging stale shifts, missing punches, and overtime thresholds (>40 hrs)',
      'One-click RFC-4180 CSV exports pre-formatted for Gusto, ADP Run, and standard payroll processors',
    ],
    featureBullets: [
      'Pin-protected or one-tap guide time clock with live shift status visible on the operator dashboard',
      'Automated pre-payroll audit flagging stale shifts, missing punches, and overtime thresholds (>40 hrs)',
      'One-click RFC-4180 CSV exports pre-formatted for Gusto, ADP Run, and standard payroll processors',
    ],
    actionPill: {
      label: 'Explore Staff Operations',
      href: '/pricing',
    },
  },
  {
    id: 'pickup_security',
    tabLabel: 'Household 360 & Pickup',
    tabIcon: 'ShieldCheck',
    badge: 'Licensing Compliant',
    title: 'Household 360 & Authorized Pickup',
    subtitle:
      'Door-side clarity for carpools, nanny pickups, and emergency releases with verified secondary guardians and instant phone links.',
    metric: {
      label: 'Guardian Compliance',
      value: '100% Verified',
      subtext: 'All enrolled families have secondary pickup and emergency contacts on file',
    },
    secondaryGuardianBadge: 'Authorized Secondary Guardian (ShieldCheck Verified)',
    oneTapPhoneLink: {
      name: 'David Hayes (Uncle)',
      phone: '(555) 876-5432',
      href: 'tel:5558765432',
    },
    bullets: [
      'Household 360 cards showing primary parents, secondary guardians, and authorized pickup adults',
      'One-tap door phone calling to instantly verify unfamiliar carpool drivers or relatives',
      'State safety compliance tracking ensuring every student has verified emergency contacts on file',
    ],
    featureBullets: [
      'Household 360 cards showing primary parents, secondary guardians, and authorized pickup adults',
      'One-tap door phone calling to instantly verify unfamiliar carpool drivers or relatives',
      'State safety compliance tracking ensuring every student has verified emergency contacts on file',
    ],
    actionPill: {
      label: 'Review Safety Features',
      href: '/pilot',
    },
  },
  {
    id: 'command_center',
    tabLabel: 'Command Palette & Rhythm',
    tabIcon: 'Command',
    badge: 'Operator Speed',
    title: 'Spotlight Command Palette & Real-Time Rhythm',
    subtitle:
      'Zero-click navigation across your entire school. Press Cmd+K from any screen to jump between students, roll call, invoices, and daily schedule phases.',
    metric: {
      label: 'Operational Rhythm',
      value: 'Morning Arrival',
      subtext: 'Active phase: Student check-in & door supervision (06:00 - 08:59)',
    },
    activePhase: 'Morning Arrival',
    phaseDetail: 'Student check-in & door supervision',
    cmdKSearchItems: [
      { title: 'Emergency Roll Call', category: 'Safety & Campus', shortcut: 'E' },
      { title: 'Door Attendance Kiosk', category: 'Attendance', shortcut: 'D' },
      { title: 'Pre-Payroll Audit', category: 'Staff Operations', shortcut: 'P' },
      { title: 'Elena Rostova (Lead Guide)', category: 'Staff Directory', shortcut: '↵' },
    ],
    searchItems: [
      { title: 'Emergency Roll Call', category: 'Safety & Campus', shortcut: 'E' },
      { title: 'Door Attendance Kiosk', category: 'Attendance', shortcut: 'D' },
      { title: 'Pre-Payroll Audit', category: 'Staff Operations', shortcut: 'P' },
      { title: 'Elena Rostova (Lead Guide)', category: 'Staff Directory', shortcut: '↵' },
    ],
    bullets: [
      'Global Cmd+K command palette to navigate roster, billing, classes, and settings in milliseconds',
      'Real-time operational pulse displaying your microschool’s active day phase and studio rhythm',
      'Fast keyboard shortcuts for instant attendance filtering and evacuation headcount reports',
    ],
    featureBullets: [
      'Global Cmd+K command palette to navigate roster, billing, classes, and settings in milliseconds',
      'Real-time operational pulse displaying your microschool’s active day phase and studio rhythm',
      'Fast keyboard shortcuts for instant attendance filtering and evacuation headcount reports',
    ],
    actionPill: {
      label: 'Start Your Founding Pilot',
      href: '/pilot',
    },
  },
]

/**
 * Lookup helper to retrieve a showcase feature by its unique id.
 */
export function getShowcaseFeature(id: string): ShowcaseFeature | undefined {
  return SHOWCASE_FEATURES.find((feature) => feature.id === id)
}
