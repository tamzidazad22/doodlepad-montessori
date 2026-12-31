import { ADMIN_EMAILS } from './constants'
import { KIOSK_PIN_ACCOUNT_ROLE, isKioskPinAccountEmail } from '../kiosk-pin-accounts'

export type UserRole = 'operator' | 'parent' | 'teacher_guide' | 'super_admin' | 'admin'

/** Shown when a retired student account (or a hidden kiosk PIN identity) tries to sign in. */
export const STUDENT_ACCOUNTS_RETIRED_MESSAGE =
  'Student accounts are no longer supported. Please ask a parent, guardian or your school to sign in instead.'

/** Query value the login page reads to show `STUDENT_ACCOUNTS_RETIRED_MESSAGE`. */
export const STUDENT_ACCOUNTS_RETIRED_NOTICE = 'student-accounts-retired'
export const STUDENT_ACCOUNTS_RETIRED_PATH = `/login?notice=${STUDENT_ACCOUNTS_RETIRED_NOTICE}`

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

function rawRoleOf(user: UserLike) {
  return (
    (user?.app_metadata?.role as string | undefined) ??
    (user?.user_metadata?.role as string | undefined)
  )
}

/**
 * True for accounts that used to sign in as a student, and for the hidden kiosk PIN identities.
 * Children no longer sign in, so these sessions are refused with a clear message.
 */
export function isRetiredStudentAccount(user: UserLike): boolean {
  if (!user) return false
  return rawRoleOf(user) === KIOSK_PIN_ACCOUNT_ROLE || isKioskPinAccountEmail(user.email)
}

export function getUserRole(user: UserLike): UserRole {
  const rawRole = rawRoleOf(user)

  // Platform admin roles must route to /admin, never to /getting-started
  if (rawRole === 'super_admin') return 'super_admin'
  if (rawRole === 'admin') return 'admin'

  // Email-based platform admin detection (env-configured)
  const email = (user?.email ?? '').toLowerCase()
  if (email && SUPER_ADMIN_EMAILS.includes(email)) return 'super_admin'
  if (email && PLATFORM_ADMIN_EMAILS.includes(email)) return 'admin'

  if (rawRole === 'parent' || rawRole === 'teacher_guide') {
    return rawRole
  }

  // Retired student accounts must never fall through to the operator default. Map them to the
  // least-privileged role; the proxy and login page refuse these sessions before they get here.
  if (isRetiredStudentAccount(user)) return 'parent'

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

  return (allowedPrefixes[role] ?? []).some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}
