import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFamilyManager } from '@/lib/auth/operator'
import { loadFamilyViews } from '@/lib/families-server'
import { MAX_CHILDREN_PER_FAMILY, parseChild } from '@/lib/family-input'
import { addChildToFamily } from '@/lib/add-child-server'
import { draftFirstInvoice } from '@/lib/recurring-billing-server'
import { siteOrigin } from '@/lib/site-origin'

type Params = { params: Promise<{ id: string }> }

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Adds a child to the family (either new or linking an existing student). */
export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params
  const access = await requireFamilyManager(id)
  if ('error' in access) return fail(access.error, access.status)
  const body = await req.json().catch(() => ({}))

  const admin = createAdminClient()
  const { count, error: countError } = await admin
    .from('students')
    .select('id', { count: 'exact', head: true })
    .eq('family_id', id)
  if (countError) return fail('The family could not be checked.', 503)
  if ((count ?? 0) >= MAX_CHILDREN_PER_FAMILY)
    return fail(`A family can have up to ${MAX_CHILDREN_PER_FAMILY} children.`, 400)

  // Linking an existing unassigned student
  if (typeof body?.student_id === 'string' && body.student_id.trim()) {
    const studentId = body.student_id.trim()
    const { data: student, error: studentError } = await admin
      .from('students')
      .select('id, school_id, family_id')
      .eq('id', studentId)
      .eq('school_id', access.family.school_id)
      .maybeSingle()
    if (studentError || !student) return fail('Student not found at this school.', 404)
    if (student.family_id && student.family_id !== id) {
      return fail('This student is already attached to another family.', 400)
    }
    const { error: updateError } = await admin
      .from('students')
      .update({ family_id: id, status: 'active' })
      .eq('id', studentId)
    if (updateError) return fail('The student could not be linked to the family.', 500)

    await draftFirstInvoice(admin, access.family.school_id, id).catch(() => 0)
    const [family] = await loadFamilyViews(admin, { familyIds: [id] })
    return NextResponse.json({ family })
  }

  // Creating a new child
  const parsed = parseChild(body)
  if ('error' in parsed) return fail(parsed.error, 400)

  const added = await addChildToFamily(admin, {
    schoolId: access.family.school_id,
    family: access.family,
    child: parsed.child,
    gradeId: typeof body?.grade_id === 'string' && body.grade_id ? body.grade_id : null,
    origin: siteOrigin(req.nextUrl.origin),
  })
  if (!added.ok) return fail(added.error, added.status)
  const [family] = await loadFamilyViews(admin, { familyIds: [id] })
  return NextResponse.json({ family })
}
