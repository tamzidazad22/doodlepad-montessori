import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { findActiveOperatorSchoolId } from '@/lib/auth/operator'
import { addChildToFamily } from '@/lib/add-child-server'
import { parseChild } from '@/lib/family-input'
import { siteOrigin } from '@/lib/site-origin'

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
    .select('id,email,user_id')
    .eq('id', familyId)
    .eq('school_id', schoolId)
    .maybeSingle()
  return data
    ? { id: data.id as string, email: data.email as string, user_id: data.user_id as string | null }
    : null
}

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { schoolId } = await findActiveOperatorSchoolId(user.id)
  if (!schoolId) return NextResponse.json({ students: [] })

  const admin = createAdminClient()
  const { data: students } = await admin
    .from('students')
    .select('*')
    .eq('school_id', schoolId)
    .order('last_name')

  // Roster reconciliation failsafe: ensure active or admitted students have login accounts
  if (students && students.length > 0) {
    const needChecking = students.filter(
      (s) =>
        (s.admission_status === 'admitted' || s.status === 'active') &&
        s.admission_status !== 'pending_payment',
    )
    if (needChecking.length > 0) {
      const { data: accounts } = await admin
        .from('student_accounts')
        .select('student_id')
        .eq('school_id', schoolId)
      const hasAccount = new Set((accounts ?? []).map((a) => a.student_id as string))
      const stranded = needChecking.filter((s) => !hasAccount.has(s.id as string))
      if (stranded.length > 0) {
        const { autoProvisionStudentAccount } = await import('@/lib/auth/student-login-server')
        await Promise.allSettled(
          stranded.map((s) =>
            autoProvisionStudentAccount(admin, {
              studentId: s.id as string,
              schoolId,
              firstName: String(s.first_name ?? ''),
              lastName: String(s.last_name ?? ''),
              createdBy: user.id,
            }).catch((err) => {
              console.error('[students:GET] Roster auto-provisioning error:', err)
              return null
            }),
          ),
        )
      }
    }
  }

  return NextResponse.json({ students: students || [] })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { schoolId } = await findActiveOperatorSchoolId(user.id)
  if (!schoolId) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const body = await req.json()
  const family = await familyInSchool(body.family_id, schoolId)
  if (!family) return NextResponse.json({ error: 'Choose a family for this student.' }, { status: 400 })
  const parsed = parseChild(body)
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  // The same path as every other new child, so the admission fee cannot be skipped.
  const extras: Record<string, unknown> = cleanStudentPayload(body)
  const added = await addChildToFamily(createAdminClient(), {
    schoolId: schoolId,
    family,
    child: {
      ...parsed.child,
      ...(extras.enrollment_date ? { enrollment_date: extras.enrollment_date } : {}),
      ...(typeof extras.notes === 'string' ? { notes: extras.notes } : {}),
    },
    gradeId: typeof body.grade_id === 'string' && body.grade_id ? body.grade_id : null,
    origin: siteOrigin(req.nextUrl.origin),
  })
  if (!added.ok) return NextResponse.json({ error: added.error }, { status: added.status })
  return NextResponse.json({ student: added.student })
}

export async function PUT(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { schoolId } = await findActiveOperatorSchoolId(user.id)
  if (!schoolId) return NextResponse.json({ error: 'No school found' }, { status: 403 })
  const body = await req.json()
  const { id, ...updates } = body
  const payload: Record<string, unknown> = cleanStudentPayload(updates)
  if ('family_id' in updates) {
    if (!(await familyInSchool(updates.family_id, schoolId)))
      return NextResponse.json({ error: 'Choose a family for this student.' }, { status: 400 })
    payload.family_id = updates.family_id
  }
  const admin = createAdminClient()
  const { data: current } = await admin
    .from('students')
    .select('*')
    .eq('id', id)
    .eq('school_id', schoolId)
    .maybeSingle()
  if (current?.admission_status === 'pending_payment') {
    // The admission fee was set by the grade at enrollment, so the grade waits until it is paid.
    delete payload.grade_level
  } else if (typeof updates.grade_id === 'string' && updates.grade_id) {
    const { data: grade } = await admin
      .from('school_grades')
      .select('id,name')
      .eq('id', updates.grade_id)
      .eq('school_id', schoolId)
      .eq('archived', false)
      .maybeSingle()
    if (!grade) return NextResponse.json({ error: 'Choose one of the school’s grades.' }, { status: 400 })
    payload.grade_id = grade.id
    payload.grade_level = grade.name
  }

  const { data, error } = await admin
    .from('students')
    .update(payload)
    .eq('id', id)
    .eq('school_id', schoolId)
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

  const { schoolId } = await findActiveOperatorSchoolId(user.id)
  if (!schoolId) return NextResponse.json({ error: 'No school found' }, { status: 403 })
  const admin = createAdminClient()
  const { data: classes, error: classError } = await admin
    .from('school_classes')
    .select('id,version,student_ids,assignments')
    .eq('school_id', schoolId)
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
    const { data: updated, error: updateError } = await admin
      .from('school_classes')
      .update({
        student_ids: schoolClass.student_ids.filter((studentId: string) => studentId !== id),
        assignments,
      })
      .eq('id', schoolClass.id)
      .eq('school_id', schoolId)
      .eq('version', schoolClass.version)
      .select('id')
      .maybeSingle()
    if (updateError || !updated)
      return NextResponse.json(
        { error: 'A class changed while removing this student. Refresh and try again.' },
        { status: 409 },
      )
  }
  const { data: account } = await admin
    .from('student_accounts')
    .select('user_id')
    .eq('student_id', id)
    .eq('school_id', schoolId)
    .maybeSingle()
  const { error } = await admin.from('students').delete().eq('id', id).eq('school_id', schoolId)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  // The login exists only for this child, so it goes with the record.
  if (account) await admin.auth.admin.deleteUser(account.user_id)
  return NextResponse.json({ success: true })
}
