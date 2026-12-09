import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requirePlatformAdmin } from '@/lib/admin-access'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  const schoolId = req.nextUrl.searchParams.get('schoolId')?.trim() ?? ''
  if (!schoolId || !UUID_REGEX.test(schoolId)) {
    return NextResponse.json({ error: 'A valid schoolId is required.' }, { status: 400 })
  }

  const adminClient = createAdminClient()

  const [familiesRes, studentsRes, gradesRes] = await Promise.all([
    adminClient
      .from('families')
      .select('id, name, email, phone, policies_consented_at')
      .eq('school_id', schoolId)
      .eq('status', 'active'),
    adminClient
      .from('students')
      .select('id, first_name, last_name, grade_id, grade_level, family_id')
      .eq('school_id', schoolId)
      .eq('status', 'active'),
    adminClient
      .from('school_grades')
      .select('id, name')
      .eq('school_id', schoolId),
  ])

  if (familiesRes.error) {
    return NextResponse.json({ error: familiesRes.error.message }, { status: 500 })
  }
  if (studentsRes.error) {
    return NextResponse.json({ error: studentsRes.error.message }, { status: 500 })
  }
  if (gradesRes.error) {
    return NextResponse.json({ error: gradesRes.error.message }, { status: 500 })
  }

  const gradeNameById = new Map((gradesRes.data ?? []).map((g) => [g.id, g.name]))
  const studentsByFamily = new Map<string, Array<{ id: string; name: string; grade: string | null }>>()

  for (const s of studentsRes.data ?? []) {
    if (!s.family_id) continue
    const entry = studentsByFamily.get(s.family_id) ?? []
    entry.push({
      id: s.id,
      name: `${s.first_name} ${s.last_name}`.trim(),
      grade: s.grade_id ? (gradeNameById.get(s.grade_id) ?? s.grade_level ?? null) : (s.grade_level ?? null),
    })
    studentsByFamily.set(s.family_id, entry)
  }

  const families = (familiesRes.data ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    email: f.email,
    phone: f.phone ?? null,
    consentedAt: f.policies_consented_at ?? null,
    students: studentsByFamily.get(f.id) ?? [],
  }))

  return NextResponse.json({ families })
}
