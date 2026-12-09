import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { isSeenArea } from '@/lib/badges'
import { markSeen } from '@/lib/badges-server'

/** Records that a parent, teacher or student opened Messages (or a parent, Billing), which clears that badge. */
export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!['parent', 'teacher_guide', 'student'].includes(getUserRole(user))) return NextResponse.json({ ok: true })
  const body = await req.json().catch(() => ({}))
  if (!isSeenArea(body.area)) return NextResponse.json({ error: 'Unknown area.' }, { status: 400 })
  await markSeen(createAdminClient(), user, body.area)
  return NextResponse.json({ ok: true })
}
