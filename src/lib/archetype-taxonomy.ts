import type { ModuleKey, ModuleVisibility, SchoolArchetype } from './modules'

export interface ArchetypeVocabulary {
  learnerSingular: string
  learnerPlural: string
  educatorSingular: string
  educatorPlural: string
  classGroupSingular: string
  classGroupPlural: string
  calendarUnit: string
  assessment: string
  badgeLabel: string
  badgeDescription: string
  pillLabel: string
}

export const ARCHETYPE_VOCABULARIES: Record<SchoolArchetype, ArchetypeVocabulary> = {
  microschool: {
    learnerSingular: 'Learner',
    learnerPlural: 'Learners',
    educatorSingular: 'Guide',
    educatorPlural: 'Guides',
    classGroupSingular: 'Studio',
    classGroupPlural: 'Studios',
    calendarUnit: 'Studio Schedule',
    assessment: 'Living Portfolios',
    badgeLabel: '🎒 Microschool Studio',
    badgeDescription: 'Inquiry studios, living portfolios, guides & ESA vouchers',
    pillLabel: '🎒 Microschool',
  },
  childcare: {
    learnerSingular: 'Child',
    learnerPlural: 'Children',
    educatorSingular: 'Caregiver',
    educatorPlural: 'Caregivers',
    classGroupSingular: 'Room',
    classGroupPlural: 'Rooms',
    calendarUnit: 'Daily Routine',
    assessment: 'Daily Care & Milestones',
    badgeLabel: '🧸 Early Childhood & Care',
    badgeDescription: 'Caregiver ratios, check-in kiosk, daily care logs & family feed',
    pillLabel: '🧸 Childcare',
  },
  elementary: {
    learnerSingular: 'Student',
    learnerPlural: 'Students',
    educatorSingular: 'Teacher',
    educatorPlural: 'Teachers',
    classGroupSingular: 'Classroom',
    classGroupPlural: 'Classrooms',
    calendarUnit: 'Bell Schedule',
    assessment: 'Gradebook & Standards',
    badgeLabel: '🏫 Elementary Academy',
    badgeDescription: 'Grade levels, curriculum units, formal gradebook & period attendance',
    pillLabel: '🏫 Elementary',
  },
  custom: {
    learnerSingular: 'Student',
    learnerPlural: 'Students',
    educatorSingular: 'Staff',
    educatorPlural: 'Staff',
    classGroupSingular: 'Class',
    classGroupPlural: 'Classes',
    calendarUnit: 'Schedule',
    assessment: 'Academic Progress',
    badgeLabel: '🧩 Custom Stack',
    badgeDescription: 'Tailored modular configuration',
    pillLabel: '🧩 Custom',
  },
}

export function getArchetypeVocabulary(archetype?: SchoolArchetype | null): ArchetypeVocabulary {
  if (!archetype || !(archetype in ARCHETYPE_VOCABULARIES)) {
    return ARCHETYPE_VOCABULARIES.custom
  }
  return ARCHETYPE_VOCABULARIES[archetype]
}

export function getArchetypePillLabel(archetype?: SchoolArchetype | null): string {
  return getArchetypeVocabulary(archetype).pillLabel
}

export interface ArchetypeTelemetryCardDef {
  id: string
  title: string
  description: string
  href: string
  actionLabel: string
  metricType: 'attendance' | 'staff' | 'billing' | 'status'
  module?: ModuleKey
}

export interface ArchetypeQuickActionDef {
  id: string
  label: string
  href: string
  description?: string
  module?: ModuleKey
}

