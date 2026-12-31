// Pages removed in Phase 0 (campus programs, student portal, assignments, whiteboard, gradebook and
// mastery reports, microschool curriculum and sessions). Old bookmarks and links are redirected by
// next.config.ts instead of ending on a 404. `/dashboard` sends each role on to its own home.
// Pure data, no imports: next.config.ts and the tests read it.

export interface RemovedRouteRedirect {
  source: string
  destination: string
}

const toDashboard = (prefix: string): RemovedRouteRedirect => ({ source: `${prefix}/:path*`, destination: '/dashboard' })
const toParents = (prefix: string): RemovedRouteRedirect => ({ source: `${prefix}/:path*`, destination: '/parents' })

export const REMOVED_ROUTE_REDIRECTS: RemovedRouteRedirect[] = [
  // The Montessori albums tab of the old curriculum planner now lives at /montessori.
  { source: '/curriculum/:path*', destination: '/montessori' },
  ...[
    '/programs',
    '/assignments',
    '/whiteboard',
    '/gradebook',
    '/learning-progress',
    '/teacher-progress',
    '/activities',
    '/weekly-theme',
    '/lesson-planning',
    '/sessions',
    '/scheduling',
    '/teaching',
    '/student-home',
    '/student-learning',
    '/student-work',
    '/student-messages',
    '/student-account',
  ].map(toDashboard),
  ...['/parents/assignments', '/parents/whiteboard', '/parents/mastery', '/parents/schedule'].map(toParents),
]
