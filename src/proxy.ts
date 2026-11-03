import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { getUserRole } from '@/lib/auth/roles'
import { routeDecision } from '@/lib/auth/route-guard'

// Supabase stores the session in cookies named sb-<project>-auth-token (optionally chunked).
const hasSessionCookie = (request: NextRequest) =>
  request.cookies.getAll().some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'))

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  let response = NextResponse.next({ request })
  let role: ReturnType<typeof getUserRole> | null = null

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
      role = user ? getUserRole(user) : null
    } catch {
      // If Supabase is unreachable, treat the visitor as signed out rather than failing the page.
      role = null
    }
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
