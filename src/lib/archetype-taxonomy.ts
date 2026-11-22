import {
  SUBMODULE_ALIASES,
  type ModuleKey,
  type ModuleVisibility,
  type SchoolArchetype,
  type SubmoduleKey,
} from './modules'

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
    learnerSingular: 'Student',
    learnerPlural: 'Students',
    educatorSingular: 'Guide',
    educatorPlural: 'Guides',
    classGroupSingular: 'Class',
    classGroupPlural: 'Classes',
    calendarUnit: 'Schedule',
    assessment: 'Progress Reports',
    badgeLabel: '🎒 Microschool',
    badgeDescription: 'Inquiry-led learning, progress reports, guides & ESA vouchers',
    pillLabel: '🎒 Microschool',
  },
  hybrid_microschool: {
    learnerSingular: 'Student',
    learnerPlural: 'Students',
    educatorSingular: 'Teacher',
    educatorPlural: 'Teachers',
    classGroupSingular: 'Class',
    classGroupPlural: 'Classes',
    calendarUnit: 'Weekly Schedule',
    assessment: 'Mastery & Gradebook',
    badgeLabel: '🌐 Hybrid Microschool',
    badgeDescription: 'Online multi-age classes, community projects, mastery reporting & gradebook',
    pillLabel: '🌐 Hybrid',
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
    assessment: 'Student Progress',
    badgeLabel: '🏫 Elementary Academy',
    badgeDescription: 'Grade levels, curriculum units, student progress & period attendance',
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
  alternateModule?: ModuleKey
  submodule?: SubmoduleKey
  alternateSubmodule?: SubmoduleKey
}

