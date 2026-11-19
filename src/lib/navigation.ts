import type { UserRole } from './auth/roles'
import { detectArchetype, type ModuleVisibility, type ModuleKey, type SchoolArchetype } from './modules'

export type NavLink = {
  href: string
  label: string
  section: string
  icon?: string
  module?: ModuleKey
  alternateModule?: ModuleKey
}

export type NavGroup = {
  groupTitle?: string
  links: NavLink[]
}

const teachingPaths = [
  '/learning-progress',
  '/activities',
  '/sessions',
  '/classes',
  '/curriculum',
  '/teaching',
  '/lesson-planning',
  '/courses',
  '/scheduling',
]

const planningPaths = [
  '/activities',
  '/teaching',
  '/lesson-planning',
  '/courses',
]

export const matchesPath = (path: string, prefix: string) =>
  path === prefix || path.startsWith(prefix + '/')

export function navigationSection(role: UserRole, path: string, tab = ''): string {
  if ((role === 'operator' || role === 'teacher_guide') && matchesPath(path, '/classes/room-log')) {
    return 'room-log'
  }
  if (role === 'operator') {
    if (matchesPath(path, '/dashboard')) return 'home'
    if (matchesPath(path, '/attendance')) return 'attendance'
    if (matchesPath(path, '/enrolment')) return 'enrolment'
    if (matchesPath(path, '/families')) return 'families'
    if (matchesPath(path, '/students')) return 'students'
    if (matchesPath(path, '/forms')) return 'forms'
    if (matchesPath(path, '/classes')) return 'classes'
    if (matchesPath(path, '/sessions') || matchesPath(path, '/scheduling')) return 'schedule'
    if (matchesPath(path, '/learning-progress')) return 'progress'
    if (
      matchesPath(path, '/curriculum') ||
      matchesPath(path, '/activities') ||
      matchesPath(path, '/teaching') ||
      matchesPath(path, '/lesson-planning') ||
      matchesPath(path, '/courses')
    ) {
      return 'curriculum'
    }
    if (matchesPath(path, '/parents')) return 'announcements'
    if (matchesPath(path, '/billing')) return 'billing'
    if (matchesPath(path, '/staff')) return 'staff'
    if (matchesPath(path, '/payroll')) return 'payroll'
    if (matchesPath(path, '/settings')) return 'settings'
    if (matchesPath(path, '/roles')) return 'roles'
    return 'home'
  }

  if (role === 'teacher_guide') {
    if (matchesPath(path, '/teacher-classes') || matchesPath(path, '/teacher-learners')) return 'classes'
    if (matchesPath(path, '/teacher-progress')) return 'progress'
    if (matchesPath(path, '/teacher-messages')) return 'messages'
    if (matchesPath(path, '/teacher-account')) return 'account'
    if (matchesPath(path, '/sessions') || matchesPath(path, '/scheduling')) return 'schedule'
    if (planningPaths.some((p) => matchesPath(path, p))) return 'planning'
    return matchesPath(path, '/teacher-home') ? 'today' : 'today'
  }

  if (role === 'student') {
    if (matchesPath(path, '/student-work')) return 'work'
    if (matchesPath(path, '/student-messages')) return 'messages'
    if (matchesPath(path, '/student-account')) return 'account'
    return matchesPath(path, '/student-learning') ? 'learning' : 'today'
  }

  // Parent
  if (matchesPath(path, '/forms')) return 'forms'
  if (matchesPath(path, '/parents/feed')) return 'feed'
  if (matchesPath(path, '/parents/schedule')) return 'schedule'
  if (matchesPath(path, '/parents/messages')) return 'messages'
  if (matchesPath(path, '/parents/billing')) return 'billing'
  if (matchesPath(path, '/parents/family')) return 'family'
  return 'home'
}

