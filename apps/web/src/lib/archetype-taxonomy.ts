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
    badgeDescription: 'Mixed-age classes, guides, family communication & tuition billing',
    pillLabel: '🎒 Microschool',
  },
  hybrid_microschool: {
    learnerSingular: 'Student',
    learnerPlural: 'Students',
    educatorSingular: 'Teacher',
    educatorPlural: 'Teachers',
    classGroupSingular: 'Class',
    classGroupPlural: 'Classes',
    calendarUnit: 'Schedule',
    assessment: 'Progress Notes',
    badgeLabel: '🌐 Hybrid Microschool',
    badgeDescription: 'Mixed-age classes, flexible attendance & family communication',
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
    badgeDescription: 'Age groups, classrooms, family newsletters & daily attendance',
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
      title: 'Tuition & Subsidies',
      description: 'Pending parent tuition & childcare subsidy claims',
      href: '/billing',
      actionLabel: 'View Invoices →',
      metricType: 'billing',
      module: 'billing',
    },
    {
      id: 'status',
      title: 'School Operations Status',
      description: 'Daily school action items & reviews',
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
      title: 'Tuition & Subsidies',
      description: 'Pending parent tuition & childcare subsidy claims',
      href: '/billing',
      actionLabel: 'View Invoices →',
      metricType: 'billing',
      module: 'billing',
    },
    {
      id: 'status',
      title: 'School Operations Status',
      description: 'Daily school action items & reviews',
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
      description: 'Emergency headcount, forms completion & open tasks',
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

const MONTESSORI_ACTION: ArchetypeQuickActionDef = { id: 'montessori', label: 'Montessori Records', href: '/montessori', module: 'curriculum', submodule: 'curriculum.montessori' }
const classesAction = (label: string): ArchetypeQuickActionDef => ({ id: 'classes', label, href: '/classes', module: 'scheduling', submodule: 'classes.rosters_cohorts' })

export const ARCHETYPE_QUICK_ACTIONS: Record<SchoolArchetype, ArchetypeQuickActionDef[]> = {
  microschool: [
    { id: 'kiosk', label: 'Attendance', href: '/attendance', module: 'attendance', submodule: 'attendance.daily_roster', alternateSubmodule: 'daily_care.infant_toddler_routines' },
    { id: 'roster', label: 'Student Roster', href: '/students' },
    MONTESSORI_ACTION,
    classesAction('Classes'),
    { id: 'guides', label: 'Guides & Staff', href: '/staff', submodule: 'staff.directory_roles', alternateSubmodule: 'staff.timeclock_timesheets' },
  ],
  hybrid_microschool: [
    { id: 'kiosk', label: 'Attendance', href: '/attendance', module: 'attendance', submodule: 'attendance.daily_roster', alternateSubmodule: 'daily_care.infant_toddler_routines' },
    { id: 'roster', label: 'Student Roster', href: '/students' },
    MONTESSORI_ACTION,
    classesAction('Classes'),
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
    MONTESSORI_ACTION,
    classesAction('Classrooms'),
  ],
  custom: [
    { id: 'kiosk', label: 'Attendance Tablet', href: '/attendance', module: 'attendance', submodule: 'attendance.daily_roster', alternateSubmodule: 'daily_care.infant_toddler_routines' },
    { id: 'roster', label: 'Student Roster', href: '/students' },
    classesAction('Classes'),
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
        title: 'Montessori Records',
        subtext: 'Lesson records & individual child plans',
        actionHref: '/montessori',
        actionLabel: 'View Montessori Records →',
      },
      card4: {
        title: 'Tuition & Subsidies',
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
    scheduleLabel: 'Schedule',
    assessmentLabel: 'Progress Notes',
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
        title: 'Montessori Records',
        subtext: 'Lesson records & individual child plans',
        actionHref: '/montessori',
        actionLabel: 'View Montessori Records →',
      },
      card4: {
        title: 'Tuition & Subsidies',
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
        title: 'Montessori Records',
        subtext: 'Lesson records & individual child plans',
        actionHref: '/montessori',
        actionLabel: 'View Montessori Records →',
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
        title: 'Montessori Records',
        subtext: 'Lesson records & individual child plans',
        actionHref: '/montessori',
        actionLabel: 'View Montessori Records →',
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