export const ARCHETYPE_TELEMETRY_CARDS: Record<SchoolArchetype, ArchetypeTelemetryCardDef[]> = {
  microschool: [
    {
      id: 'presence',
      title: 'Learners on Campus',
      description: 'Active learners checked into studio today',
      href: '/attendance',
      actionLabel: 'View Attendance →',
      metricType: 'attendance',
      module: 'attendance',
    },
    {
      id: 'staff',
      title: 'Guides on Duty',
      description: 'Active guides mentoring in studios',
      href: '/staff?tab=timesheets',
      actionLabel: 'View Timesheets →',
      metricType: 'staff',
    },
    {
      id: 'billing',
      title: 'Tuition & ESA Vouchers',
      description: 'Pending parent tuition & state scholarship vouchers',
      href: '/billing',
      actionLabel: 'View Invoices →',
      metricType: 'billing',
      module: 'billing',
    },
    {
      id: 'status',
      title: 'Studio Operations Status',
      description: 'Daily studio action items & portfolio reviews',
      href: '/dashboard#attention',
      actionLabel: 'Review items →',
      metricType: 'status',
    },
  ],
  childcare: [
    {
      id: 'presence',
      title: 'Children in Care',
      description: 'Children checked in at door kiosk today',
      href: '/attendance',
      actionLabel: 'View Kiosk Roster →',
      metricType: 'attendance',
      module: 'attendance',
    },
    {
      id: 'staff',
      title: 'Caregivers on Shift',
      description: 'Room staff actively maintaining care ratios',
      href: '/staff?tab=timesheets',
      actionLabel: 'View Timeclock →',
      metricType: 'staff',
    },
    {
      id: 'billing',
      title: 'Tuition & Subsidies',
      description: 'Childcare subsidy claims & monthly family balances',
      href: '/billing',
      actionLabel: 'View Invoicing →',
      metricType: 'billing',
      module: 'billing',
    },
    {
      id: 'status',
      title: 'Center Safety & Ratios',
      description: 'Allergy alerts, medical forms & caregiver-to-child ratios',
      href: '/attendance?view=headcount',
      actionLabel: 'Center Check →',
      metricType: 'status',
    },
  ],
  elementary: [
    {
      id: 'presence',
      title: 'Students in Attendance',
      description: 'Official period & daily attendance roster',
      href: '/attendance',
      actionLabel: 'View Period Attendance →',
      metricType: 'attendance',
      module: 'attendance',
    },
    {
      id: 'staff',
      title: 'Faculty on Duty',
      description: 'Classroom teachers & academic specialists on campus',
      href: '/staff?tab=timesheets',
      actionLabel: 'Faculty Timesheets →',
      metricType: 'staff',
    },
    {
      id: 'billing',
      title: 'Tuition & Accounts',
      description: 'Term tuition, fee schedules & outstanding accounts',
      href: '/billing',
      actionLabel: 'View Balances →',
      metricType: 'billing',
      module: 'billing',
    },
    {
      id: 'status',
      title: 'Campus Operational Status',
      description: 'Emergency headcount, forms completion & academic tasks',
      href: '/attendance?view=headcount',
      actionLabel: 'Review Roster →',
      metricType: 'status',
    },
  ],
  custom: [
    {
      id: 'presence',
      title: 'Students on Campus',
      description: 'Students currently checked in',
      href: '/attendance',
      actionLabel: 'View Attendance →',
      metricType: 'attendance',
      module: 'attendance',
    },
    {
      id: 'staff',
      title: 'Staff on Duty',
      description: 'Active staff members clocked in',
      href: '/staff?tab=timesheets',
      actionLabel: 'View Timesheets →',
      metricType: 'staff',
    },
    {
      id: 'billing',
      title: 'Tuition & Invoicing',
      description: 'Active family accounts and billing balances',
      href: '/billing',
      actionLabel: 'View Invoices →',
      metricType: 'billing',
      module: 'billing',
    },
    {
      id: 'status',
      title: 'Operational Status',
      description: 'School health, pending forms & items to review',
      href: '/dashboard#attention',
      actionLabel: 'Review items →',
      metricType: 'status',
    },
  ],
}

