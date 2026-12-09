import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFamilyManager } from '@/lib/auth/operator'
import { cleanEmail, familyFieldError } from '@/lib/families'
import { loadFamilyViews } from '@/lib/families-server'
import { literalEmail } from '@/lib/payments'
import { isMissingColumn } from '@/lib/admission-access'

type Params = { params: Promise<{ id: string }> }

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params
  const access = await requireFamilyManager(id)
  if ('error' in access) return fail(access.error, access.status)
  const [family] = await loadFamilyViews(createAdminClient(), { familyIds: [id] })
  return NextResponse.json({ family })
}

/**
 * Edits the family. Parents can change their name and phone; only the school can change the
 * email (it is the parent's invitation address) or archive the family.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  const { id } = await params
  const access = await requireFamilyManager(id)
  if ('error' in access) return fail(access.error, access.status)
  const body = await req.json().catch(() => ({}))
  const admin = createAdminClient()
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  let emailChangedFrom: string | null = null

  const next = {
    name: 'name' in body ? body.name : access.family.name,
    email: 'email' in body ? body.email : access.family.email,
    phone: 'phone' in body ? body.phone : access.family.phone,
    secondary_parent_name: 'secondary_parent_name' in body ? body.secondary_parent_name : undefined,
    secondary_parent_email: 'secondary_parent_email' in body ? body.secondary_parent_email : undefined,
    secondary_parent_phone: 'secondary_parent_phone' in body ? body.secondary_parent_phone : undefined,
  }
  const invalid = familyFieldError(next)
  if (invalid) return fail(invalid, 400)
  if ('name' in body) update.name = String(body.name).trim()
  if ('phone' in body)
    update.phone = typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null
  if ('secondary_parent_name' in body)
    update.secondary_parent_name =
      typeof body.secondary_parent_name === 'string' && body.secondary_parent_name.trim()
        ? body.secondary_parent_name.trim()
        : null
  if ('secondary_parent_email' in body)
    update.secondary_parent_email = cleanEmail(body.secondary_parent_email) || null
  if ('secondary_parent_phone' in body)
    update.secondary_parent_phone =
      typeof body.secondary_parent_phone === 'string' && body.secondary_parent_phone.trim()
        ? body.secondary_parent_phone.trim()
        : null
  if ('payment_split_notes' in body && access.actor !== 'operator')
    return fail('Only your school can change billing settings.', 403)
  if ('payment_split_notes' in body)
    update.payment_split_notes =
      typeof body.payment_split_notes === 'string'
        ? body.payment_split_notes
        : null
  if ('audience' in body)
    update.audience =
      typeof body.audience === 'string' && body.audience.trim() ? body.audience.trim() : null

  if ('email' in body && cleanEmail(body.email) !== access.family.email.toLowerCase()) {
    if (access.actor !== 'operator') return fail('Ask your school to change the email.', 403)
    if (access.family.user_id)
      return fail('This parent has already joined with that email, so it cannot be changed here.', 409)
    update.email = cleanEmail(body.email)
    emailChangedFrom = access.family.email
    // An invitation for the old address no longer matches.
    await admin
      .from('invitations')
      .update({ revoked_at: new Date().toISOString() })
      .eq('family_id', id)
      .is('accepted_at', null)
      .is('revoked_at', null)
  }

  if ('status' in body) {
    if (access.actor !== 'operator') return fail('Only your school can archive a family.', 403)
    if (!['active', 'inactive'].includes(body.status)) return fail('Invalid status.', 400)
    update.status = body.status
    if (body.status === 'inactive')
      await admin.from('students').update({ status: 'inactive' }).eq('family_id', id)
    if (body.status === 'active')
      await admin.from('students').update({ status: 'active' }).eq('family_id', id)
  }

  let { error } = await admin.from('families').update(update).eq('id', id)
  if (error && isMissingColumn(error)) {
    delete update.secondary_parent_name
    delete update.secondary_parent_email
    delete update.secondary_parent_phone
    delete update.payment_split_notes
    delete update.audience
    const retry = await admin.from('families').update(update).eq('id', id)
    error = retry.error
  }
  if (error)
    return fail(
      error.code === '23505'
        ? 'Another family at your school already uses that email.'
        : 'The family could not be saved.',
      error.code === '23505' ? 409 : 500,
    )
  // Invoices are matched to a family by email, so they follow it to the new address.
  if (emailChangedFrom)
    await admin
      .from('invoices')
      .update({ parent_email: update.email })
      .eq('school_id', access.family.school_id)
      .ilike('parent_email', literalEmail(emailChangedFrom))
  const [family] = await loadFamilyViews(admin, { familyIds: [id] })
  return NextResponse.json({ family })
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params
  const access = await requireFamilyManager(id)
  if ('error' in access) return fail(access.error, access.status)
  if (access.actor !== 'operator') return fail('Only your school can delete a family.', 403)

  const admin = createAdminClient()

  const { count: studentCount, error: studentErr } = await admin
    .from('students')
    .select('id', { count: 'exact', head: true })
    .eq('family_id', id)

  if (studentErr) return fail('Could not verify family children records.', 500)
  if ((studentCount ?? 0) > 0) {
    return fail(
      `Cannot permanently delete a family with enrolled children (${studentCount}). Academic compliance requires retaining student history. Please archive the family instead.`,
      400
    )
  }

  const { count: invoiceCount, error: invoiceErr } = await admin
    .from('invoices')
    .select('id', { count: 'exact', head: true })
    .eq('family_id', id)

  if (!invoiceErr && (invoiceCount ?? 0) > 0) {
    return fail(
      `Cannot permanently delete a family with billing history (${invoiceCount} invoice(s)). Please archive the family instead to preserve financial records.`,
      400
    )
  }

  await admin.from('invitations').delete().eq('family_id', id)

  const { error: deleteErr } = await admin.from('families').delete().eq('id', id)
  if (deleteErr) return fail(deleteErr.message || 'Could not delete family.', 500)

  return NextResponse.json({ ok: true, deleted: true, id })
}
