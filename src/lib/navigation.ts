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
  '/assignments',
  '/quizzes',
  '/scheduling',
]
const planningPaths = [
  '/activities',
  '/teaching',
  '/lesson-planning',
  '/courses',
  '/assignments',
  '/quizzes',
]
export const matchesPath = (path: string, prefix: string) =>
  path === prefix || path.startsWith(prefix + '/')
export function navigationSection(role: UserRole, path: string, tab = '') {
  if (role === 'operator') {
    if (teachingPaths.some((p) => matchesPath(path, p))) return 'teaching'
    if (
      ['/people', '/students', '/staff'].some((p) => matchesPath(path, p)) ||
      (path === '/parents' && tab === 'directory')
    )
      return 'people'
    if (path === '/parents' || path === '/forms') return 'families'
    return path === '/settings' ? 'settings' : 'home'
  }
  if (role === 'teacher_guide') {
    if (path === '/guide-classes') return 'classes'
    if (path === '/guide-progress') return 'progress'
    return planningPaths.some((p) => matchesPath(path, p)) ? 'planning' : 'today'
  }
  if (role === 'student') {
    if (['/student-work', '/student-homework', '/student-exams'].some((p) => matchesPath(path, p)))
      return 'work'
    return ['/student-learning', '/student-study', '/student-courses'].some((p) =>
      matchesPath(path, p),
    )
      ? 'learning'
      : 'today'
  }
  return path === '/forms' ? 'forms' : 'families'
}
export function primaryNavigation(role: UserRole): NavLink[] {
  if (role === 'operator')
    return [
      { href: '/dashboard', label: 'Home', section: 'home' },
      { href: '/classes', label: 'Teaching', section: 'teaching' },
      { href: '/students', label: 'People', section: 'people' },
      { href: '/parents', label: 'Families', section: 'families' },
    ]
  if (role === 'teacher_guide')
    return [
      { href: '/guide-home', label: 'Today', section: 'today' },
      { href: '/guide-classes', label: 'My classes', section: 'classes' },
      { href: '/teaching', label: 'Planning', section: 'planning' },
      { href: '/guide-progress', label: 'Progress', section: 'progress' },
    ]
  if (role === 'student')
    return [
      { href: '/student-home', label: 'Today', section: 'today' },
      { href: '/student-learning', label: 'My learning', section: 'learning' },
      { href: '/student-work', label: 'My work', section: 'work' },
    ]
  return [
    { href: '/parents', label: 'Family portal', section: 'families' },
    { href: '/forms', label: 'Forms', section: 'forms', module: 'forms' },
  ]
}
export function workspaceNavigation(
  role: UserRole,
  path: string,
  tab: string,
  visibility: ModuleVisibility,
): { links: NavLink[]; secondary: NavLink[] } {
  const section = navigationSection(role, path, tab)
  let links: NavLink[] = [],
    secondary: NavLink[] = []
  const planning: NavLink[] = [
    { href: '/teaching', label: 'Overview', section: 'planning' },
    { href: '/activities', label: 'Unit activities', section: 'planning' },
    { href: '/lesson-planning', label: 'Lessons', section: 'planning' },
    { href: '/courses', label: 'Courses', section: 'planning', module: 'courses' },
    { href: '/assignments', label: 'Assignments', section: 'planning', module: 'assignments' },
    { href: '/quizzes', label: 'Assessments', section: 'planning', module: 'quizzes' },
  ]
  if (role === 'operator') {
    if (section === 'teaching') {
      links = [
        { href: '/classes', label: 'Classes', section },
        { href: '/curriculum', label: 'Curriculum', section },
        { href: '/teaching', label: 'Planning', section },
        { href: '/sessions', label: 'Schedule', section, module: 'scheduling' },
        { href: '/learning-progress', label: 'Progress', section },
      ]
      if (planningPaths.some((p) => matchesPath(path, p))) secondary = planning
    }
    if (section === 'people')
      links = [
        { href: '/students', label: 'Students', section },
        { href: '/staff', label: 'Guides & staff', section },
        { href: '/parents?tab=directory', label: 'Family contacts', section },
      ]
    if (section === 'families')
      links = [
        { href: '/parents', label: 'Announcements', section },
        { href: '/forms', label: 'Forms', section, module: 'forms' },
        { href: '/parents?tab=bills', label: 'Billing', section, module: 'billing' },
      ]
  } else if (role === 'teacher_guide' && section === 'planning') links = planning
  else if (role === 'teacher_guide' && section === 'today')
    links = [
      { href: '/guide-home', label: 'Today', section },
      { href: '/sessions', label: 'Sessions', section },
    ]
  else if (role === 'student') {
    if (section === 'today')
      links = [
        { href: '/student-home', label: 'Today', section },
        { href: '/student-routine', label: 'Schedule', section, module: 'scheduling' },
      ]
    if (section === 'learning')
      links = [
        { href: '/student-learning', label: 'Subjects', section },
        { href: '/student-study', label: 'Materials', section, module: 'studentStudy' },
        { href: '/student-courses', label: 'Courses', section, module: 'studentCourses' },
      ]
    if (section === 'work')
      links = [
        { href: '/student-work', label: 'Overview', section },
        { href: '/student-homework', label: 'Assignments', section, module: 'studentHomework' },
        { href: '/student-exams', label: 'Assessments', section, module: 'studentExams' },
      ]
  }
  const visible = (l: NavLink) => !l.module || visibility[l.module]
  return { links: links.filter(visible), secondary: secondary.filter(visible) }
}
export function workspaceLinkActive(href: string, path: string, tab: string) {
  const [base, query] = href.split('?')
  if (base === '/parents')
    return path === base && tab === (query ? new URLSearchParams(query).get('tab') : '')
  if (base === '/teaching') return planningPaths.some((p) => matchesPath(path, p))
  return matchesPath(path, base)
}