export const ARCHETYPE_QUICK_ACTIONS: Record<SchoolArchetype, ArchetypeQuickActionDef[]> = {
  microschool: [
    { id: 'kiosk', label: 'Door Tablet', href: '/attendance', module: 'attendance' },
    { id: 'headcount', label: 'Emergency Headcount', href: '/attendance?view=headcount', module: 'health_safety' },
    { id: 'portfolios', label: 'Living Portfolios', href: '/learning-progress', module: 'portfolios' },
    { id: 'calendar', label: 'Studio Schedule', href: '/sessions', module: 'scheduling' },
    { id: 'guides', label: 'Guides & Staff', href: '/staff' },
  ],
  childcare: [
    { id: 'kiosk', label: 'Check-in Kiosk', href: '/attendance', module: 'attendance' },
    { id: 'headcount', label: 'Emergency Headcount', href: '/attendance?view=headcount', module: 'health_safety' },
    { id: 'moments', label: 'Daily Moments', href: '/parents/feed', module: 'feed' },
    { id: 'caregivers', label: 'Caregiver Roster', href: '/staff' },
    { id: 'forms', label: 'Medical Packets', href: '/forms', module: 'forms' },
  ],
  elementary: [
    { id: 'period_attendance', label: 'Period Attendance', href: '/attendance', module: 'attendance' },
    { id: 'headcount', label: 'Emergency Headcount', href: '/attendance?view=headcount', module: 'health_safety' },
    { id: 'gradebook', label: 'Gradebook & Standards', href: '/learning-progress', module: 'gradebook' },
    { id: 'bell_schedule', label: 'Bell Schedule', href: '/sessions', module: 'scheduling' },
    { id: 'curriculum', label: 'Curriculum & Units', href: '/curriculum', module: 'curriculum' },
  ],
  custom: [
    { id: 'kiosk', label: 'Attendance Tablet', href: '/attendance', module: 'attendance' },
    { id: 'headcount', label: 'Emergency Headcount', href: '/attendance?view=headcount', module: 'health_safety' },
    { id: 'schedule', label: 'Schedule Calendar', href: '/sessions', module: 'scheduling' },
    { id: 'staff', label: 'Staff Directory', href: '/staff' },
  ],
}

export function getArchetypeTelemetryCards(archetype?: SchoolArchetype | null): ArchetypeTelemetryCardDef[] {
  if (!archetype || !(archetype in ARCHETYPE_TELEMETRY_CARDS)) {
    return ARCHETYPE_TELEMETRY_CARDS.custom
  }
  return ARCHETYPE_TELEMETRY_CARDS[archetype]
}

export function getArchetypeQuickActions(
  archetype?: SchoolArchetype | null,
  visibility?: ModuleVisibility,
): ArchetypeQuickActionDef[] {
  const baseActions =
    archetype && archetype in ARCHETYPE_QUICK_ACTIONS
      ? ARCHETYPE_QUICK_ACTIONS[archetype]
      : ARCHETYPE_QUICK_ACTIONS.custom

  if (!visibility) return baseActions

  return baseActions.filter((action) => !action.module || Boolean(visibility[action.module]))
}

export interface ArchetypeTaxonomyCard {
  title: string
  actionHref: string
  actionLabel: string
  subtext?: string
}

export interface ArchetypeTaxonomy {
  modelEmoji: string
  modelLabel: string
  groupLabel: string
  groupsLabel: string
  teacherLabel: string
  teachersLabel: string
  learnerLabel: string
  learnersLabel: string
  scheduleLabel: string
  assessmentLabel: string
  telemetry: {
    card1: ArchetypeTaxonomyCard
    card2: ArchetypeTaxonomyCard
    card3: ArchetypeTaxonomyCard & { subtext: string }
    card4: ArchetypeTaxonomyCard
  }
}