export const ARCHETYPE_TELEMETRY_CARDS: Record<SchoolArchetype, ArchetypeTelemetryCardDef[]> = {
  microschool: [
    {
      id: 'presence',
      title: 'Students on Campus',
      description: 'Students checked in at school today',
      href: '/attendance',
      actionLabel: 'View Attendance →',
      metricType: 'attendance',
      module: 'attendance',
    },
    {
      id: 'staff',
      title: 'Guides on Duty',
      description: 'Guides on duty today',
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
      title: 'School Operations Status',
      description: 'Daily school action items & portfolio reviews',
      href: '/dashboard#attention',
      actionLabel: 'Review items →',
      metricType: 'status',
    },
  ],
  hybrid_microschool: [
    {
      id: 'presence',
      title: 'Students on Campus',
      description: 'Students checked in today',
      href: '/attendance',
      actionLabel: 'View Attendance →',
      metricType: 'attendance',
      module: 'attendance',
    },
    {
      id: 'staff',
      title: 'Teachers on Duty',
      description: 'Teachers on duty today',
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
      title: 'School Operations Status',
      description: 'Daily school action items & mastery reviews',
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
      description: 'Caregivers with an open time-clock entry',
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
      title: 'Center Safety',
      description: 'Allergy alerts, medical forms and emergency headcount',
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
    { id: 'kiosk', label: 'Attendance', href: '/attendance', module: 'attendance', submodule: 'attendance.daily_roster', alternateSubmodule: 'daily_care.infant_toddler_routines' },
    { id: 'roster', label: 'Student Roster', href: '/students' },
    { id: 'portfolios', label: 'Progress Reports', href: '/learning-progress', module: 'portfolios', submodule: 'portfolios.milestones_evidence', alternateSubmodule: 'gradebook.report_cards' },
    { id: 'calendar', label: 'Schedule', href: '/sessions', module: 'scheduling', submodule: 'scheduling.timetables_routines', alternateSubmodule: 'scheduling.recurring_rooms' },
    { id: 'guides', label: 'Guides & Staff', href: '/staff', submodule: 'staff.directory_roles', alternateSubmodule: 'staff.timeclock_timesheets' },
  ],
  hybrid_microschool: [
    { id: 'kiosk', label: 'Attendance', href: '/attendance', module: 'attendance', submodule: 'attendance.daily_roster', alternateSubmodule: 'daily_care.infant_toddler_routines' },
    { id: 'roster', label: 'Student Roster', href: '/students' },
    { id: 'portfolios', label: 'Mastery & Gradebook', href: '/learning-progress', module: 'portfolios', alternateModule: 'gradebook', submodule: 'portfolios.milestones_evidence', alternateSubmodule: 'gradebook.report_cards' },
    { id: 'calendar', label: 'Weekly Schedule', href: '/sessions', module: 'scheduling', submodule: 'scheduling.timetables_routines', alternateSubmodule: 'scheduling.recurring_rooms' },
    { id: 'guides', label: 'Teachers & Staff', href: '/staff', submodule: 'staff.directory_roles', alternateSubmodule: 'staff.timeclock_timesheets' },
  ],
  childcare: [
    { id: 'kiosk', label: 'Check-in Kiosk', href: '/attendance', module: 'attendance', alternateModule: 'daily_care', submodule: 'attendance.daily_roster', alternateSubmodule: 'daily_care.infant_toddler_routines' },
    { id: 'roster', label: 'Child Roster', href: '/students' },
    { id: 'room_log', label: 'Room Log', href: '/classes/room-log', module: 'daily_care', submodule: 'daily_care.infant_toddler_routines' },
    { id: 'caregivers', label: 'Caregiver Roster', href: '/staff', submodule: 'staff.directory_roles', alternateSubmodule: 'staff.timeclock_timesheets' },
    { id: 'forms', label: 'Medical Packets', href: '/forms', module: 'forms', submodule: 'forms.builder_templates', alternateSubmodule: 'forms.sharing_distribution' },
  ],
  elementary: [
    { id: 'period_attendance', label: 'Period Attendance', href: '/attendance', module: 'attendance', submodule: 'attendance.daily_roster', alternateSubmodule: 'daily_care.infant_toddler_routines' },
    { id: 'roster', label: 'Student Roster', href: '/students' },
    { id: 'gradebook', label: 'Student Progress', href: '/learning-progress', module: 'gradebook', submodule: 'portfolios.milestones_evidence', alternateSubmodule: 'gradebook.report_cards' },
    { id: 'bell_schedule', label: 'Bell Schedule', href: '/sessions', module: 'scheduling', submodule: 'scheduling.timetables_routines', alternateSubmodule: 'scheduling.recurring_rooms' },
    { id: 'curriculum', label: 'Curriculum & Units', href: '/curriculum', module: 'curriculum', submodule: 'curriculum.activity_library' },
  ],
  custom: [
    { id: 'kiosk', label: 'Attendance Tablet', href: '/attendance', module: 'attendance', submodule: 'attendance.daily_roster', alternateSubmodule: 'daily_care.infant_toddler_routines' },
    { id: 'roster', label: 'Student Roster', href: '/students' },
    { id: 'schedule', label: 'Schedule', href: '/sessions', module: 'scheduling', submodule: 'scheduling.timetables_routines', alternateSubmodule: 'scheduling.recurring_rooms' },
    { id: 'staff', label: 'Staff Directory', href: '/staff', submodule: 'staff.directory_roles', alternateSubmodule: 'staff.timeclock_timesheets' },
  ],
}

export function getArchetypeTelemetryCards(archetype?: SchoolArchetype | null): ArchetypeTelemetryCardDef[] {
  if (!archetype || !(archetype in ARCHETYPE_TELEMETRY_CARDS)) {
    return ARCHETYPE_TELEMETRY_CARDS.custom
  }
  return ARCHETYPE_TELEMETRY_CARDS[archetype]
}

function getSubmoduleValue(visibility: ModuleVisibility, key: SubmoduleKey): boolean | undefined {
  if (typeof visibility[key] === 'boolean') {
    return visibility[key] as boolean
  }
  const aliases = SUBMODULE_ALIASES[key]
  if (Array.isArray(aliases)) {
    for (const alias of aliases) {
      if (typeof visibility[alias] === 'boolean') {
        return visibility[alias] as boolean
      }
    }
  }
  return undefined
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

  return baseActions.filter((action) => {
    if (action.submodule || action.alternateSubmodule) {
      const states = [action.submodule, action.alternateSubmodule]
        .filter((k): k is SubmoduleKey => Boolean(k))
        .map((k) => getSubmoduleValue(visibility, k))
        .filter((v): v is boolean => typeof v === 'boolean')
      if (states.length > 0) return states.some(Boolean)
    }
    if (!action.module && !action.alternateModule) return true
    return Boolean(action.module && visibility[action.module]) || Boolean(action.alternateModule && visibility[action.alternateModule])
  })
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
    modelLabel: 'Microschool',
    groupLabel: 'Class',
    groupsLabel: 'Classes',
    teacherLabel: 'Guide',
    teachersLabel: 'Guides',
    learnerLabel: 'Student',
    learnersLabel: 'Students',
    scheduleLabel: 'Schedule',
    assessmentLabel: 'Progress Reports',
    telemetry: {
      card1: {
        title: 'Students on Campus',
        actionHref: '/attendance',
        actionLabel: 'View Attendance →',
      },
      card2: {
        title: 'Guides on Duty',
        actionHref: '/staff?tab=timesheets',
        actionLabel: 'View Timesheets →',
      },
      card3: {
        title: 'Progress Reports',
        subtext: 'Inquiry units & active learner projects',
        actionHref: '/learning-progress',
        actionLabel: 'View Progress Reports →',
      },
      card4: {
        title: 'Tuition & ESAs',
        actionHref: '/billing',
        actionLabel: 'View Invoices →',
      },
    },
  },
  hybrid_microschool: {
    modelEmoji: '🌐',
    modelLabel: 'Hybrid Microschool',
    groupLabel: 'Class',
    groupsLabel: 'Classes',
    teacherLabel: 'Teacher',
    teachersLabel: 'Teachers',
    learnerLabel: 'Student',
    learnersLabel: 'Students',
    scheduleLabel: 'Weekly Schedule',
    assessmentLabel: 'Mastery & Gradebook',
    telemetry: {
      card1: {
        title: 'Students on Campus',
        actionHref: '/attendance',
        actionLabel: 'View Attendance →',
      },
      card2: {
        title: 'Teachers on Duty',
        actionHref: '/staff?tab=timesheets',
        actionLabel: 'View Timesheets →',
      },
      card3: {
        title: 'Mastery & Gradebook',
        subtext: 'Skill mastery, grades & community projects',
        actionHref: '/learning-progress',
        actionLabel: 'View Progress →',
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
        actionHref: '/classes/room-log',
        actionLabel: 'Open Room Log →',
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
    assessmentLabel: 'Student Progress',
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
        title: 'Student Progress',
        subtext: 'Learning records and curriculum units',
        actionHref: '/learning-progress',
        actionLabel: 'View Student Progress →',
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
