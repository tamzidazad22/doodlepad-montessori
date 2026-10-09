import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRole, getRoleHomePath } from '@/lib/auth/roles'
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')
  if (code) {
    const db = await createClient()
    const { data, error } = await db.auth.exchangeCodeForSession(code)
    if (!error && data.user)
      return NextResponse.redirect(
        new URL(
          getUserRole(data.user) === 'operator'
            ? '/getting-started'
            : getRoleHomePath(getUserRole(data.user)),
          req.url,
        ),
      )
  }
  return NextResponse.redirect(new URL('/login?confirmation=failed', req.url))
}
