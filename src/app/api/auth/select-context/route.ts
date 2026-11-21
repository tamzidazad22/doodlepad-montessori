import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath } from '@/lib/auth/roles'
import {
  getSchoolMembershipsForIdentity,
  isSchoolMembershipRole,
} from '@/lib/auth/school-memberships'

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const schoolId =
    typeof (body as { schoolId?: unknown } | null)?.schoolId === 'string'
      ? String((body as { schoolId: string }).schoolId).trim()
      : ''
  const role = (body as { role?: unknown } | null)?.role
  if (!schoolId || !isSchoolMembershipRole(role)) {
    return NextResponse.json({ error: 'Choose a valid school and role.' }, { status: 400 })
  }
  if (!user.email) {
    return NextResponse.json({ error: 'Your account does not have an email address.' }, { status: 403 })
  }

  const admin = createAdminClient()
  try {
    const memberships = await getSchoolMembershipsForIdentity(admin, {
      email: user.email,
      userId: user.id,
    })
    const membership = memberships.find((item) => item.id === schoolId && item.role === role)
    if (!membership) {
      return NextResponse.json(
        { error: 'You do not have access to that school with the selected role.' },
        { status: 403 },
      )
    }

    const { error } = await admin.auth.admin.updateUserById(user.id, {
      app_metadata: { ...user.app_metadata, role, school_id: schoolId },
      user_metadata: {
        ...user.user_metadata,
        role,
        school_name: membership.name,
      },
    })
    if (error) throw error

    // Issue a fresh access token so the full-page redirect immediately sees the
    // newly selected role and school instead of the claims from the old JWT.
    const { error: refreshError } = await supabase.auth.refreshSession()
    if (refreshError) throw refreshError

    return NextResponse.json({ success: true, redirect: getRoleHomePath(role) })
  } catch (error) {
    console.error('[api/auth/select-context] Context selection failed', error)
    return NextResponse.json(
      { error: 'Your school context could not be updated. Please try again.' },
      { status: 503 },
    )
  }
}