export const ARCHETYPE_TAXONOMIES: Record<SchoolArchetype, ArchetypeTaxonomy> = {
  microschool: {
    modelEmoji: '🎒',
    modelLabel: 'Microschool Studio',
    groupLabel: 'Studio',
    groupsLabel: 'Studios',
    teacherLabel: 'Guide',
    teachersLabel: 'Guides',
    learnerLabel: 'Learner',
    learnersLabel: 'Learners',
    scheduleLabel: 'Studio Schedule',
    assessmentLabel: 'Living Portfolios',
    telemetry: {
      card1: {
        title: 'Learners on Campus',
        actionHref: '/attendance',
        actionLabel: 'View Attendance →',
      },
      card2: {
        title: 'Guides on Duty',
        actionHref: '/staff?tab=timesheets',
        actionLabel: 'View Timesheets →',
      },
      card3: {
        title: 'Living Portfolios',
        subtext: 'Inquiry units & active learner projects',
        actionHref: '/learning-progress',
        actionLabel: 'View Portfolios →',
      },
      card4: {
        title: 'Tuition & ESAs',
        actionHref: '/billing',
        actionLabel: 'View Invoices →',
      },
    },
  },
  childcare: {
    modelEmoji: '🧸',
    modelLabel: 'Early Childhood & Care',
    groupLabel: 'Room',
    groupsLabel: 'Rooms',
    teacherLabel: 'Caregiver',
    teachersLabel: 'Caregivers',
    learnerLabel: 'Child',
    learnersLabel: 'Children',
    scheduleLabel: 'Daily Routine',
    assessmentLabel: 'Daily Care & Milestones',
    telemetry: {
      card1: {
        title: 'Children in Care',
        actionHref: '/attendance',
        actionLabel: 'View Kiosk Roster →',
      },
      card2: {
        title: 'Caregivers on Shift',
        actionHref: '/staff?tab=timesheets',
        actionLabel: 'View Timeclock →',
      },
      card3: {
        title: 'Daily Activity & Care',
        subtext: 'Infant & toddler routine activity logs',
        actionHref: '/parents/feed',
        actionLabel: 'View Daily Feed →',
      },
      card4: {
        title: 'Tuition & Subsidies',
        actionHref: '/billing',
        actionLabel: 'View Invoicing →',
      },
    },
  },
  elementary: {
    modelEmoji: '🏫',
    modelLabel: 'Elementary Academy',
    groupLabel: 'Classroom',
    groupsLabel: 'Classrooms',
    teacherLabel: 'Teacher',
    teachersLabel: 'Teachers',
    learnerLabel: 'Student',
    learnersLabel: 'Students',
    scheduleLabel: 'Bell Schedule',
    assessmentLabel: 'Gradebook & Standards',
    telemetry: {
      card1: {
        title: 'Students in Attendance',
        actionHref: '/attendance',
        actionLabel: 'View Period Attendance →',
      },
      card2: {
        title: 'Faculty on Duty',
        actionHref: '/staff?tab=timesheets',
        actionLabel: 'Faculty Timesheets →',
      },
      card3: {
        title: 'Gradebook & Units',
        subtext: 'Curriculum competencies & grade metrics',
        actionHref: '/learning-progress',
        actionLabel: 'View Gradebook →',
      },
      card4: {
        title: 'Tuition & Accounts',
        actionHref: '/billing',
        actionLabel: 'View Balances →',
      },
    },
  },
  custom: {
    modelEmoji: '🧩',
    modelLabel: 'Custom Configuration',
    groupLabel: 'Class',
    groupsLabel: 'Classes',
    teacherLabel: 'Staff',
    teachersLabel: 'Staff',
    learnerLabel: 'Student',
    learnersLabel: 'Students',
    scheduleLabel: 'Schedule',
    assessmentLabel: 'Academic Progress',
    telemetry: {
      card1: {
        title: 'Students on Campus',
        actionHref: '/attendance',
        actionLabel: 'View Attendance →',
      },
      card2: {
        title: 'Staff on Duty',
        actionHref: '/staff?tab=timesheets',
        actionLabel: 'View Timesheets →',
      },
      card3: {
        title: 'Curriculum & Progress',
        subtext: 'Active courses and learning progress',
        actionHref: '/curriculum',
        actionLabel: 'View Curriculum →',
      },
      card4: {
        title: 'Tuition & Billing',
        actionHref: '/billing',
        actionLabel: 'View Invoices →',
      },
    },
  },
}

export function getArchetypeTaxonomy(archetype?: SchoolArchetype | null): ArchetypeTaxonomy {
  if (!archetype || !(archetype in ARCHETYPE_TAXONOMIES)) {
    return ARCHETYPE_TAXONOMIES.custom
  }
  return ARCHETYPE_TAXONOMIES[archetype]
}
