import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { cleanEmail, familyFieldError } from '@/lib/families'
import { loadFamilyViews, loadUnassignedStudents } from '@/lib/families-server'
import { MAX_CHILDREN_PER_FAMILY, parseChild, type ChildInput } from '@/lib/family-input'
import { addChildToFamily } from '@/lib/add-child-server'
import { draftFirstInvoice } from '@/lib/recurring-billing-server'
import { siteOrigin } from '@/lib/site-origin'
import { isMissingColumn } from '@/lib/admission-access'
import { logServerError } from '@/lib/server-error-logger'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Every family at the operator's school, plus unassigned students. */
export async function GET() {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)
  try {
    const admin = createAdminClient()
    const [families, unassignedStudents] = await Promise.all([
      loadFamilyViews(admin, { schoolId: access.schoolId }),
      loadUnassignedStudents(admin, access.schoolId),
    ])
    return NextResponse.json({
      families,
      unassignedStudents,
    })
  } catch (err) {
    await logServerError({ endpoint: 'GET /api/families', error: err })
    return fail('Families could not be loaded.', 503)
  }
}

/** Creates a family: the parent, and optionally their children (new or existing). */
export async function POST(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)
  const body = await req.json().catch(() => ({}))
  const invalid = familyFieldError(body)
  if (invalid) return fail(invalid, 400)

  const rawChildren: unknown[] = Array.isArray(body.children) ? body.children : []
  if (rawChildren.length > MAX_CHILDREN_PER_FAMILY)
    return fail(`A family can have up to ${MAX_CHILDREN_PER_FAMILY} children.`, 400)
  const children: Array<
    | { kind: 'new'; child: ChildInput; gradeId: string | null }
    | { kind: 'existing'; studentId: string }
  > = []
  for (const raw of rawChildren) {
    if (
      raw &&
      typeof raw === 'object' &&
      'student_id' in raw &&
      typeof (raw as { student_id?: unknown }).student_id === 'string' &&
      (raw as { student_id: string }).student_id.trim()
    ) {
      children.push({
        kind: 'existing',
        studentId: (raw as { student_id: string }).student_id.trim(),
      })
    } else {
      const parsed = parseChild(raw)
      if ('error' in parsed) return fail(parsed.error, 400)
      const gradeId = (raw as { grade_id?: unknown } | null)?.grade_id
      children.push({
        kind: 'new',
        child: parsed.child,
        gradeId: typeof gradeId === 'string' && gradeId ? gradeId : null,
      })
    }
  }

  const admin = createAdminClient()
  const familyPayload: Record<string, unknown> = {
    school_id: access.schoolId,
    name: String(body.name).trim(),
    email: cleanEmail(body.email),
    phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null,
  }
  if (typeof body.secondary_parent_name === 'string' && body.secondary_parent_name.trim()) {
    familyPayload.secondary_parent_name = body.secondary_parent_name.trim()
  }
  if (cleanEmail(body.secondary_parent_email)) {
    familyPayload.secondary_parent_email = cleanEmail(body.secondary_parent_email)
  }
  if (typeof body.secondary_parent_phone === 'string' && body.secondary_parent_phone.trim()) {
    familyPayload.secondary_parent_phone = body.secondary_parent_phone.trim()
  }

  let { data: family, error } = await admin
    .from('families')
    .insert(familyPayload)
    .select('id')
    .single()

  if (error && isMissingColumn(error)) {
    delete familyPayload.secondary_parent_name
    delete familyPayload.secondary_parent_email
    delete familyPayload.secondary_parent_phone
    const retry = await admin
      .from('families')
      .insert(familyPayload)
      .select('id')
      .single()
    family = retry.data
    error = retry.error
  }
  if (error || !family)
    return fail(
      error?.code === '23505'
        ? 'A family with this email already exists at your school.'
        : 'The family could not be created.',
      error?.code === '23505' ? 409 : 500,
    )

  const origin = siteOrigin(req.nextUrl.origin)
  const linkedStudentIds: string[] = []

  const rollback = async () => {
    if (linkedStudentIds.length) {
      await admin.from('students').update({ family_id: null }).in('id', linkedStudentIds)
    }
    await admin.from('invoices').delete().eq('family_id', family.id)
    await admin.from('students').delete().eq('family_id', family.id)
    await admin.from('families').delete().eq('id', family.id)
  }

  for (const item of children) {
    if (item.kind === 'existing') {
      const { data: student, error: studentError } = await admin
        .from('students')
        .select('id, school_id, family_id')
        .eq('id', item.studentId)
        .eq('school_id', access.schoolId)
        .maybeSingle()
      if (studentError || !student) {
        await rollback()
        return fail('One of the selected students was not found.', 404)
      }
      if (student.family_id && student.family_id !== family.id) {
        await rollback()
        return fail('One of the selected students is already attached to a family.', 400)
      }
      const { error: updateError } = await admin
        .from('students')
        .update({ family_id: family.id, status: 'active' })
        .eq('id', item.studentId)
      if (updateError) {
        await rollback()
        return fail('Failed to link student to the family.', 500)
      }
      linkedStudentIds.push(item.studentId)
    } else {
      const added = await addChildToFamily(admin, {
        schoolId: access.schoolId,
        family: { id: family.id as string, email: cleanEmail(body.email), user_id: null },
        child: item.child,
        gradeId: item.gradeId,
        origin,
      })
      if (!added.ok) {
        await rollback()
        return fail(
          added.status === 400
            ? added.error
            : 'The children could not be added. Nothing was saved.',
          added.status === 400 ? 400 : 500,
        )
      }
    }
  }

  // The first tuition invoice is drafted for the coming 1st. A failure here never blocks the family.
  await draftFirstInvoice(admin, access.schoolId, family.id as string).catch(() => 0)

  const [view] = await loadFamilyViews(admin, { familyIds: [family.id] })
  return NextResponse.json({ family: view })
}
