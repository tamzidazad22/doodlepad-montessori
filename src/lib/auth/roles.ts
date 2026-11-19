export type UserRole = 'operator' | 'parent' | 'student' | 'teacher_guide'

type UserLike =
  | {
      app_metadata?: Record<string, unknown>
      user_metadata?: Record<string, unknown>
    }
  | null
  | undefined

export function getUserRole(user: UserLike): UserRole {
  const rawRole =
    (user?.app_metadata?.role as string | undefined) ??
    (user?.user_metadata?.role as string | undefined)

  if (rawRole === 'parent' || rawRole === 'student' || rawRole === 'teacher_guide') {
    return rawRole
  }

  if (rawRole === 'teacher') {
    return 'teacher_guide'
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
      return '/teacher-home'
    default:
      return '/dashboard'
  }
}

export function canAccessPath(role: UserRole, pathname: string) {
  if (role === 'operator') return true

  const allowedPrefixes: Record<UserRole, string[]> = {
    operator: ['/dashboard', '/staff', '/courses', '/settings'],
    parent: ['/parents', '/forms'],
    student: [
      '/student-home',
      '/student-learning',
      '/student-work',
      '/student-messages',
      '/student-account',
    ],
    teacher_guide: [
      '/classes',
      '/activities',
      '/sessions',
      '/teaching',
      '/teacher-home',
      '/teacher-classes',
      '/teacher-progress',
      '/teacher-messages',
      '/teacher-learners',
      '/teacher-account',
      '/lesson-planning',
      '/courses',
    ],
  }

  return allowedPrefixes[role].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}
