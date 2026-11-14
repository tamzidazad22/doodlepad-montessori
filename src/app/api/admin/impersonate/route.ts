import { NextRequest, NextResponse } from 'next/server'
import { requirePlatformAdmin } from '@/lib/admin-access'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  SUPPORT_IMPERSONATION_COOKIE,
  createImpersonationCookieValue,
  parseImpersonationCookie,
  logImpersonationAudit,
} from '@/lib/support-impersonation'

// POST — Start impersonating a school as an operator. Platform admins only.
export async function POST(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  let body: { schoolId?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  const schoolId = typeof body.schoolId === 'string' ? body.schoolId.trim() : ''
  if (!schoolId) {
    return NextResponse.json({ error: 'schoolId is required' }, { status: 400 })
  }

  const adminClient = createAdminClient()
  const { data: school, error } = await adminClient
    .from('schools')
    .select('id, name, operator_id')
    .eq('id', schoolId)
    .maybeSingle()

  if (error || !school) {
    return NextResponse.json({ error: 'School not found' }, { status: 404 })
  }

  // Log audit event
  logImpersonationAudit({
    action: 'start',
    adminId: access.user.id,
    adminEmail: access.user.email ?? '',
    schoolId: school.id,
    schoolName: school.name,
    timestamp: new Date().toISOString(),
  })

  const cookieData = {
    schoolId: school.id,
    schoolName: school.name,
    adminId: access.user.id,
    adminEmail: access.user.email ?? '',
    impersonatedAt: new Date().toISOString(),
  }

  const res = NextResponse.json({
    success: true,
    schoolId: school.id,
    schoolName: school.name,
    redirectTo: '/dashboard',
  })

  res.cookies.set({
    name: SUPPORT_IMPERSONATION_COOKIE,
    value: createImpersonationCookieValue(cookieData),
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24, // 24 hours
    secure: process.env.NODE_ENV === 'production',
  })

  return res
}

// DELETE — Clear impersonation cookie and return to admin schools. Platform admins only.
export async function DELETE(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  const currentCookie = req.cookies.get(SUPPORT_IMPERSONATION_COOKIE)?.value
  const parsed = parseImpersonationCookie(currentCookie)

  if (parsed) {
    logImpersonationAudit({
      action: 'stop',
      adminId: access.user.id,
      adminEmail: access.user.email ?? '',
      schoolId: parsed.schoolId,
      schoolName: parsed.schoolName,
      timestamp: new Date().toISOString(),
    })
  }

  const res = NextResponse.json({
    success: true,
    redirectTo: '/admin/schools',
  })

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

// GET — Check current support impersonation status.
export async function GET(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  const currentCookie = req.cookies.get(SUPPORT_IMPERSONATION_COOKIE)?.value
  const impersonation = parseImpersonationCookie(currentCookie)

  return NextResponse.json({
    impersonating: Boolean(impersonation),
    impersonation,
  })
}
