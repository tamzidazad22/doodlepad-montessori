import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFamilyManager } from '@/lib/auth/operator'
import { loadFamilyViews } from '@/lib/families-server'
import { MAX_CHILDREN_PER_FAMILY, parseChild } from '@/lib/family-input'
import { draftFirstInvoice } from '@/lib/recurring-billing-server'

type Params = { params: Promise<{ id: string }> }

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Adds a child to the family. The school and the parent can both do this. */
export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params
  const access = await requireFamilyManager(id)
  if ('error' in access) return fail(access.error, access.status)
  const parsed = parseChild(await req.json().catch(() => ({})))
  if ('error' in parsed) return fail(parsed.error, 400)

  const admin = createAdminClient()
  const { count, error: countError } = await admin
    .from('students')
    .select('id', { count: 'exact', head: true })
    .eq('family_id', id)
  if (countError) return fail('The family could not be checked.', 503)
  if ((count ?? 0) >= MAX_CHILDREN_PER_FAMILY)
    return fail(`A family can have up to ${MAX_CHILDREN_PER_FAMILY} children.`, 400)

  const { error } = await admin
    .from('students')
    .insert({ ...parsed.child, school_id: access.family.school_id, family_id: id, status: 'active' })
  if (error) return fail('The child could not be added.', 500)
  // A family added before its children has no invoice yet; this makes the first one. It does nothing
  // when the family already has one for the coming month, and a failure never blocks the child.
  await draftFirstInvoice(admin, access.family.school_id, id).catch(() => 0)
  const [family] = await loadFamilyViews(admin, { familyIds: [id] })
  return NextResponse.json({ family })
}
