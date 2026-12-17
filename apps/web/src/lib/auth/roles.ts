import { ADMIN_EMAILS } from '@/lib/supabase/admin'

export type UserRole = 'operator' | 'parent' | 'student' | 'teacher_guide' | 'super_admin' | 'admin'

type UserLike =
  | {
      app_metadata?: Record<string, unknown>
      user_metadata?: Record<string, unknown>
      email?: string | null
    }
  | null
  | undefined

const SUPER_ADMIN_EMAILS = (process.env.SUPER_ADMIN_EMAILS ?? 'tamzidazad1@gmail.com')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean)

const PLATFORM_ADMIN_EMAILS = (process.env.ADMIN_EMAILS || (ADMIN_EMAILS?.join(',') ?? ''))
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean)

export function getUserRole(user: UserLike): UserRole {
  const rawRole =
    (user?.app_metadata?.role as string | undefined) ??
    (user?.user_metadata?.role as string | undefined)

  // Platform admin roles must route to /admin, never to /getting-started
  if (rawRole === 'super_admin') return 'super_admin'
  if (rawRole === 'admin') return 'admin'

  // Email-based platform admin detection (env-configured)
  const email = (user?.email ?? '').toLowerCase()
  if (email && SUPER_ADMIN_EMAILS.includes(email)) return 'super_admin'
  if (email && PLATFORM_ADMIN_EMAILS.includes(email)) return 'admin'

  if (rawRole === 'parent' || rawRole === 'student' || rawRole === 'teacher_guide') {
    return rawRole
  }

  if (rawRole === 'teacher') {
    return 'teacher_guide'
  }

  return 'operator'
}

export function isOperatorRole(role: UserRole): boolean {
  return role === 'operator' || role === 'super_admin' || role === 'admin'
}

export function getRoleHomePath(role: UserRole) {
  switch (role) {
    case 'super_admin':
    case 'admin':
      return '/admin/schools'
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
  if (role === 'operator' || role === 'super_admin' || role === 'admin') return true

  const allowedPrefixes: Record<UserRole, string[]> = {
    operator: ['/dashboard', '/staff', '/courses', '/settings'],
    super_admin: ['/admin'],
    admin: ['/admin'],
    parent: ['/parents', '/forms'],
    student: [
      '/student-home',
      '/student-learning',
      '/student-work',
      '/student-messages',
      '/student-account',
      '/assignments',
      '/whiteboard',
    ],
    teacher_guide: [
      '/classes',
      '/activities',
      '/sessions',
      '/teaching',
      '/teacher-home',
      '/teacher-classes',
      '/teacher-progress',
      '/gradebook',
      '/weekly-theme',
      '/whiteboard',
      '/teacher-messages',
      '/teacher-learners',
      '/learners',
      '/teacher-account',
      '/lesson-planning',
      '/courses',
      '/assignments',
      '/programs',
      '/attendance',
      '/staff',
    ],
  }

  return allowedPrefixes[role].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}
