import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFamilyManager } from '@/lib/auth/operator'
import { loadFamilyViews } from '@/lib/families-server'
import { parseChild } from '@/lib/family-input'

type Params = { params: Promise<{ id: string; studentId: string }> }

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

async function ownChild(admin: ReturnType<typeof createAdminClient>, familyId: string, studentId: string) {
  const { data } = await admin
    .from('students')
    .select('*')
    .eq('id', studentId)
    .eq('family_id', familyId)
    .maybeSingle()
  return data
}

/** Edits a child's details, or restores a removed child with { restore: true }. */
export async function PATCH(req: NextRequest, { params }: Params) {
  const { id, studentId } = await params
  const access = await requireFamilyManager(id)
  if ('error' in access) return fail(access.error, access.status)
  const admin = createAdminClient()
  const child = await ownChild(admin, id, studentId)
  if (!child) return fail('Child not found.', 404)
  const body = await req.json().catch(() => ({}))

  if (body.restore === true) {
    const { error } = await admin.from('students').update({ status: 'active' }).eq('id', studentId)
    if (error) return fail('The child could not be restored.', 500)
  } else {
    const parsed = parseChild(body)
    if ('error' in parsed) return fail(parsed.error, 400)
    const update: Record<string, unknown> = { ...parsed.child }
    if (child.admission_status === 'pending_payment') {
      // The admission fee was set by the grade at enrollment, so the grade waits until it is paid.
      delete update.grade_level
    } else if (typeof body.grade_id === 'string' && body.grade_id) {
      const { data: grade } = await admin
        .from('school_grades')
        .select('id,name')
        .eq('id', body.grade_id)
        .eq('school_id', access.family.school_id)
        .eq('archived', false)
        .maybeSingle()
      if (!grade) return fail('Choose one of the school’s grades.', 400)
      update.grade_id = grade.id
      update.grade_level = grade.name
    }
    const { error } = await admin.from('students').update(update).eq('id', studentId)
    if (error) return fail('The child could not be saved.', 500)
  }
  const [family] = await loadFamilyViews(admin, { familyIds: [id] })
  return NextResponse.json({ family })
}

/**
 * Removes a child from the family by making them inactive, which hides them from the parent and
 * from the school's active lists and blocks their login. Their learning history is kept so the
 * school can restore them; permanent deletion stays with the school on the Students page.
 */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id, studentId } = await params
  const access = await requireFamilyManager(id)
  if ('error' in access) return fail(access.error, access.status)
  const admin = createAdminClient()
  if (!(await ownChild(admin, id, studentId))) return fail('Child not found.', 404)
  const { error } = await admin.from('students').update({ status: 'inactive' }).eq('id', studentId)
  if (error) return fail('The child could not be removed.', 500)
  const [family] = await loadFamilyViews(admin, { familyIds: [id] })
  return NextResponse.json({ family })
}
