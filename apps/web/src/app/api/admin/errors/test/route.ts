import { NextRequest, NextResponse } from 'next/server'
import { requirePlatformAdmin } from '@/lib/admin-access'
import { logServerError } from '@/lib/server-error-logger'

export async function POST(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) {
    return NextResponse.json(
      { error: access.error || 'Access denied' },
      { status: access.status || 403 },
    )
  }

  const simulatedError = new Error('Simulated backend telemetry test error from Admin Console')
  Object.assign(simulatedError, { code: 'TEST_500' })

  await logServerError({
    source: 'api',
    endpoint: '/api/admin/errors/test',
    userEmail: access.user?.email || 'admin@doodlepad.ai',
    error: simulatedError,
    metadata: {
      triggered_by: 'admin_test_button',
      timestamp: new Date().toISOString(),
    },
  })

  return NextResponse.json({
    ok: true,
    message: 'Simulated API error successfully recorded in system_error_logs.',
  })
}
