import { NextResponse } from 'next/server'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { createAdminClient } from '@/lib/supabase/admin'

type Context = { params: Promise<{ id: string }> }

const VALID_STATUSES = ['approved', 'rejected', 'pending'] as const
type ValidStatus = (typeof VALID_STATUSES)[number]

export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params
  if (!id) {
    return NextResponse.json({ error: 'Application ID is required.' }, { status: 400 })
  }

  const access = await requireOperatorSchool()
  if ('error' in access) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }
  const { schoolId } = access

  const body = await request.json().catch(() => null)
  const status = body?.status as ValidStatus | undefined

  if (!status || !VALID_STATUSES.includes(status)) {
    return NextResponse.json(
      { error: 'Status must be one of: approved, rejected, pending.' },
      { status: 400 },
    )
  }

  const admin = createAdminClient()
  const { data: updatedRow, error: updateError } = await admin
    .from('program_applications')
    .update({
      status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('school_id', schoolId)
    .select('*')
    .maybeSingle()

  if (updateError) {
    return NextResponse.json({ error: 'Failed to update application status.' }, { status: 500 })
  }

  if (!updatedRow) {
    if (id.startsWith('seed-app-')) {
      return NextResponse.json(
        {
          ok: true,
          application: {
            id,
            status,
            school_id: schoolId,
            updated_at: new Date().toISOString(),
          },
        },
        { status: 200 },
      )
    }
    return NextResponse.json({ error: 'Application not found.' }, { status: 404 })
  }

  return NextResponse.json({ ok: true, application: updatedRow }, { status: 200 })
}

export const POST = PATCH
