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
      email_confirmed_at?: string | null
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

/*
 * Role resolution trusts only server-controlled data for anything privileged.
 *
 * - `app_metadata` is written only by server code (admin panel, invitations, context selection),
 *   so it is the single source for super_admin, admin and operator.
 * - `user_metadata` is editable by the signed-in user. It is read only as a legacy fallback for
 *   the non-privileged roles (parent, teacher_guide) and the retired student marker. A privileged
 *   value there is ignored.
 * - The env email lists grant super_admin/admin only when the email address is confirmed.
 * - A missing or unrecognized role resolves to 'parent', the least-privileged role. Parent data is
 *   scoped to the families the account belongs to, so the default grants nothing by itself.
 */
const APP_METADATA_ROLES: Record<string, UserRole> = {
  super_admin: 'super_admin',
  admin: 'admin',
  operator: 'operator',
  // The admin panel stores school operators as `school_admin` (PlatformRole taxonomy).
  school_admin: 'operator',
  teacher_guide: 'teacher_guide',
  teacher: 'teacher_guide',
  parent: 'parent',
}

const USER_METADATA_FALLBACK_ROLES: Record<string, UserRole> = {
  teacher_guide: 'teacher_guide',
  teacher: 'teacher_guide',
  parent: 'parent',
}

/** The least-privileged role; used when no trusted role is recorded. */
export const DEFAULT_USER_ROLE: UserRole = 'parent'

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

/** Role recorded in server-controlled app_metadata, if any (raw value). */
function appRoleOf(user: UserLike) {
  return stringValue(user?.app_metadata?.role)
}

/** Role recorded in user-editable user_metadata, if any (raw value). Never trust it for privilege. */
function userRoleOf(user: UserLike) {
  return stringValue(user?.user_metadata?.role)
}

/** True when the account's email address has been confirmed. */
export function isEmailConfirmed(user: UserLike): boolean {
  if (!user) return false
  const confirmed = user.email_confirmed_at ?? (user as { confirmed_at?: unknown }).confirmed_at
  return Boolean(confirmed)
}

function confirmedEmailOf(user: UserLike): string {
  if (!isEmailConfirmed(user)) return ''
  return (user?.email ?? '').trim().toLowerCase()
}

/** Platform role granted by a confirmed email on the env-configured admin lists, if any. */
export function adminRoleFromEmail(user: UserLike): 'super_admin' | 'admin' | null {
  const email = confirmedEmailOf(user)
  if (!email) return null
  if (SUPER_ADMIN_EMAILS.includes(email)) return 'super_admin'
  if (PLATFORM_ADMIN_EMAILS.includes(email)) return 'admin'
  return null
}

/**
 * True for accounts that used to sign in as a student, and for the hidden kiosk PIN identities.
 * Children no longer sign in, so these sessions are refused with a clear message.
 * The marker only ever restricts access, so the legacy user_metadata value is still honoured
 * when app_metadata carries no role.
 */
export function isRetiredStudentAccount(user: UserLike): boolean {
  if (!user) return false
  const appRole = appRoleOf(user)
  const rawRole = appRole ?? userRoleOf(user)
  return rawRole === KIOSK_PIN_ACCOUNT_ROLE || isKioskPinAccountEmail(user.email)
}

/** Role recorded by the server in app_metadata, normalized; null when absent or unrecognized. */
export function trustedAppRole(user: UserLike): UserRole | null {
  const appRole = appRoleOf(user)
  return appRole ? APP_METADATA_ROLES[appRole] ?? null : null
}

export function getUserRole(user: UserLike): UserRole {
  const appRole = trustedAppRole(user)

  // Platform admin roles must route to /admin, never to /getting-started
  if (appRole === 'super_admin' || appRole === 'admin') return appRole

  // Email-based platform admin detection (env-configured, confirmed addresses only)
  const emailRole = adminRoleFromEmail(user)
  if (emailRole) return emailRole

  // Retired student accounts must never fall through to a privileged role. Map them to the
  // least-privileged role; the proxy and login page refuse these sessions before they get here.
  if (isRetiredStudentAccount(user)) return 'parent'

  if (appRole) return appRole

  // Legacy accounts may carry a non-privileged role only in user_metadata. Privileged values
  // there (operator, admin, super_admin) are user-editable and therefore ignored.
  if (!appRoleOf(user)) {
    const userRole = userRoleOf(user)
    const fallback = userRole ? USER_METADATA_FALLBACK_ROLES[userRole] : undefined
    if (fallback) return fallback
  }

  return DEFAULT_USER_ROLE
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
      '/teacher-home',
      '/teacher-classes',
      '/teacher-messages',
      '/teacher-learners',
      '/learners',
      '/teacher-account',
      '/courses',
      '/attendance',
      '/staff',
    ],
  }

  return (allowedPrefixes[role] ?? []).some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}
