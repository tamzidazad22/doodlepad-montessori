export type UserRole = 'operator' | 'parent' | 'student' | 'teacher_guide'

type UserLike =
  | {
      app_metadata?: Record<string, unknown>
      user_metadata?: Record<string, unknown>
    }
  | null
  | undefined

export function getUserRole(user: UserLike): UserRole {
  const rawRole = user?.app_metadata?.role || user?.user_metadata?.role

  if (rawRole === 'parent' || rawRole === 'student' || rawRole === 'teacher_guide') {
    return rawRole
  }

  return 'operator'
}

export function getRoleHomePath(role: UserRole) {
  switch (role) {
    case 'parent':
      return '/parents'
    case 'student':
      return '/student-home'
    case 'teacher_guide':
      return '/guide-home'
    default:
      return '/dashboard'
  }
}

export function canAccessPath(role: UserRole, pathname: string) {
  if (role === 'operator') return true

  const allowedPrefixes: Record<UserRole, string[]> = {
    operator: ['/dashboard', '/staff', '/courses', '/quizzes', '/settings'],
    parent: ['/parents', '/forms'],
    student: [
      '/student-home',
      '/student-routine',
      '/student-learning',
      '/student-study',
      '/student-homework',
      '/student-exams',
      '/student-courses',
      '/student-work',
    ],
    teacher_guide: [
      '/activities',
      '/sessions',
      '/teaching',
      '/guide-home',
      '/guide-classes',
      '/guide-progress',
      '/lesson-planning',
      '/assignments',
      '/courses',
      '/quizzes',
    ],
  }

  return allowedPrefixes[role].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}
