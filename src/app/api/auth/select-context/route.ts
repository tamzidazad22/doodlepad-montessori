import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath } from '@/lib/auth/roles'
import { isPlatformAdmin } from '@/lib/admin-access'
import { SUPPORT_IMPERSONATION_COOKIE } from '@/lib/support-impersonation'
import {
  PLATFORM_ADMIN_MEMBERSHIP_ID,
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
  const clearImpersonation = (res: NextResponse) => {
    res.cookies.set({
      name: SUPPORT_IMPERSONATION_COOKIE,
      value: '',
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      maxAge: 0,
    })
    return res
  }

  if (schoolId === PLATFORM_ADMIN_MEMBERSHIP_ID) {
    if (!isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'You do not have admin access.' }, { status: 403 })
    }
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (!session?.access_token) {
      return NextResponse.json({ error: 'Your session expired. Please sign in again.' }, { status: 401 })
    }
    const res = clearImpersonation(NextResponse.json({ success: true, redirect: '/admin/schools' }))
    res.cookies.set('dp_admin_token', session.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60,
    })
    return res
  }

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

    // Platform admins keep their admin role; the chosen school role is tracked separately.
    const keepPlatformRole = isPlatformAdmin(user)
    const { error } = await admin.auth.admin.updateUserById(user.id, {
      app_metadata: keepPlatformRole
        ? { ...user.app_metadata, active_role: role, school_id: schoolId }
        : { ...user.app_metadata, role, school_id: schoolId },
      user_metadata: {
        ...user.user_metadata,
        ...(keepPlatformRole ? { active_role: role } : { role }),
        school_name: membership.name,
      },
    })
    if (error) throw error

    // Issue a fresh access token so the full-page redirect immediately sees the
    // newly selected role and school instead of the claims from the old JWT.
    const { error: refreshError } = await supabase.auth.refreshSession()
    if (refreshError) throw refreshError

    // Switching schools always ends any support impersonation from a previous session.
    return clearImpersonation(
      NextResponse.json({ success: true, redirect: getRoleHomePath(role) }),
    )
  } catch (error) {
    console.error('[api/auth/select-context] Context selection failed', error)
    return NextResponse.json(
      { error: 'Your school context could not be updated. Please try again.' },
      { status: 503 },
    )
  }
}
