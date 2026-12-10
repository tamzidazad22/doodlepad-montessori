import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requirePlatformAdmin } from '@/lib/admin-access'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

// GET /api/admin/errors — platform admins only
export async function GET(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) return fail(access.error || 'Access denied', access.status || 403)

  const p = req.nextUrl.searchParams
  const schoolId = p.get('schoolId') || null
  const search = p.get('search') || null
  const source = p.get('source') || null
  const rawLimit = parseInt(p.get('limit') || '50', 10)
  const limit = Math.min(isNaN(rawLimit) ? 50 : rawLimit, 200)

  const admin = createAdminClient()

  let query = admin
    .from('system_error_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (schoolId) query = query.eq('school_id', schoolId)
  if (source === 'api' || source === 'client' || source === 'perf') query = query.eq('source', source)
  if (search) {
    query = query.or(
      `error_message.ilike.%${search}%,endpoint.ilike.%${search}%,user_email.ilike.%${search}%,error_code.ilike.%${search}%`,
    )
  }

  const { data: logs, error } = await query
  if (error) return fail('Could not load error logs.', 500)

  // Fetch school names for distinct school_ids
  const schoolIds = [...new Set((logs ?? []).map((l) => l.school_id).filter(Boolean))]
  let schoolNames: Record<string, string> = {}
  if (schoolIds.length > 0) {
    const { data: schools } = await admin
      .from('schools')
      .select('id, name')
      .in('id', schoolIds)
    if (schools) {
      schoolNames = Object.fromEntries(schools.map((s) => [s.id, s.name]))
    }
  }

  const enriched = (logs ?? []).map((l) => ({
    ...l,
    school_name: l.school_id ? (schoolNames[l.school_id] ?? null) : null,
  }))

  return NextResponse.json({ logs: enriched })
}

// POST /api/admin/errors — public ingestion for client errors
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return fail('Invalid JSON.', 400)
  }

  const rawMessage = typeof body.error_message === 'string' ? body.error_message : ''
  const rawStack = typeof body.error_stack === 'string' ? body.error_stack : null
  const message = rawMessage.slice(0, 2000)
  const stack = rawStack ? rawStack.slice(0, 4000) : null

  const admin = createAdminClient()
  const { error } = await admin.from('system_error_logs').insert({
    school_id: typeof body.school_id === 'string' ? body.school_id : null,
    user_id: typeof body.user_id === 'string' ? body.user_id : null,
    user_email: typeof body.user_email === 'string' ? body.user_email : null,
    source: body.source === 'api' ? 'api' : body.source === 'perf' ? 'perf' : 'client',
    endpoint: typeof body.endpoint === 'string' ? body.endpoint : null,
    error_message: message,
    error_code: typeof body.error_code === 'string' ? body.error_code : null,
    error_stack: stack,
    metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : null,
  })

  if (error) return fail('Could not store error log.', 500)
  return NextResponse.json({ ok: true })
}

// DELETE /api/admin/errors — platform admins only
export async function DELETE(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) return fail(access.error || 'Access denied', access.status || 403)

  const p = req.nextUrl.searchParams
  const rawDays = p.get('olderThanDays')
  const admin = createAdminClient()

  if (rawDays) {
    const days = parseInt(rawDays, 10)
    if (isNaN(days) || days < 1) return fail('olderThanDays must be a positive integer.', 400)
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
    const { error } = await admin
      .from('system_error_logs')
      .delete()
      .lt('created_at', cutoff)
    if (error) return fail('Could not delete logs.', 500)
  } else {
    const { error } = await admin
      .from('system_error_logs')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000') // delete all rows
    if (error) return fail('Could not clear logs.', 500)
  }

  return NextResponse.json({ ok: true })
}
