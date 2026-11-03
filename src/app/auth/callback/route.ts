import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRole, getRoleHomePath } from '@/lib/auth/roles'

// Handles the link in email confirmation and password reset messages. Only operators sign up
// themselves; everyone else joins through an invitation (see /join).
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')
  if (code) {
    const db = await createClient()
    const { data, error } = await db.auth.exchangeCodeForSession(code)
    if (!error && data.user) {
      const role = getUserRole(data.user)
      return NextResponse.redirect(
        new URL(role === 'operator' ? '/getting-started' : getRoleHomePath(role), req.url),
      )
    }
  }
  return NextResponse.redirect(new URL('/login?confirmation=failed', req.url))
}
