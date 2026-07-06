export type UserRole = 'operator' | 'parent' | 'student' | 'teacher_guide'

type UserLike = {
  app_metadata?: Record<string, unknown>
  user_metadata?: Record<string, unknown>
} | null | undefined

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
      return '/parent-home'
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
    parent: ['/parent-home', '/parents'],
    student: ['/student-home', '/student-routine', '/student-study', '/student-homework', '/student-exams', '/student-courses'],
    teacher_guide: ['/guide-home', '/lesson-planning', '/assignments', '/courses', '/quizzes'],
  }

  return allowedPrefixes[role].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}
