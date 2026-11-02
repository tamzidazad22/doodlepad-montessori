import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { linkGuideToInvite } from '@/lib/guide-invite'

export async function GET(req: NextRequest) {
  const inviteId = new URL(req.url).searchParams.get('invite')
  if (!inviteId) return NextResponse.json({ error: 'Missing invite' }, { status: 400 })

  const admin = createAdminClient()
  const { data: invite, error } = await admin
    .from('staff_members')
    .select('id, name, email, status, school_id')
    .eq('id', inviteId)
    .neq('status', 'inactive')
    .maybeSingle()

  if (error || !invite) return NextResponse.json({ error: 'Invite not found' }, { status: 404 })

  const { data: school } = await admin
    .from('schools')
    .select('name')
    .eq('id', invite.school_id)
    .maybeSingle()

  return NextResponse.json({
    invite: {
      id: invite.id,
      name: invite.name,
      email: invite.email,
      status: invite.status,
      schoolName: school?.name || 'your school',
    },
  })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email || !user.email_confirmed_at)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { inviteId } = await req.json()
  if (!inviteId) return NextResponse.json({ error: 'Missing invite' }, { status: 400 })

  const linked = await linkGuideToInvite(user, inviteId)
  if (!linked.ok) return NextResponse.json({ error: linked.error }, { status: linked.status })
  return NextResponse.json({ staffMember: linked.staffMember })
}
