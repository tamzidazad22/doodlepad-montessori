import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { missingStandardGrades, parseGradeInput } from '@/lib/grades'
import { loadGrades, MISSING_TABLE } from '@/lib/grades-server'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function GET() {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)
  const result = await loadGrades(createAdminClient(), access.schoolId)
  return 'error' in result ? fail(result.error, result.status) : NextResponse.json(result)
}

/** Adds one grade, or with `{ standard: true }` every standard grade the school does not have. */
export async function POST(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)
  const body = await req.json().catch(() => null)
  const admin = createAdminClient()
  const current = await loadGrades(admin, access.schoolId)
  if ('error' in current) return fail(current.error, current.status)
  const last = current.grades.reduce((max, g) => Math.max(max, g.sort_order), 0)

  let rows: Record<string, unknown>[]
  if (body && typeof body === 'object' && (body as { standard?: unknown }).standard === true) {
    rows = missingStandardGrades(current.grades).map((name, i) => ({
      school_id: access.schoolId,
      name,
      sort_order: last + i + 1,
    }))
  } else {
    const parsed = parseGradeInput(body)
    if (!parsed.ok) return fail(parsed.error, 400)
    rows = [{ school_id: access.schoolId, ...parsed.value, sort_order: last + 1 }]
  }
  if (!rows.length) return NextResponse.json(current)

  const { error } = await admin.from('school_grades').insert(rows)
  if (error) {
    if (error.code === '23505') return fail('You already have a grade with that name.', 409)
    if (MISSING_TABLE.has(error.code ?? ''))
      return fail('Grades need the latest database update before they can be used.', 503)
    return fail('The grade could not be saved.', 500)
  }
  const result = await loadGrades(admin, access.schoolId)
  return 'error' in result ? fail(result.error, result.status) : NextResponse.json(result, { status: 201 })
}
