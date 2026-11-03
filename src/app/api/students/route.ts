import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

function cleanStudentPayload(body: Record<string, unknown>) {
  return {
    ...Object.fromEntries(
      Object.entries(body).filter(([key]) =>
        [
          'first_name',
          'last_name',
          'grade_level',
          'date_of_birth',
          'enrollment_date',
          'status',
          'notes',
        ].includes(key),
      ),
    ),
    ...(body.date_of_birth === '' ? { date_of_birth: null } : {}),
    ...(body.enrollment_date === '' ? { enrollment_date: null } : {}),
  }
}

/** The family must belong to the operator's school, or the child could be attached to another school. */
async function familyInSchool(familyId: unknown, schoolId: string) {
  if (typeof familyId !== 'string') return false
  const { data } = await createAdminClient()
    .from('families')
    .select('id')
    .eq('id', familyId)
    .eq('school_id', schoolId)
    .maybeSingle()
  return Boolean(data)
}

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: school } = await supabase
    .from('schools')
    .select('id')
    .eq('operator_id', user.id)
    .single()
  if (!school) return NextResponse.json({ students: [] })

  const { data: students } = await supabase
    .from('students')
    .select('*')
    .eq('school_id', school.id)
    .order('last_name')

  return NextResponse.json({ students: students || [] })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: school } = await supabase
    .from('schools')
    .select('id')
    .eq('operator_id', user.id)
    .single()
  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const body = await req.json()
  if (!(await familyInSchool(body.family_id, school.id)))
    return NextResponse.json({ error: 'Choose a family for this student.' }, { status: 400 })
  const payload = { ...cleanStudentPayload(body), school_id: school.id, family_id: body.family_id }
  const { data, error } = await supabase.from('students').insert(payload).select().single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ student: data })
}

export async function PUT(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: school } = await supabase
    .from('schools')
    .select('id')
    .eq('operator_id', user.id)
    .single()
  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 403 })
  const body = await req.json()
  const { id, ...updates } = body
  const payload: Record<string, unknown> = cleanStudentPayload(updates)
  if ('family_id' in updates) {
    if (!(await familyInSchool(updates.family_id, school.id)))
      return NextResponse.json({ error: 'Choose a family for this student.' }, { status: 400 })
    payload.family_id = updates.family_id
  }

  const { data, error } = await supabase
    .from('students')
    .update(payload)
    .eq('id', id)
    .eq('school_id', school.id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ student: data })
}

export async function DELETE(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const { data: school } = await supabase
    .from('schools')
    .select('id')
    .eq('operator_id', user.id)
    .single()
  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 403 })
  const { data: classes, error: classError } = await supabase
    .from('school_classes')
    .select('id,version,student_ids,assignments')
    .eq('school_id', school.id)
    .contains('student_ids', [id])
  if (classError)
    return NextResponse.json({ error: 'Class memberships could not be updated.' }, { status: 503 })
  for (const schoolClass of classes || []) {
    const assignments = schoolClass.assignments.map(
      (assignment: { overrides?: { student_id: string }[] }) => ({
        ...assignment,
        overrides: (assignment.overrides || []).filter((item) => item.student_id !== id),
      }),
    )
    const { data: updated, error: updateError } = await supabase
      .from('school_classes')
      .update({
        student_ids: schoolClass.student_ids.filter((studentId: string) => studentId !== id),
        assignments,
      })
      .eq('id', schoolClass.id)
      .eq('school_id', school.id)
      .eq('version', schoolClass.version)
      .select('id')
      .maybeSingle()
    if (updateError || !updated)
      return NextResponse.json(
        { error: 'A class changed while removing this student. Refresh and try again.' },
        { status: 409 },
      )
  }
  const { data: account } = await createAdminClient()
    .from('student_accounts')
    .select('user_id')
    .eq('student_id', id)
    .eq('school_id', school.id)
    .maybeSingle()
  const { error } = await supabase.from('students').delete().eq('id', id).eq('school_id', school.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  // The login exists only for this child, so it goes with the record.
  if (account) await createAdminClient().auth.admin.deleteUser(account.user_id)
  return NextResponse.json({ success: true })
}
