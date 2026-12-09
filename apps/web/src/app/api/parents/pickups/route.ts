import { NextRequest, NextResponse } from 'next/server'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getParentFamilyIds } from '@/lib/families-server'
import { getTeacherWorkspace } from '@/lib/portal-server'
import {
  type AuthorizedPickup,
  validatePickupPayload,
  getInMemoryPickups,
  saveInMemoryPickup,
  deleteInMemoryPickup,
} from '@/lib/authorized-pickups'

type Scope = {
  role: ReturnType<typeof getUserRole>
  schoolId: string | null
  /** When set, access is limited to these families (parent). */
  familyIds: string[] | null
  /** When set, access is limited to these students (teacher). */
  studentIds: string[] | null
  /** Door-tablet staff may read pickups but never create or change them. */
  canWrite: boolean
}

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
    return { role, schoolId: school.id as string, familyIds: null, studentIds: null, canWrite: true }
  }

  if (role === 'teacher_guide') {
    const workspace = await getTeacherWorkspace(user)
    if (!workspace.schoolId) return { error: 'Teacher not associated with a school.', status: 403 }
    // Teachers can look up pickups (safe handoffs at the door) but not edit them.
    return {
      role,
      schoolId: workspace.schoolId,
      familyIds: null,
      studentIds: workspace.studentIds,
      canWrite: false,
    }
  }

  if (role === 'parent') {
    const familyIds = user.email_confirmed_at ? await getParentFamilyIds(admin, user.id) : []
    if (!familyIds.length)
      return { role, schoolId: null, familyIds: [], studentIds: null, canWrite: true }
    const { data: families } = await admin
      .from('families')
      .select('id, school_id')
      .in('id', familyIds)
    const schoolId = (families || [])[0]?.school_id as string | undefined
    return { role, schoolId: schoolId ?? null, familyIds, studentIds: null, canWrite: true }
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
  let familyId = searchParams.get('family_id')?.trim() || null
  const studentId = searchParams.get('student_id')?.trim() || null

  // Door-tablet lookups are by student: resolve the child's family first.
  if (studentId) {
    if (scope.studentIds && !scope.studentIds.includes(studentId)) {
      return NextResponse.json({ error: 'Forbidden: You cannot view this student.' }, { status: 403 })
    }
    const { data: student } = await admin
      .from('students')
      .select('family_id, school_id')
      .eq('id', studentId)
      .maybeSingle()
    if (!student?.family_id) return NextResponse.json({ pickups: [] })
    if (scope.schoolId && student.school_id !== scope.schoolId) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 })
    }
    familyId = student.family_id as string
  }

  if (familyId && scope.familyIds && !scope.familyIds.includes(familyId)) {
    return NextResponse.json({ error: 'Forbidden: You cannot view this family.' }, { status: 403 })
  }
  if (scope.familyIds && scope.familyIds.length === 0) {
    return NextResponse.json({ pickups: [] })
  }

  let pickups: AuthorizedPickup[] = []
  try {
    let query = admin.from('authorized_pickups').select('*')
    if (scope.schoolId) query = query.eq('school_id', scope.schoolId)
    if (familyId) query = query.eq('family_id', familyId)
    else if (scope.familyIds) query = query.in('family_id', scope.familyIds)

    const { data, error } = await query.order('created_at', { ascending: false }).limit(500)
    if (error) {
      pickups = getInMemoryPickups({
        schoolId: scope.schoolId,
        familyId,
        familyIds: scope.familyIds,
      })
    } else {
      pickups = (data || []) as AuthorizedPickup[]
    }
  } catch {
    pickups = getInMemoryPickups({
      schoolId: scope.schoolId,
      familyId,
      familyIds: scope.familyIds,
    })
  }

  return NextResponse.json({ pickups })
}

