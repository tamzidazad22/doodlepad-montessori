import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import {
  STUDENT_ACCOUNTS_RETIRED_PATH,
  getUserRole,
  isRetiredStudentAccount,
} from '@/lib/auth/roles'
import { isPublicPath, routeDecision } from '@/lib/auth/route-guard'

// Supabase stores the session in cookies named sb-<project>-auth-token (optionally chunked).
const hasSessionCookie = (request: NextRequest) =>
  request.cookies.getAll().some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'))

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  let response = NextResponse.next({ request })
  let role: ReturnType<typeof getUserRole> | null = null
  let retiredStudent = false

  if (hasSessionCookie(request)) {
    try {
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll()
            },
            setAll(cookiesToSet) {
              cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
              response = NextResponse.next({ request })
              cookiesToSet.forEach(({ name, value, options }) =>
                response.cookies.set(name, value, options),
              )
            },
          },
        },
      )
      // Validates the token with Supabase and refreshes it when it has expired, so server
      // components (which cannot write cookies) always see a fresh session.
      const {
        data: { user },
      } = await supabase.auth.getUser()
      retiredStudent = isRetiredStudentAccount(user)
      role = user && !retiredStudent ? getUserRole(user) : null
    } catch {
      // If Supabase is unreachable, treat the visitor as signed out rather than failing the page.
      role = null
    }
  }

  if (retiredStudent) {
    // Children no longer sign in. End the session and explain why, instead of routing the
    // account to a portal that no longer exists.
    const clearCookies = (res: NextResponse) => {
      request.cookies
        .getAll()
        .filter((c) => (c.name.startsWith('sb-') && c.name.includes('auth-token')) || c.name === 'doodlepad_session')
        .forEach((c) => res.cookies.set(c.name, '', { path: '/', maxAge: 0 }))
      return res
    }
    if (isPublicPath(pathname)) return clearCookies(response)
    return clearCookies(NextResponse.redirect(new URL(STUDENT_ACCOUNTS_RETIRED_PATH, request.url)))
  }

  const redirectTo = routeDecision(pathname, role)
  if (!redirectTo) return response

  const redirect = NextResponse.redirect(new URL(redirectTo, request.url))
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
  return redirect
}

export const config = {
  // Skip API routes (they authorize themselves), Next internals and any file with an extension.
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
}
