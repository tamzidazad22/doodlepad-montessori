import type { UserRole } from './auth/roles'
import { isOperatorRole } from './auth/roles'
import {
  detectArchetype,
  SUBMODULE_ALIASES,
  type ModuleVisibility,
  type ModuleKey,
  type SubmoduleKey,
  type SchoolArchetype,
} from './modules'

export type NavLink = {
  href: string
  label: string
  section: string
  icon?: string
  module?: ModuleKey | 'admissions'
  alternateModule?: ModuleKey | 'admissions'
  /** Finer-grained gate; see filterNavigationByModules for precedence rules. */
  submodule?: SubmoduleKey
  alternateSubmodule?: SubmoduleKey
}

export type NavGroup = {
  groupTitle?: string
  links: NavLink[]
}

const teachingPaths = [
  '/classes',
  '/montessori',
  '/courses',
]

const planningPaths = [
  '/courses',
]

export const matchesPath = (path: string, prefix: string) =>
  path === prefix || path.startsWith(prefix + '/')

export function navigationSection(role: UserRole, path: string, tab = ''): string {
  if ((isOperatorRole(role) || role === 'teacher_guide') && matchesPath(path, '/classes/room-log')) {
    return 'room-log'
  }
  if (isOperatorRole(role)) {
    if (matchesPath(path, '/dashboard')) return 'home'
    if (matchesPath(path, '/profile')) return 'profile'
    if (matchesPath(path, '/attendance') || matchesPath(path, '/daily-log')) return 'attendance'
    if (matchesPath(path, '/enrolment')) return 'enrolment'
    if (matchesPath(path, '/families')) return 'families'
    if (matchesPath(path, '/students')) return 'students'
    if (matchesPath(path, '/forms')) return 'forms'
    if (matchesPath(path, '/classes') || matchesPath(path, '/learners')) return 'classes'
    if (matchesPath(path, '/newsletters')) return 'newsletters'
    if (matchesPath(path, '/courses')) return 'parent-education'
    if (matchesPath(path, '/montessori')) return 'curriculum'
    if (matchesPath(path, '/parents')) {
      if (tab === 'announcements') return 'announcements'
      return 'messages'
    }
    if (matchesPath(path, '/billing')) return 'billing'
    if (matchesPath(path, '/staff')) return tab === 'timesheets' ? 'timesheets' : 'staff'
    if (matchesPath(path, '/payroll')) return 'payroll'
    if (matchesPath(path, '/settings')) return 'settings'
    if (matchesPath(path, '/roles')) return 'roles'
    if (matchesPath(path, '/policy-consents')) return 'policy-consents'
    return 'home'
  }

  if (role === 'teacher_guide') {
    if (matchesPath(path, '/classes/room-log')) return 'room-log'
    if (path.includes('/daily-feed')) return 'feed'
    if (
      matchesPath(path, '/teacher-classes') ||
      matchesPath(path, '/classes') ||
      matchesPath(path, '/teacher-learners') ||
      matchesPath(path, '/learners')
    ) return 'classes'
    if (matchesPath(path, '/parents/feed')) return 'feed'
    if (matchesPath(path, '/staff')) return tab === 'timesheets' ? 'timesheets' : 'staff'
    if (matchesPath(path, '/montessori')) return 'curriculum'
    if (matchesPath(path, '/teacher-messages')) return 'messages'
    if (matchesPath(path, '/teacher-account')) return 'account'
    if (planningPaths.some((p) => matchesPath(path, p))) return 'planning'
    return 'today'
  }

  // Parent
  if (matchesPath(path, '/forms')) return 'forms'
  if (matchesPath(path, '/parents/feed')) return 'feed'
  if (matchesPath(path, '/parents/messages')) return 'messages'
  if (matchesPath(path, '/parents/newsletters')) return 'newsletters'
  if (matchesPath(path, '/parents/billing')) return 'billing'
  if (matchesPath(path, '/parents/education')) return 'education'
  if (matchesPath(path, '/parents/family')) return 'family'
  return 'home'
}

const MONTESSORI_LINK: NavLink = {
  href: '/montessori',
  label: 'Montessori Records',
  section: 'curriculum',
  icon: 'curriculum',
  module: 'curriculum',
  submodule: 'curriculum.montessori',
}

const ATTENDANCE_LINK: NavLink = {
  href: '/attendance',
  label: 'Daily Log & Attendance',
  section: 'attendance',
  icon: 'attendance',
  module: 'attendance',
  alternateModule: 'daily_care',
  submodule: 'attendance.daily_roster',
  alternateSubmodule: 'daily_care.infant_toddler_routines',
}