/** Confirms the caller may write to the given family and returns its school id. */
async function resolveWriteFamily(
  admin: ReturnType<typeof createAdminClient>,
  scope: Scope,
  familyId: string,
): Promise<{ schoolId: string } | { error: string; status: number }> {
  if (scope.familyIds && !scope.familyIds.includes(familyId)) {
    return { error: 'Forbidden: You cannot manage this family.', status: 403 }
  }
  const { data: family } = await admin
    .from('families')
    .select('id, school_id')
    .eq('id', familyId)
    .maybeSingle()
  if (!family) return { error: 'Family not found.', status: 404 }
  if (scope.schoolId && family.school_id !== scope.schoolId) {
    return { error: 'Forbidden: Family is in another school.', status: 403 }
  }
  return { schoolId: family.school_id as string }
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
  if (!scope.canWrite) {
    return NextResponse.json(
      { error: 'Forbidden: Only families and operators can manage pickups.' },
      { status: 403 },
    )
  }

  const raw = await req.json().catch(() => null)
  const validation = validatePickupPayload(raw)
  if (!validation.valid) {
    return NextResponse.json({ error: validation.errors.join(' ') }, { status: 400 })
  }
  const value = validation.value

  // A parent defaults to their own (single) family when none is supplied.
  let familyId = value.family_id
  if (!familyId && scope.familyIds && scope.familyIds.length === 1) {
    familyId = scope.familyIds[0]
  }
  if (!familyId) {
    return NextResponse.json({ error: 'family_id is required.' }, { status: 400 })
  }

  const target = await resolveWriteFamily(admin, scope, familyId)
  if ('error' in target) return NextResponse.json({ error: target.error }, { status: target.status })

  const nowIso = new Date().toISOString()
  const pickup: AuthorizedPickup = {
    ...value,
    id: value.id || crypto.randomUUID(),
    family_id: familyId,
    school_id: target.schoolId,
    created_at: nowIso,
    updated_at: nowIso,
  }

  try {
    const { data, error } = await admin
      .from('authorized_pickups')
      .insert({
        id: pickup.id,
        school_id: pickup.school_id,
        family_id: pickup.family_id,
        student_ids: pickup.student_ids,
        name: pickup.name,
        relationship: pickup.relationship,
        phone: pickup.phone,
        photo_url: pickup.photo_url,
        notes: pickup.notes,
        is_emergency_contact: pickup.is_emergency_contact,
      })
      .select('*')
      .maybeSingle()
    if (error) {
      saveInMemoryPickup(pickup)
      return NextResponse.json({ ok: true, pickup })
    }
    saveInMemoryPickup(data as AuthorizedPickup)
    return NextResponse.json({ ok: true, pickup: data })
  } catch {
    saveInMemoryPickup(pickup)
    return NextResponse.json({ ok: true, pickup })
  }
}

export async function PATCH(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()
  const scope = await resolveScope(user, admin)
  if ('error' in scope) return NextResponse.json({ error: scope.error }, { status: scope.status })
  if (!scope.canWrite) {
    return NextResponse.json(
      { error: 'Forbidden: Only families and operators can manage pickups.' },
      { status: 403 },
    )
  }

  const raw = await req.json().catch(() => null)
  if (!raw || typeof raw !== 'object' || typeof (raw as Record<string, unknown>).id !== 'string') {
    return NextResponse.json({ error: 'Missing pickup id.' }, { status: 400 })
  }
  const id = String((raw as Record<string, unknown>).id).trim()

  // Load the existing record to enforce ownership and keep its family/school.
  const { data: existing } = await admin
    .from('authorized_pickups')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  const current = (existing as AuthorizedPickup | null) || getInMemoryPickups().find((p) => p.id === id)
  if (!current) return NextResponse.json({ error: 'Pickup not found.' }, { status: 404 })

  if (scope.familyIds && !scope.familyIds.includes(current.family_id)) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 })
  }
  if (scope.schoolId && current.school_id !== scope.schoolId) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 })
  }

  const validation = validatePickupPayload({ ...current, ...(raw as Record<string, unknown>), id })
  if (!validation.valid) {
    return NextResponse.json({ error: validation.errors.join(' ') }, { status: 400 })
  }
  const updated: AuthorizedPickup = {
    ...current,
    ...validation.value,
    id,
    family_id: current.family_id,
    school_id: current.school_id,
    updated_at: new Date().toISOString(),
  }

  try {
    const { data, error } = await admin
      .from('authorized_pickups')
      .update({
        student_ids: updated.student_ids,
        name: updated.name,
        relationship: updated.relationship,
        phone: updated.phone,
        photo_url: updated.photo_url,
        notes: updated.notes,
        is_emergency_contact: updated.is_emergency_contact,
        updated_at: updated.updated_at,
      })
      .eq('id', id)
      .select('*')
      .maybeSingle()
    if (!error && data) {
      saveInMemoryPickup(data as AuthorizedPickup)
      return NextResponse.json({ ok: true, pickup: data })
    }
  } catch (e) {
    console.warn('authorized_pickups update exception:', e)
  }
  saveInMemoryPickup(updated)
  return NextResponse.json({ ok: true, pickup: updated })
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
  if (!scope.canWrite) {
    return NextResponse.json(
      { error: 'Forbidden: Only families and operators can manage pickups.' },
      { status: 403 },
    )
  }

  const { searchParams } = new URL(req.url)
  let id = searchParams.get('id')?.trim() || null
  if (!id) {
    const body = await req.json().catch(() => null)
    id = typeof body?.id === 'string' ? body.id.trim() : null
  }
  if (!id) return NextResponse.json({ error: 'Missing pickup id.' }, { status: 400 })

  const { data: existing } = await admin
    .from('authorized_pickups')
    .select('id, family_id, school_id')
    .eq('id', id)
    .maybeSingle()
  if (existing) {
    if (scope.familyIds && !scope.familyIds.includes(existing.family_id as string)) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 })
    }
    if (scope.schoolId && existing.school_id !== scope.schoolId) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 })
    }
  }

  try {
    const { error } = await admin.from('authorized_pickups').delete().eq('id', id)
    if (error) console.warn('authorized_pickups delete notice:', error.message)
  } catch (e) {
    console.warn('authorized_pickups delete exception:', e)
  }
  deleteInMemoryPickup(id)

  return NextResponse.json({ ok: true, deletedId: id })
}
