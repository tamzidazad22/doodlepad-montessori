import type { UserRole } from './auth/roles'
import type { ModuleVisibility, ModuleKey } from './modules'
export type NavLink = { href: string; label: string; section: string; module?: ModuleKey }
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
export function navigationSection(role: UserRole, path: string, tab = '') {
  if (role === 'operator') {
    if (teachingPaths.some((p) => matchesPath(path, p))) return 'teaching'
    if (['/people', '/families', '/students', '/staff', '/enrolment', '/attendance'].some((p) => matchesPath(path, p)))
      return 'people'
    if (path === '/payroll' || matchesPath(path, '/payroll')) return 'payroll'
    if (path === '/billing') return 'billing'
    if (path === '/parents' || path === '/forms') return 'families'
    return path === '/settings' ? 'settings' : 'home'
  }
  if (role === 'teacher_guide') {
    if (path === '/teacher-classes' || matchesPath(path, '/teacher-learners')) return 'classes'
    if (path === '/teacher-progress') return 'progress'
    if (path === '/teacher-messages') return 'messages'
    if (path === '/teacher-account') return 'account'
    return planningPaths.some((p) => matchesPath(path, p)) ? 'planning' : 'today'
  }
  if (role === 'student') {
    if (matchesPath(path, '/student-work'))
      return 'work'
    if (path === '/student-messages') return 'messages'
    if (path === '/student-account') return 'account'
    return matchesPath(path, '/student-learning') ? 'learning' : 'today'
  }
  if (path === '/forms') return 'forms'
  if (path === '/parents/feed' || matchesPath(path, '/parents/feed')) return 'feed'
  if (path === '/parents/schedule') return 'schedule'
  if (path === '/parents/messages') return 'messages'
  if (path === '/parents/billing') return 'billing'
  if (path === '/parents/family') return 'family'
  return 'home'
}
export function primaryNavigation(role: UserRole): NavLink[] {
  if (role === 'operator')
    return [
      { href: '/dashboard', label: 'Home', section: 'home' },
      { href: '/classes', label: 'Teaching', section: 'teaching' },
      { href: '/families', label: 'People', section: 'people' },
      { href: '/parents', label: 'Communicate', section: 'families' },
      { href: '/billing', label: 'Billing', section: 'billing', module: 'billing' },
    ]
  if (role === 'teacher_guide')
    return [
      { href: '/teacher-home', label: 'Today', section: 'today' },
      { href: '/teacher-classes', label: 'My classes', section: 'classes' },
      { href: '/activities', label: 'Activities', section: 'planning' },
      { href: '/teacher-progress', label: 'Progress', section: 'progress' },
      { href: '/teacher-messages', label: 'Messages', section: 'messages' },
    ]
  if (role === 'student')
    return [
      { href: '/student-home', label: 'Today', section: 'today' },
      { href: '/student-learning', label: 'My learning', section: 'learning' },
      { href: '/student-work', label: 'My work', section: 'work' },
      { href: '/student-messages', label: 'Messages', section: 'messages' },
    ]
  return [
    { href: '/parents', label: 'Home', section: 'home' },
    { href: '/parents/feed', label: 'Daily feed', section: 'feed' },
    { href: '/parents/schedule', label: 'Schedule', section: 'schedule' },
    { href: '/parents/messages', label: 'Messages', section: 'messages' },
    { href: '/forms', label: 'Forms', section: 'forms', module: 'forms' },
    { href: '/parents/billing', label: 'Billing', section: 'billing', module: 'billing' },
    { href: '/parents/family', label: 'My family', section: 'family' },
  ]
}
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
    if (section === 'teaching') {
      links = [
        { href: '/classes', label: 'Classes', section },
        { href: '/curriculum', label: 'Curriculum', section },
        { href: '/activities', label: 'Activities', section },
        { href: '/sessions', label: 'Schedule', section, module: 'scheduling' },
        { href: '/learning-progress', label: 'Progress', section },
      ]
    }
    if (section === 'payroll') {
      links = [
        { href: '/payroll', label: 'Payroll Overview', section },
        { href: '/payroll?tab=compensation', label: 'Staff Compensation', section },
        { href: '/staff?tab=timesheets', label: 'Timesheets', section },
      ]
    }
    if (section === 'people')
      links = [
        { href: '/families', label: 'Families', section },
        { href: '/students', label: 'Students', section },
        { href: '/attendance', label: 'Attendance', section, module: 'attendance' },
        { href: '/staff', label: 'Teachers', section },
        { href: '/enrolment', label: 'Enrolment', section },
      ]
    if (section === 'families')
      links = [
        { href: '/parents', label: 'Announcements', section },
        { href: '/forms', label: 'Forms', section, module: 'forms' },
      ]
  } else if (role === 'teacher_guide' && section === 'today')
    links = [
      { href: '/teacher-home', label: 'Today', section },
      { href: '/sessions', label: 'Sessions', section },
    ]
  else if (role === 'student') {
    links = []
  }
  const visible = (l: NavLink) => !l.module || visibility[l.module]
  return { links: links.filter(visible), secondary: secondary.filter(visible) }
}
export function workspaceLinkActive(href: string, path: string, tab: string) {
  const [base, query] = href.split('?')
  if (base === '/parents')
    return path === base && tab === (query ? new URLSearchParams(query).get('tab') : '')
  return matchesPath(path, base)
}
