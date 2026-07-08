import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { findAuthUserByEmail } from '@/lib/staff'

function cleanEmail(email: unknown) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

function guideDisplayName(user: { email?: string; user_metadata?: Record<string, unknown> }) {
  const fullName = user.user_metadata?.full_name
  const name = user.user_metadata?.name
  if (typeof fullName === 'string' && fullName.trim()) return fullName.trim()
  if (typeof name === 'string' && name.trim()) return name.trim()
  return user.email?.split('@')[0] || 'Guide'
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'teacher_guide') return NextResponse.json({ error: 'Only guide accounts can connect to a school.' }, { status: 403 })

  const body = await req.json()
  const operatorEmail = cleanEmail(body.operatorEmail)
  if (!operatorEmail) return NextResponse.json({ error: 'School operator email is required.' }, { status: 400 })

  const operatorUser = await findAuthUserByEmail(operatorEmail)
  if (!operatorUser) return NextResponse.json({ error: 'No school operator was found with that email.' }, { status: 404 })

  const operatorRole = operatorUser.app_metadata?.role || operatorUser.user_metadata?.role || 'operator'
  if (operatorRole !== 'operator') {
    return NextResponse.json({ error: 'That email belongs to an account, but not a school operator.' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: school, error: schoolError } = await admin
    .from('schools')
    .select('id, name')
    .eq('operator_id', operatorUser.id)
    .maybeSingle()

  if (schoolError || !school) {
    return NextResponse.json({ error: 'That operator account does not have a school set up yet.' }, { status: 404 })
  }

  const { error: userError } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: {
      ...user.app_metadata,
      role: 'teacher_guide',
      school_id: school.id,
    },
  })
  if (userError) return NextResponse.json({ error: userError.message }, { status: 500 })

  const { error: staffError } = await admin
    .from('staff_members')
    .upsert({
      school_id: school.id,
      user_id: user.id,
      name: guideDisplayName(user),
      email: user.email.toLowerCase(),
      role: 'teacher_guide',
      status: 'active',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'school_id,email' })

  if (staffError) return NextResponse.json({ error: staffError.message }, { status: 400 })

  return NextResponse.json({ school })
}
