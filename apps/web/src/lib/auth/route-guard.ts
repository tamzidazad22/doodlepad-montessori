import { canAccessPath, getRoleHomePath, type UserRole } from './roles'

// Pages reachable without signing in. Everything else needs a session.
const PUBLIC_PATHS = [
  '/',
  '/login',
  '/signup',
  '/join',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
  // Public pilot-request (lead capture) page — not self-serve signup.
  '/pilot',
  // Parents apply through a link the school shares; no account yet.
  '/enrol',
  // Admin has its own internal sign-in gate and the /api/admin/* routes
  // enforce platform-admin, so let the page render instead of bouncing to /login.
  '/admin',
  '/privacy',
  '/terms',
  '/eoi',
  '/newsletters/subscribe',
]

export function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || (path !== '/' && pathname.startsWith(`${path}/`)),
  )
}

/**
 * Optimistic page-level check for the proxy. `role` is null for anonymous visitors.
 * Returns where to redirect, or null to continue. Pages and API routes still do their own
 * authorization; this only keeps signed-out visitors and wrong-role visitors out early.
 */
export function routeDecision(pathname: string, role: UserRole | null) {
  if (pathname === '/pricing' || pathname === '/pricing/') return '/pilot'
  if (isPublicPath(pathname)) return null
  if (!role) return '/login'
  if (!canAccessPath(role, pathname)) return getRoleHomePath(role)
  return null
}
