import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { getOrCreateForm } from '@/lib/enrolment-server'
import { settingsFromBody } from '@/lib/enrolment'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/** The school's enrolment form settings and its public link path. Operators only. */
export async function GET() {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)
  try {
    const form = await getOrCreateForm(createAdminClient(), access.schoolId)
    return NextResponse.json({ form, path: `/enrol/${form.token}` })
  } catch {
    return fail('The enrolment form could not be loaded.', 503)
  }
}

/** Opens or closes the form and edits its wording. Operators only. */
export async function PATCH(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)
  const body = await req.json().catch(() => ({}))
  const parsed = settingsFromBody(body)
  if ('error' in parsed) return fail(parsed.error, 400)
  const admin = createAdminClient()
  try {
    const form = await getOrCreateForm(admin, access.schoolId)
    const { error } = await admin
      .from('enrolment_forms')
      .update({ ...parsed.settings, updated_at: new Date().toISOString() })
      .eq('id', form.id)
    if (error) return fail('The form could not be saved. Try again.', 500)
    const updated = await getOrCreateForm(admin, access.schoolId)
    return NextResponse.json({ form: updated, path: `/enrol/${updated.token}` })
  } catch {
    return fail('The form could not be saved. Try again.', 503)
  }
}