function classesLink(label: string): NavLink {
  return { href: '/classes', label, section: 'classes', icon: 'classes', module: 'scheduling', submodule: 'classes.rosters_cohorts' }
}

function operatorCommonGroups(learnerLabel: 'Children' | 'Students'): { head: NavGroup[]; tail: NavGroup[] } {
  const head: NavGroup[] = [
    {
      groupTitle: 'Overview',
      links: [
        { href: '/dashboard', label: 'Dashboard', section: 'home', icon: 'home' },
        { href: '/profile', label: 'Profile', section: 'profile', icon: 'profile' },
      ],
    },
    {
      groupTitle: 'Communication',
      links: [
        { href: '/parents', label: 'Messages', section: 'messages', icon: 'messages', module: 'communication' },
        { href: '/parents?tab=announcements', label: 'Announcements', section: 'announcements', icon: 'announcements', module: 'communication' },
        { href: '/newsletters', label: 'Newsletters & Outreach', section: 'newsletters', icon: 'newsletters', module: 'communication', submodule: 'newsletters.distribution', alternateSubmodule: 'newsletters.block_editor' },
      ],
    },
    {
      groupTitle: `${learnerLabel} & Admissions`,
      links: [
        { href: '/families', label: 'Families', section: 'families', icon: 'people', submodule: 'students.family_linking' },
        { href: '/students', label: learnerLabel, section: 'students', icon: 'people', submodule: 'students.directory' },
        { href: '/enrolment', label: 'Enrollment', section: 'enrolment', icon: 'admissions', module: 'admissions', submodule: 'admissions.inquiries_waitlist', alternateSubmodule: 'admissions.registration_contracts' },
        { href: '/forms', label: 'Forms', section: 'forms', icon: 'forms', module: 'forms', submodule: 'forms.builder_templates', alternateSubmodule: 'forms.sharing_distribution' },
      ],
    },
  ]
  const tail: NavGroup[] = [
    {
      groupTitle: 'Finance',
      links: [
        { href: '/billing', label: 'Tuition & Invoices', section: 'billing', icon: 'billing', module: 'billing', submodule: 'billing.tuition_invoicing' },
        { href: '/staff?tab=timesheets', label: 'Timesheets', section: 'timesheets', icon: 'schedule', submodule: 'staff.timeclock_timesheets' },
        { href: '/payroll', label: 'Payroll', section: 'payroll', icon: 'payroll', submodule: 'payroll.wages_compensation' },
      ],
    },
    {
      groupTitle: 'Administration',
      links: [
        { href: '/staff', label: 'Staff Directory', section: 'staff', icon: 'staff', submodule: 'staff.directory_roles' },
        { href: '/settings', label: 'Settings', section: 'settings', icon: 'settings' },
        { href: '/roles', label: 'Roles', section: 'roles', icon: 'roles' },
        { href: '/policy-consents', label: 'Policy Consents', section: 'policy-consents', icon: 'policy-consents' },
      ],
    },
  ]
  return { head, tail }
}

