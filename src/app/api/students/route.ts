import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { cleanEmail, linkExistingGuardiansToStudent } from '@/lib/invitations'

function cleanStudentPayload(body: Record<string, unknown>) {
  return {
    ...Object.fromEntries(
      Object.entries(body).filter(([key]) =>
        [
          'first_name',
          'last_name',
          'grade_level',
          'parent_name',
          'parent_phone',
          'date_of_birth',
          'enrollment_date',
          'status',
          'notes',
        ].includes(key),
      ),
    ),
    ...(body.date_of_birth === '' ? { date_of_birth: null } : {}),
    ...(body.enrollment_date === '' ? { enrollment_date: null } : {}),
    // Emails are only touched when the request includes them, so a status-only update
    // (for example deactivating a student) cannot clear them.
    ...('student_email' in body
      ? {
          student_email:
            typeof body.student_email === 'string' && body.student_email.trim()
              ? body.student_email.trim().toLowerCase()
              : null,
        }
      : {}),
    ...('parent_email' in body
      ? {
          parent_email:
            typeof body.parent_email === 'string' && body.parent_email.trim()
              ? body.parent_email.trim().toLowerCase()
              : null,
        }
      : {}),
  }
}

function withoutStudentEmail(body: Record<string, unknown>) {
  const { student_email, ...rest } = body
  void student_email
  return rest
}

function isMissingStudentEmailColumn(error: { message?: string; code?: string } | null) {
  return Boolean(error && (error.code === 'PGRST204' || error.message?.includes('student_email')))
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
  const payload = { ...cleanStudentPayload(body), school_id: school.id }
  let { data, error } = await supabase.from('students').insert(payload).select().single()

  if (isMissingStudentEmailColumn(error)) {
    const retry = await supabase
      .from('students')
      .insert(withoutStudentEmail(payload))
      .select()
      .single()
    data = retry.data
    error = retry.error
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  // A parent who already joined with this email sees the new child straight away.
  if (data) await linkExistingGuardiansToStudent(createAdminClient(), data)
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
  const payload = cleanStudentPayload(updates)
  const { data: before } = 'parent_email' in payload
    ? await supabase
        .from('students')
        .select('parent_email')
        .eq('id', id)
        .eq('school_id', school.id)
        .maybeSingle()
    : { data: null }

  let { data, error } = await supabase
    .from('students')
    .update(payload)
    .eq('id', id)
    .eq('school_id', school.id)
    .select()
    .single()

  if (isMissingStudentEmailColumn(error)) {
    const retry = await supabase
      .from('students')
      .update(withoutStudentEmail(payload))
      .eq('id', id)
      .eq('school_id', school.id)
      .select()
      .single()
    data = retry.data
    error = retry.error
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  // A different parent email means a different person: drop the old parent's access to this
  // child, then connect any parent who has already joined with the new address.
  if (data && before && cleanEmail(before.parent_email) !== cleanEmail(data.parent_email)) {
    const admin = createAdminClient()
    await admin.from('student_guardians').delete().eq('student_id', data.id)
    await linkExistingGuardiansToStudent(admin, data)
  }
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
    .select('user_id,username')
    .eq('student_id', id)
    .eq('school_id', school.id)
    .maybeSingle()
  const { error } = await supabase.from('students').delete().eq('id', id).eq('school_id', school.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  // A username login exists only for this child, so it goes with the record.
  if (account?.username) await createAdminClient().auth.admin.deleteUser(account.user_id)
  return NextResponse.json({ success: true })
}
