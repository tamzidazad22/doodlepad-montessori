import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRole, getRoleHomePath } from '@/lib/auth/roles'
import { linkGuideToInvite } from '@/lib/guide-invite'
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')
  if (code) {
    const db = await createClient()
    const { data, error } = await db.auth.exchangeCodeForSession(code)
    if (!error && data.user) {
      const role = getUserRole(data.user)
      const inviteId = data.user.user_metadata?.staff_invite_id
      // A guide who confirmed their email after following an invitation is connected to the
      // school now. If this fails, the guide home offers the manual connection form.
      if (role === 'teacher_guide' && typeof inviteId === 'string') {
        try {
          await linkGuideToInvite(data.user, inviteId)
        } catch {}
      }
      return NextResponse.redirect(
        new URL(role === 'operator' ? '/getting-started' : getRoleHomePath(role), req.url),
      )
    }
  }
  return NextResponse.redirect(new URL('/login?confirmation=failed', req.url))
}