export function primaryNavigation(role: UserRole, archetype?: SchoolArchetype): NavGroup[] {
  if (isOperatorRole(role)) {
    if (archetype === 'childcare') {
      const { head, tail } = operatorCommonGroups('Children')
      return [
        ...head,
        {
          groupTitle: 'Classrooms & Learning',
          links: [classesLink('Rooms'), MONTESSORI_LINK, ATTENDANCE_LINK],
        },
        ...tail,
      ]
    }

    if (archetype === 'elementary') {
      const { head, tail } = operatorCommonGroups('Students')
      return [
        ...head,
        {
          groupTitle: 'Classrooms & Learning',
          links: [classesLink('Classrooms'), MONTESSORI_LINK, ATTENDANCE_LINK],
        },
        ...tail,
      ]
    }

    // Microschool, hybrid microschool, default & custom fallback
    const { head, tail } = operatorCommonGroups('Students')
    return [
      ...head,
      {
        groupTitle: 'Classrooms & Learning',
        links: [
          classesLink('Classes'),
          MONTESSORI_LINK,
          ATTENDANCE_LINK,
          { href: '/courses', label: 'Parent Education', section: 'parent-education', icon: 'learning', module: 'curriculum', submodule: 'curriculum.parent_education' },
        ],
      },
      ...tail,
    ]
  }

  if (role === 'teacher_guide' && archetype === 'childcare') {
    return [
      {
        groupTitle: 'Care',
        links: [
          { href: '/teacher-home', label: 'Today', section: 'today', icon: 'home' },
          { href: '/classes/room-log', label: 'Room Log', section: 'room-log', icon: 'feed', module: 'daily_care', submodule: 'daily_care.infant_toddler_routines' },
          { href: '/classes', label: 'Classroom Moments', section: 'feed', icon: 'feed', module: 'feed', submodule: 'feed.classroom_moments' },
          { href: '/staff?tab=timesheets', label: 'Timesheets', section: 'timesheets', icon: 'timesheets', submodule: 'staff.timeclock_timesheets' },
        ],
      },
      {
        groupTitle: 'My Rooms',
        links: [
          { href: '/classes', label: 'My Rooms', section: 'classes', icon: 'classes' },
        ],
      },
      {
        groupTitle: 'Communication',
        links: [
          { href: '/teacher-messages', label: 'Messages', section: 'messages', icon: 'messages', module: 'communication' },
        ],
      },
    ]
  }

  if (role === 'teacher_guide')
    return [
      {
        groupTitle: 'Today',
        links: [
          { href: '/teacher-home', label: "Today's Hub", section: 'today', icon: 'home' },
          { href: '/staff?tab=timesheets', label: 'Timesheets', section: 'timesheets', icon: 'timesheets', submodule: 'staff.timeclock_timesheets' },
        ],
      },
      {
        groupTitle: 'My Learners',
        links: [
          { href: '/classes', label: 'My Classes', section: 'classes', icon: 'classes' },
          { href: '/classes', label: 'Classroom Moments', section: 'feed', icon: 'feed', module: 'feed', submodule: 'feed.classroom_moments' },
        ],
      },
      {
        groupTitle: 'Communication',
        links: [
          { href: '/teacher-messages', label: 'Messages', section: 'messages', icon: 'messages', module: 'communication' },
        ],
      },
    ]

  // Parent
  return [
    {
      groupTitle: 'My Child',
      links: [
        { href: '/parents', label: 'Home', section: 'home', icon: 'home' },
        { href: '/parents/feed', label: 'Daily Feed', section: 'feed', icon: 'feed', module: 'feed', submodule: 'feed.classroom_moments' },
      ],
    },
    {
      groupTitle: 'Family & School',
      links: [
        { href: '/parents/messages', label: 'Messages', section: 'messages', icon: 'messages', module: 'communication' },
        { href: '/parents/newsletters', label: 'Newsletters & Outreach', section: 'newsletters', icon: 'newsletters', module: 'communication', submodule: 'newsletters.distribution', alternateSubmodule: 'newsletters.block_editor' },
        { href: '/forms', label: 'Forms', section: 'forms', icon: 'forms', module: 'forms', submodule: 'forms.builder_templates', alternateSubmodule: 'forms.sharing_distribution' },
        { href: '/parents/billing', label: 'Billing', section: 'billing', icon: 'billing', module: 'billing', submodule: 'billing.tuition_invoicing' },
        { href: '/parents/education', label: 'Parent Education', section: 'education', icon: 'learning', module: 'curriculum', submodule: 'curriculum.parent_education' },
        { href: '/parents/family', label: 'My Family', section: 'family', icon: 'family' },
      ],
    },
  ]
}