export function primaryNavigation(role: UserRole, archetype?: SchoolArchetype): NavGroup[] {
  if (role === 'operator') {
    if (archetype === 'childcare') {
      return [
        {
          groupTitle: 'Care & Kiosk',
          links: [
            { href: '/dashboard', label: 'Home', section: 'home', icon: 'home' },
            { href: '/attendance', label: 'Attendance & Kiosk', section: 'attendance', icon: 'attendance', module: 'attendance' },
            { href: '/classes/room-log', label: 'Room Log', section: 'room-log', icon: 'feed', module: 'daily_care' },
          ],
        },
        {
          groupTitle: 'Learning & Routines',
          links: [
            { href: '/curriculum', label: 'Learning Plans', section: 'curriculum', icon: 'curriculum', module: 'curriculum' },
            { href: '/learning-progress', label: 'Progress', section: 'progress', icon: 'progress', module: 'portfolios', alternateModule: 'gradebook' },
            { href: '/classes', label: 'Rooms', section: 'classes', icon: 'classes', module: 'scheduling' },
            { href: '/sessions', label: 'Room Schedule', section: 'schedule', icon: 'schedule', module: 'scheduling' },
          ],
        },
        {
          groupTitle: 'Children & Families',
          links: [
            { href: '/enrolment', label: 'Enrolment', section: 'enrolment', icon: 'work' },
            { href: '/families', label: 'Families', section: 'families', icon: 'people' },
            { href: '/students', label: 'Children', section: 'students', icon: 'people' },
            { href: '/forms', label: 'Forms', section: 'forms', icon: 'forms', module: 'forms' },
          ],
        },
        {
          groupTitle: 'Family Connection',
          links: [
            { href: '/parents', label: 'Messages & Announcements', section: 'announcements', icon: 'announcements', module: 'communication' },
          ],
        },
        {
          groupTitle: 'Care Center Operations',
          links: [
            { href: '/billing', label: 'Tuition & Billing', section: 'billing', icon: 'billing', module: 'billing' },
            { href: '/staff', label: 'Caregivers', section: 'staff', icon: 'people' },
            { href: '/payroll', label: 'Payroll', section: 'payroll', icon: 'payroll' },
          ],
        },
        {
          groupTitle: 'Administration',
          links: [
            { href: '/settings', label: 'Settings', section: 'settings', icon: 'settings' },
            { href: '/roles', label: 'Roles', section: 'roles', icon: 'roles' },
          ],
        },
      ]
    }

    if (archetype === 'microschool') {
      return [
        {
          groupTitle: 'School Operations',
          links: [
            { href: '/dashboard', label: 'Home', section: 'home', icon: 'home' },
            { href: '/attendance', label: 'Attendance', section: 'attendance', icon: 'attendance', module: 'attendance' },
            { href: '/sessions', label: 'Schedule', section: 'schedule', icon: 'schedule', module: 'scheduling' },
            { href: '/classes/room-log', label: 'Daily Activity Log', section: 'room-log', icon: 'feed', module: 'daily_care' },
          ],
        },
        {
          groupTitle: 'Inquiry & Mastery',
          links: [
            { href: '/learning-progress', label: 'Living Portfolios', section: 'progress', icon: 'progress', module: 'portfolios' },
            { href: '/curriculum', label: 'Curriculum & Quests', section: 'curriculum', icon: 'curriculum', module: 'curriculum' },
            { href: '/classes', label: 'Classes', section: 'classes', icon: 'classes', module: 'scheduling' },
          ],
        },
        {
          groupTitle: 'Learners & Families',
          links: [
            { href: '/enrolment', label: 'Enrolment', section: 'enrolment', icon: 'work' },
            { href: '/families', label: 'Families', section: 'families', icon: 'people' },
            { href: '/students', label: 'Learners', section: 'students', icon: 'people' },
            { href: '/forms', label: 'Forms', section: 'forms', icon: 'forms', module: 'forms' },
            { href: '/parents', label: 'Messages & Announcements', section: 'announcements', icon: 'announcements', module: 'communication' },
          ],
        },
        {
          groupTitle: 'Tuition & ESAs',
          links: [
            { href: '/billing', label: 'Invoicing & Billing', section: 'billing', icon: 'billing', module: 'billing' },
          ],
        },
        {
          groupTitle: 'Guides & Payroll',
          links: [
            { href: '/staff', label: 'Guides & Staff', section: 'staff', icon: 'people' },
            { href: '/payroll', label: 'Payroll', section: 'payroll', icon: 'payroll' },
          ],
        },
        {
          groupTitle: 'Administration',
          links: [
            { href: '/settings', label: 'Settings', section: 'settings', icon: 'settings' },
            { href: '/roles', label: 'Roles', section: 'roles', icon: 'roles' },
          ],
        },
      ]
    }

    if (archetype === 'elementary') {
      return [
        {
          groupTitle: 'School Operations',
          links: [
            { href: '/dashboard', label: 'Home', section: 'home', icon: 'home' },
            { href: '/attendance', label: 'Period Attendance', section: 'attendance', icon: 'attendance', module: 'attendance' },
            { href: '/sessions', label: 'Bell Schedule', section: 'schedule', icon: 'schedule', module: 'scheduling' },
            { href: '/classes/room-log', label: 'Student Activity Log', section: 'room-log', icon: 'feed', module: 'daily_care' },
          ],
        },
        {
          groupTitle: 'Academics & Standards',
          links: [
            { href: '/curriculum', label: 'Curriculum & Units', section: 'curriculum', icon: 'curriculum', module: 'curriculum' },
            { href: '/learning-progress', label: 'Student Progress', section: 'progress', icon: 'progress', module: 'gradebook' },
            { href: '/classes', label: 'Classrooms', section: 'classes', icon: 'classes', module: 'scheduling' },
          ],
        },
        {
          groupTitle: 'Students & Records',
          links: [
            { href: '/enrolment', label: 'Enrolment', section: 'enrolment', icon: 'work' },
            { href: '/families', label: 'Families', section: 'families', icon: 'people' },
            { href: '/students', label: 'Students', section: 'students', icon: 'people' },
            { href: '/forms', label: 'Forms', section: 'forms', icon: 'forms', module: 'forms' },
            { href: '/parents', label: 'Messages & Announcements', section: 'announcements', icon: 'announcements', module: 'communication' },
          ],
        },
        {
          groupTitle: 'Tuition & Finance',
          links: [
            { href: '/billing', label: 'Invoicing & Billing', section: 'billing', icon: 'billing', module: 'billing' },
          ],
        },
        {
          groupTitle: 'Faculty & Payroll',
          links: [
            { href: '/staff', label: 'Teachers & Faculty', section: 'staff', icon: 'people' },
            { href: '/payroll', label: 'Payroll', section: 'payroll', icon: 'payroll' },
          ],
        },
        {
          groupTitle: 'Administration',
          links: [
            { href: '/settings', label: 'Settings', section: 'settings', icon: 'settings' },
            { href: '/roles', label: 'Roles', section: 'roles', icon: 'roles' },
          ],
        },
      ]
    }

    // Default / custom fallback: keep clean logical groups for backwards compatibility
    return [
      {
        groupTitle: 'Daily Operations',
        links: [
          { href: '/dashboard', label: 'Home', section: 'home', icon: 'home' },
          { href: '/attendance', label: 'Attendance', section: 'attendance', icon: 'attendance', module: 'attendance' },
        ],
      },
      {
        groupTitle: 'Students & Families',
        links: [
          { href: '/enrolment', label: 'Enrolment', section: 'enrolment', icon: 'work' },
          { href: '/families', label: 'Families', section: 'families', icon: 'people' },
          { href: '/students', label: 'Students', section: 'students', icon: 'people' },
          { href: '/forms', label: 'Forms', section: 'forms', icon: 'forms', module: 'forms' },
        ],
      },
      {
        groupTitle: 'Academics',
        links: [
          { href: '/classes', label: 'Classes', section: 'classes', icon: 'classes', module: 'scheduling' },
          { href: '/curriculum', label: 'Curriculum', section: 'curriculum', icon: 'teaching', module: 'curriculum' },
          { href: '/sessions', label: 'Schedule', section: 'schedule', icon: 'schedule', module: 'scheduling' },
          { href: '/learning-progress', label: 'Progress', section: 'progress', icon: 'progress', module: 'portfolios' },
        ],
      },
      {
        groupTitle: 'Communication',
        links: [
          { href: '/parents', label: 'Messages & Announcements', section: 'announcements', icon: 'messages', module: 'communication' },
        ],
      },
      {
        groupTitle: 'Finances & Admin',
        links: [
          { href: '/billing', label: 'Billing', section: 'billing', icon: 'billing', module: 'billing' },
          { href: '/staff', label: 'Staff & Teachers', section: 'staff', icon: 'people' },
          { href: '/payroll', label: 'Payroll', section: 'payroll', icon: 'payroll' },
          { href: '/settings', label: 'Settings', section: 'settings', icon: 'settings' },
        ],
      },
    ]
  }

  if (role === 'teacher_guide' && archetype === 'childcare') {
    return [
      {
        groupTitle: 'Care',
        links: [
          { href: '/teacher-home', label: 'Today', section: 'today', icon: 'home' },
          { href: '/classes/room-log', label: 'Room Log', section: 'room-log', icon: 'feed', module: 'daily_care' },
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
          { href: '/sessions', label: archetype === 'elementary' ? 'Bell Schedule' : 'Sessions Calendar', section: 'schedule', icon: 'schedule', module: 'scheduling' },
        ],
      },
      {
        groupTitle: 'My Learners',
        links: [
          { href: '/teacher-classes', label: 'My Classes', section: 'classes', icon: 'classes', module: 'scheduling' },
          { href: '/activities', label: 'Activities', section: 'planning', icon: 'planning', module: 'curriculum' },
          { href: '/teacher-progress', label: 'Student Progress', section: 'progress', icon: 'progress', module: 'portfolios', alternateModule: 'gradebook' },
        ],
      },
      {
        groupTitle: 'Communication',
        links: [
          { href: '/teacher-messages', label: 'Messages', section: 'messages', icon: 'messages', module: 'communication' },
        ],
      },
    ]

  if (role === 'student')
    return [
      {
        groupTitle: 'My Learning',
        links: [
          { href: '/student-home', label: 'Today', section: 'today', icon: 'home' },
          { href: '/student-learning', label: 'My Learning', section: 'learning', icon: 'learning', module: 'curriculum' },
          { href: '/student-work', label: 'My Work', section: 'work', icon: 'work' },
          { href: '/student-messages', label: 'Messages', section: 'messages', icon: 'messages', module: 'communication' },
        ],
      },
    ]

  // Parent
  return [
    {
      groupTitle: 'My Child',
      links: [
        { href: '/parents', label: 'Home', section: 'home', icon: 'home' },
        { href: '/parents/feed', label: 'Daily Feed', section: 'feed', icon: 'feed', module: 'feed' },
        { href: '/parents/schedule', label: 'Schedule', section: 'schedule', icon: 'schedule', module: 'scheduling' },
      ],
    },
    {
      groupTitle: 'Family & School',
      links: [
        { href: '/parents/messages', label: 'Messages', section: 'messages', icon: 'messages', module: 'communication' },
        { href: '/forms', label: 'Forms', section: 'forms', icon: 'forms', module: 'forms' },
        { href: '/parents/billing', label: 'Billing', section: 'billing', icon: 'billing', module: 'billing' },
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
  return groups
    .map((group) => ({
      ...group,
      links: group.links.filter((link) => !link.module || Boolean(visibility[link.module]) || Boolean(link.alternateModule && visibility[link.alternateModule])),
    }))
    .filter((group) => group.links.length > 0)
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

  if (role === 'operator') {
    if (['classes', 'curriculum', 'schedule', 'progress'].includes(section) || teachingPaths.some((p) => matchesPath(path, p))) {
      links = [
        { href: '/classes', label: 'Classes', section: 'classes' },
        { href: '/curriculum', label: 'Curriculum', section: 'curriculum' },
        { href: '/activities', label: 'Activities', section: 'curriculum' },
        { href: '/sessions', label: 'Schedule', section: 'schedule', module: 'scheduling' },
        { href: '/learning-progress', label: 'Progress', section: 'progress' },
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
        { href: '/families', label: 'Families', section: 'families' },
        { href: '/students', label: 'Students', section: 'students' },
        { href: '/attendance', label: 'Attendance', section: 'attendance', module: 'attendance' },
        { href: '/staff', label: 'Teachers', section: 'staff' },
        { href: '/enrolment', label: 'Enrolment', section: 'enrolment' },
      ]
    }
    if (section === 'announcements' || section === 'forms') {
      links = [
        { href: '/parents', label: 'Messages & Announcements', section: 'announcements', module: 'communication' },
        { href: '/forms', label: 'Forms', section: 'forms', module: 'forms' },
      ]
    }
  } else if (role === 'teacher_guide' && section === 'today') {
    links = [
      { href: '/teacher-home', label: 'Today', section: 'today' },
      { href: '/sessions', label: 'Sessions', section: 'schedule' },
    ]
  } else if (role === 'student') {
    links = []
  }

  const visible = (l: NavLink) => !l.module || visibility[l.module]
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
