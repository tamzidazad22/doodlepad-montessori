import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { loadBadges } from '@/lib/badges-server'

/** Unread counts for the signed-in person's navigation. Never cached. */
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const badges = await loadBadges(createAdminClient(), user, getUserRole(user))
    return NextResponse.json({ badges }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ badges: {} })
  }
}