export function filterNavigationByModules(
  groups: NavGroup[],
  visibility: ModuleVisibility,
  archetype?: SchoolArchetype,
): NavGroup[] {
  const _archetype = archetype ?? (visibility ? detectArchetype(visibility) : 'custom')
  void _archetype
  return groups
    .map((group) => ({
      ...group,
      links: group.links.filter((link) => isLinkVisible(link, visibility)),
    }))
    .filter((group) => group.links.length > 0)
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

function getModuleValue(visibility: ModuleVisibility, key?: ModuleKey | 'admissions'): boolean | undefined {
  if (!key) return undefined
  const raw = visibility as unknown as Record<string, unknown>
  if (key === 'admissions') {
    if (typeof raw.admissions === 'boolean') {
      return Boolean(raw.admissions)
    }
    if (typeof raw.enrolment === 'boolean') {
      return Boolean(raw.enrolment)
    }
    return undefined
  }
  if (typeof visibility[key] === 'boolean') {
    return Boolean(visibility[key])
  }
  return undefined
}

/**
 * Link visibility rules:
 * - `submodule` (or `alternateSubmodule`) takes precedence when the visibility record carries an explicit
 *   boolean for it: the link shows if either is true.
 * - If neither submodule key is present on the record (e.g. an un-normalized legacy record), fall back to
 *   the legacy `module`/`alternateModule` check; with no module either, the link stays visible.
 * - Links with only `module` behave as before; links with neither are always visible.
 */
function isLinkVisible(link: NavLink, visibility: ModuleVisibility): boolean {
  // An explicitly disabled parent module always wins over preset submodule flags.
  if (link.module && !link.alternateModule && getModuleValue(visibility, link.module) === false) return false
  if (link.submodule || link.alternateSubmodule) {
    const states = [link.submodule, link.alternateSubmodule]
      .filter((k): k is SubmoduleKey => Boolean(k))
      .map((k) => getSubmoduleValue(visibility, k))
      .filter((v): v is boolean => typeof v === 'boolean')
    if (states.length > 0) return states.some(Boolean)
  }
  if (!link.module && !link.alternateModule) return true
  const modVal = getModuleValue(visibility, link.module)
  const altModVal = getModuleValue(visibility, link.alternateModule)
  if (typeof modVal === 'boolean' || typeof altModVal === 'boolean') {
    return Boolean(modVal || altModVal)
  }
  return true
}

export function flatPrimaryNavigation(role: UserRole, archetype?: SchoolArchetype): NavLink[] {
  return primaryNavigation(role, archetype).flatMap((group) => group.links)
}

/**
 * @deprecated Workspace navigation (top horizontal sub-nav) has been retired in favor of
 * unified sidebar navigation. Retained for backwards compatibility and test parity.
 */
export function workspaceNavigation(
  role: UserRole,
  path: string,
  tab: string,
  visibility: ModuleVisibility,
): { links: NavLink[]; secondary: NavLink[] } {
  const section = navigationSection(role, path, tab)
  let links: NavLink[] = []
  const secondary: NavLink[] = []

  if (isOperatorRole(role)) {
    if (['classes', 'curriculum'].includes(section) || teachingPaths.some((p) => matchesPath(path, p))) {
      links = [
        { href: '/classes', label: 'Classes', section: 'classes', module: 'scheduling', submodule: 'classes.rosters_cohorts' },
        { href: '/montessori', label: 'Montessori Records', section: 'curriculum', module: 'curriculum', submodule: 'curriculum.montessori' },
      ]
    }
    if (section === 'payroll' || matchesPath(path, '/payroll') || (matchesPath(path, '/staff') && tab === 'timesheets')) {
      links = [
        { href: '/payroll', label: 'Payroll Overview', section: 'payroll' },
        { href: '/payroll?tab=compensation', label: 'Staff Compensation', section: 'payroll' },
        { href: '/staff?tab=timesheets', label: 'Timesheets', section: 'payroll' },
      ]
    }
    if (['families', 'students', 'attendance', 'staff', 'enrolment'].includes(section) && tab !== 'timesheets') {
      links = [
        { href: '/families', label: 'Families', section: 'families', submodule: 'students.family_linking' },
        { href: '/students', label: 'Students', section: 'students', submodule: 'students.directory' },
        { href: '/attendance', label: 'Attendance', section: 'attendance', module: 'attendance' },
        { href: '/staff', label: 'Teachers', section: 'staff' },
        { href: '/enrolment', label: 'Enrollment', section: 'enrolment' },
      ]
    }
    if (section === 'announcements' || section === 'messages' || section === 'directory' || section === 'forms') {
      links = [
        { href: '/parents', label: 'Messages', section: 'messages', module: 'communication' },
        { href: '/parents?tab=announcements', label: 'Announcements', section: 'announcements', module: 'communication' },
        { href: '/forms', label: 'Forms', section: 'forms', module: 'forms' },
      ]
    }
  } else if (role === 'teacher_guide' && section === 'today') {
    links = [
      { href: '/teacher-home', label: 'Today', section: 'today' },
    ]
  }

  const visible = (l: NavLink) => isLinkVisible(l, visibility)
  return { links: links.filter(visible), secondary: secondary.filter(visible) }
}

export function workspaceLinkActive(href: string, path: string, tab: string) {
  const [base, query] = href.split('?')
  if (query) {
    const qTab = new URLSearchParams(query).get('tab')
    return matchesPath(path, base) && tab === qTab
  }
  if (tab && (path === '/staff' || path === '/payroll')) {
    return path === base && !tab
  }
  if (base === '/parents')
    return path === base && tab === (query ? new URLSearchParams(query).get('tab') : '')
  return matchesPath(path, base)
}

export const getPrimaryNavGroups = primaryNavigation
export const getActiveNavigationState = navigationSection
