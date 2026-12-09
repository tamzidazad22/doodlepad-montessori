import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { parseGradeInput } from '@/lib/grades'
import { loadGrades, MISSING_TABLE } from '@/lib/grades-server'

type Params = { params: Promise<{ id: string }> }

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/**
 * Renames a grade, changes its admission fee, or archives it. A new fee applies to invoices made
 * from now on; invoices already issued keep the amount they were issued at. Grades are archived,
 * not deleted, so children keep the grade they were enrolled in.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)
  const { id } = await params
  const parsed = parseGradeInput(await req.json().catch(() => null), { partial: true })
  if (!parsed.ok) return fail(parsed.error, 400)
  if (!Object.keys(parsed.value).length) return fail('Send what you want to change.', 400)

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('school_grades')
    .update({ ...parsed.value, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('school_id', access.schoolId)
    .select('id')
    .maybeSingle()
  if (error) {
    if (error.code === '23505') return fail('You already have a grade with that name.', 409)
    if (MISSING_TABLE.has(error.code ?? ''))
      return fail('Grades need the latest database update before they can be used.', 503)
    return fail('The grade could not be saved.', 500)
  }
  if (!data) return fail('Grade not found.', 404)
  const result = await loadGrades(admin, access.schoolId)
  return 'error' in result ? fail(result.error, result.status) : NextResponse.json(result)
}
