import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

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

  const { data: school } = await admin.from('schools').select('name').eq('id', invite.school_id).maybeSingle()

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
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { inviteId } = await req.json()
  if (!inviteId) return NextResponse.json({ error: 'Missing invite' }, { status: 400 })

  const admin = createAdminClient()
  const { data: invite, error: inviteError } = await admin
    .from('staff_members')
    .select('*')
    .eq('id', inviteId)
    .neq('status', 'inactive')
    .maybeSingle()

  if (inviteError || !invite) return NextResponse.json({ error: 'Invite not found' }, { status: 404 })
  if (invite.email.toLowerCase() !== user.email.toLowerCase()) {
    return NextResponse.json({ error: `This invite is for ${invite.email}. Please sign up with that email.` }, { status: 403 })
  }

  const { error: userError } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: {
      ...user.app_metadata,
      role: 'teacher_guide',
      school_id: invite.school_id,
    },
  })
  if (userError) return NextResponse.json({ error: userError.message }, { status: 500 })

  const { data: staffMember, error: staffError } = await admin
    .from('staff_members')
    .update({
      user_id: user.id,
      status: 'active',
      updated_at: new Date().toISOString(),
    })
    .eq('id', invite.id)
    .select()
    .single()

  if (staffError) return NextResponse.json({ error: staffError.message }, { status: 500 })
  return NextResponse.json({ staffMember })
}
