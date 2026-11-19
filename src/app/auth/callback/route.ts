import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRole, getRoleHomePath } from '@/lib/auth/roles'
import { safeNextPath } from '@/lib/auth/safe-redirect'

// Handles the link in email confirmation and password reset messages. Only operators sign up
// themselves; everyone else joins through an invitation (see /join).
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')
  const next = safeNextPath(req.nextUrl.searchParams.get('next'))
  if (code) {
    const db = await createClient()
    const { data, error } = await db.auth.exchangeCodeForSession(code)
    if (!error && data.user) {
      // A valid relative `next` (e.g. /reset-password) wins over the role home so password
      // resets land on the reset form instead of the dashboard.
      if (next) {
        return NextResponse.redirect(new URL(next, req.url))
      }
      const role = getUserRole(data.user)
      return NextResponse.redirect(
        new URL(role === 'operator' ? '/getting-started' : getRoleHomePath(role), req.url),
      )
    }
  }
  return NextResponse.redirect(new URL('/login?confirmation=failed', req.url))
}
