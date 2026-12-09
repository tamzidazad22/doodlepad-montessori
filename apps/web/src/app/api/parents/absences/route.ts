import { NextRequest, NextResponse } from 'next/server'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getParentFamilyIds } from '@/lib/families-server'
import {
  type AdvanceAbsence,
  validateAbsencePayload,
  isDateCoveredByAbsence,
  getInMemoryAbsences,
  saveInMemoryAbsence,
  deleteInMemoryAbsence,
} from '@/lib/advance-absences'

type Scope = {
  role: ReturnType<typeof getUserRole>
  schoolId: string | null
  /** When set, access is limited to these students (teacher / parent). */
  studentIds: string[] | null
  parentName: string
}

/** Resolves the caller's school and which students they may see. */
async function resolveScope(
  user: User,
  admin: ReturnType<typeof createAdminClient>,
): Promise<Scope | { error: string; status: number }> {
  const role = getUserRole(user)

  if (role === 'operator') {
    const { data: school } = await admin
      .from('schools')
      .select('id')
      .eq('operator_id', user.id)
      .maybeSingle()
    if (!school) return { error: 'School not found.', status: 404 }
    return { role, schoolId: school.id as string, studentIds: null, parentName: '' }
  }

  if (role === 'teacher_guide') {
    const workspace = await getTeacherWorkspace(user)
    if (!workspace.schoolId) return { error: 'Teacher not associated with a school.', status: 403 }
    return {
      role,
      schoolId: workspace.schoolId,
      studentIds: workspace.studentIds,
      parentName: '',
    }
  }

  if (role === 'parent') {
    const familyIds = user.email_confirmed_at ? await getParentFamilyIds(admin, user.id) : []
    if (!familyIds.length) return { role, schoolId: null, studentIds: [], parentName: '' }
    const { data: kids } = await admin
      .from('students')
      .select('id, school_id')
      .in('family_id', familyIds)
      .eq('status', 'active')
    const studentIds = (kids || []).map((k) => k.id as string)
    const schoolId = (kids || [])[0]?.school_id as string | undefined
    const meta = (user.user_metadata || {}) as Record<string, unknown>
    const parentName =
      (typeof meta.full_name === 'string' && meta.full_name) ||
      (typeof meta.name === 'string' && meta.name) ||
      user.email ||
      ''
    return { role, schoolId: schoolId ?? null, studentIds, parentName: String(parentName) }
  }

  return { error: 'Forbidden: Access denied.', status: 403 }
}

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()
  const scope = await resolveScope(user, admin)
  if ('error' in scope) return NextResponse.json({ error: scope.error }, { status: scope.status })

  const { searchParams } = new URL(req.url)
  const date = searchParams.get('date')?.trim() || null
  const studentId = searchParams.get('student_id')?.trim() || null

  // A teacher or parent may only query within their allowed students.
  if (studentId && scope.studentIds && !scope.studentIds.includes(studentId)) {
    return NextResponse.json({ error: 'Forbidden: You cannot view this student.' }, { status: 403 })
  }
  if (scope.studentIds && scope.studentIds.length === 0) {
    return NextResponse.json({ absences: [] })
  }

  let absences: AdvanceAbsence[] = []
  try {
    let query = admin.from('advance_absences').select('*').eq('status', 'acknowledged')
    if (scope.schoolId) query = query.eq('school_id', scope.schoolId)
    if (studentId) query = query.eq('student_id', studentId)
    else if (scope.studentIds) query = query.in('student_id', scope.studentIds)

    const { data, error } = await query.order('start_date', { ascending: true }).limit(500)
    if (error) {
      absences = getInMemoryAbsences({
        schoolId: scope.schoolId,
        studentId,
        studentIds: scope.studentIds,
      })
    } else {
      absences = (data || []) as AdvanceAbsence[]
    }
  } catch {
    absences = getInMemoryAbsences({
      schoolId: scope.schoolId,
      studentId,
      studentIds: scope.studentIds,
    })
  }

  if (date) {
    absences = absences.filter((a) => isDateCoveredByAbsence(a, date))
  }

  return NextResponse.json({ absences })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()
  const scope = await resolveScope(user, admin)
  if ('error' in scope) return NextResponse.json({ error: scope.error }, { status: scope.status })

  const raw = await req.json().catch(() => null)
  const validation = validateAbsencePayload(raw)
  if (!validation.valid) {
    return NextResponse.json({ error: validation.errors.join(' ') }, { status: 400 })
  }
  const value = validation.value

  // Confirm the student belongs to the caller and capture their school.
  const { data: student } = await admin
    .from('students')
    .select('id, school_id')
    .eq('id', value.student_id)
    .maybeSingle()
  if (!student) {
    return NextResponse.json({ error: 'Student not found.' }, { status: 404 })
  }
  if (scope.studentIds && !scope.studentIds.includes(value.student_id)) {
    return NextResponse.json(
      { error: 'Forbidden: You cannot report an absence for this student.' },
      { status: 403 },
    )
  }
  if (scope.schoolId && student.school_id !== scope.schoolId) {
    return NextResponse.json({ error: 'Forbidden: Student is in another school.' }, { status: 403 })
  }

  const absence: AdvanceAbsence = {
    ...value,
    id: value.id || crypto.randomUUID(),
    school_id: (student.school_id as string) || scope.schoolId || '',
    submitted_by_parent_name: value.submitted_by_parent_name || scope.parentName,
    status: 'acknowledged',
    created_at: new Date().toISOString(),
  }

  try {
    const { data, error } = await admin
      .from('advance_absences')
      .insert({
        id: absence.id,
        school_id: absence.school_id,
        student_id: absence.student_id,
        start_date: absence.start_date,
        end_date: absence.end_date,
        type: absence.type,
        reason: absence.reason,
        note: absence.note,
        status: absence.status,
        submitted_by_parent_name: absence.submitted_by_parent_name,
      })
      .select('*')
      .maybeSingle()
    if (error) {
      saveInMemoryAbsence(absence)
      return NextResponse.json({ ok: true, absence })
    }
    saveInMemoryAbsence(data as AdvanceAbsence)
    return NextResponse.json({ ok: true, absence: data })
  } catch {
    saveInMemoryAbsence(absence)
    return NextResponse.json({ ok: true, absence })
  }
}

export async function DELETE(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()
  const scope = await resolveScope(user, admin)
  if ('error' in scope) return NextResponse.json({ error: scope.error }, { status: scope.status })

  const { searchParams } = new URL(req.url)
  let id = searchParams.get('id')?.trim() || null
  if (!id) {
    const body = await req.json().catch(() => null)
    id = typeof body?.id === 'string' ? body.id.trim() : null
  }
  if (!id) return NextResponse.json({ error: 'Missing absence id.' }, { status: 400 })

  // Make sure the notice belongs to a student the caller controls before cancelling.
  const { data: existing } = await admin
    .from('advance_absences')
    .select('id, student_id, school_id')
    .eq('id', id)
    .maybeSingle()
  if (existing) {
    if (scope.studentIds && !scope.studentIds.includes(existing.student_id as string)) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 })
    }
    if (scope.schoolId && existing.school_id !== scope.schoolId) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 })
    }
  }

  try {
    const { error } = await admin
      .from('advance_absences')
      .update({ status: 'cancelled' })
      .eq('id', id)
    if (error) console.warn('advance_absences cancel notice:', error.message)
  } catch (e) {
    console.warn('advance_absences cancel exception:', e)
  }
  deleteInMemoryAbsence(id)

  return NextResponse.json({ ok: true, cancelledId: id })
}
