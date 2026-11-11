import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  describeExistingFamily,
  type ApplicationRow,
  type ChildApplication,
} from '@/lib/enrolment'
import { literalLike, PHOTO_BUCKET } from '@/lib/enrolment-server'
import { sendEmail } from '@/lib/email'
import { enrolmentUpdateEmail, invitationEmail } from '@/lib/email-templates'
import { getOrCreateInvite, INVITE_DAYS } from '@/lib/invitations'
import { draftFirstInvoice } from '@/lib/recurring-billing-server'
import { getSchoolProfile } from '@/lib/school-profile'

const APPLICATION_COLUMNS =
  'id,status,parent_name,parent_email,parent_phone,home_address,work_address,second_guardian,payment_method,payment_split,payment_split_notes,children,acknowledgements,review_note,reviewed_at,family_id,created_at'

export type ApplicationView = ApplicationRow & {
  /** Notes about families already at the school that share this email. */
  notes: string[]
  /** Temporary links to each child's photo, in the same order as `children`. */
  photoUrls: (string | null)[]
}

/** The school's applications, newest first, each with notes about matching families and photo links. */
export async function listApplications(admin: SupabaseClient, schoolId: string) {
  const { data, error } = await admin
    .from('enrolment_applications')
    .select(APPLICATION_COLUMNS)
    .eq('school_id', schoolId)
    .order('created_at', { ascending: false })
    .limit(300)
  if (error) throw new Error('Applications could not be loaded.')
  const rows = (data ?? []) as unknown as ApplicationRow[]

  const emails = [...new Set(rows.map((r) => r.parent_email.toLowerCase()))]
  const familiesByEmail = new Map<string, { id: string; name: string; childCount: number }>()
  if (emails.length) {
    const { data: families, error: familyError } = await admin
      .from('families')
      .select('id,name,email')
      .eq('school_id', schoolId)
      .in('email', emails)
    if (familyError) throw new Error('Applications could not be loaded.')
    const ids = (families ?? []).map((f) => f.id as string)
    const counts = new Map<string, number>()
    if (ids.length) {
      const { data: kids, error: kidError } = await admin
        .from('students')
        .select('family_id')
        .in('family_id', ids)
        .eq('status', 'active')
      if (kidError) throw new Error('Applications could not be loaded.')
      for (const k of kids ?? []) counts.set(k.family_id as string, (counts.get(k.family_id as string) ?? 0) + 1)
    }
    for (const f of families ?? [])
      familiesByEmail.set((f.email as string).toLowerCase(), {
        id: f.id as string,
        name: f.name as string,
        childCount: counts.get(f.id as string) ?? 0,
      })
  }

  const pending = rows.filter((r) => r.status === 'pending')
  const pendingByEmail = new Map<string, number>()
  for (const r of pending)
    pendingByEmail.set(r.parent_email.toLowerCase(), (pendingByEmail.get(r.parent_email.toLowerCase()) ?? 0) + 1)

  // Photos are only shown while an application is pending or approved; rejected ones are deleted.
  const paths = pending.flatMap((r) => r.children.map((c) => c.photo_path).filter((p): p is string => !!p))
  const signed = new Map<string, string>()
  if (paths.length) {
    const { data: urls } = await admin.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 3600)
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl)
  }

  return rows.map<ApplicationView>((r) => {
    const email = r.parent_email.toLowerCase()
    const family = familiesByEmail.get(email) ?? null
    return {
      ...r,
      notes:
        r.status === 'pending'
          ? describeExistingFamily(family, (pendingByEmail.get(email) ?? 1) - 1)
          : [],
      photoUrls: r.children.map((c) => (c.photo_path ? signed.get(c.photo_path) ?? null : null)),
    }
  })
}

type Result =
  | { ok: true; message: string; emailed: boolean }
  | { ok: false; error: string; status: number }

const childLabel = (c: ChildApplication) => c.preferred_name || c.first_name

/**
 * Approves a pending application: finds or creates the family by the parent's email, adds the
 * children, and tells the parent. A new family gets an invitation to join; a family that already
 * has a login gets a short "approved" email. Safe against a double click: the application is
 * claimed first, and handed back if anything fails.
 */
export async function approveApplication(
  admin: SupabaseClient,
  input: { schoolId: string; applicationId: string; reviewerId: string; origin: string },
): Promise<Result> {
  const { data: claimed, error: claimError } = await admin
    .from('enrolment_applications')
    .update({ status: 'approved', reviewed_at: new Date().toISOString(), reviewed_by: input.reviewerId })
    .eq('id', input.applicationId)
    .eq('school_id', input.schoolId)
    .eq('status', 'pending')
    .select(APPLICATION_COLUMNS)
    .maybeSingle()
  if (claimError) return { ok: false, error: 'The application could not be approved. Try again.', status: 500 }
  if (!claimed)
    return { ok: false, error: 'This application was already reviewed or no longer exists.', status: 409 }
  const app = claimed as unknown as ApplicationRow

  const release = () =>
    admin
      .from('enrolment_applications')
      .update({ status: 'pending', reviewed_at: null, reviewed_by: null, family_id: null })
      .eq('id', app.id)
  let createdFamilyId: string | null = null
  try {
    const email = app.parent_email.toLowerCase()
    const found = await admin
      .from('families')
      .select('id,name,email,user_id,status,home_address,work_address,second_guardian,payment_method,payment_split_notes')
      .eq('school_id', input.schoolId)
      .ilike('email', literalLike(email))
      .maybeSingle()
    if (found.error) throw new Error('lookup')

    let family = found.data as {
      id: string
      user_id: string | null
      status: string
      home_address: string | null
      work_address: string | null
      second_guardian: unknown
      payment_method: string | null
      payment_split_notes: string | null
    } | null
    if (family && family.status !== 'active') {
      await release()
      return {
        ok: false,
        error: 'This parent’s family is archived. Reactivate it under Families, then approve.',
        status: 409,
      }
    }

    const extras = {
      home_address: app.home_address,
      work_address: app.work_address,
      second_guardian: app.second_guardian,
      payment_method: app.payment_method,
      payment_split_notes: app.payment_split ? app.payment_split_notes || 'Split between both parents' : null,
    }
    if (!family) {
      const { data: made, error } = await admin
        .from('families')
        .insert({
          school_id: input.schoolId,
          name: app.parent_name,
          email,
          phone: app.parent_phone,
          ...extras,
        })
        .select('id,user_id,status,home_address,work_address,second_guardian,payment_method,payment_split_notes')
        .single()
      if (error || !made) throw new Error('family')
      family = made
      createdFamilyId = made.id as string
    } else {
      // An existing family keeps what it has; only blanks are filled from the application.
      const fill: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(extras))
        if (value && !(family as Record<string, unknown>)[key]) fill[key] = value
      if (Object.keys(fill).length)
        await admin
          .from('families')
          .update({ ...fill, updated_at: new Date().toISOString() })
          .eq('id', family.id)
    }

    // A child already in the family with the same name and birthday is not added twice.
    const { data: existing, error: existingError } = await admin
      .from('students')
      .select('first_name,last_name,date_of_birth')
      .eq('family_id', family.id)
    if (existingError) throw new Error('students')
    const key = (f: string, l: string, d: string | null) => `${f}|${l}|${d ?? ''}`.toLowerCase()
    const have = new Set((existing ?? []).map((s) => key(s.first_name as string, s.last_name as string, s.date_of_birth as string | null)))
    const toAdd = app.children.filter((c) => !have.has(key(c.first_name, c.last_name, c.date_of_birth)))
    if (toAdd.length) {
      const { error } = await admin.from('students').insert(
        toAdd.map((c) => ({
          school_id: input.schoolId,
          family_id: family!.id,
          status: 'active',
          first_name: c.first_name,
          last_name: c.last_name,
          date_of_birth: c.date_of_birth,
          preferred_name: c.preferred_name,
          allergies: c.allergies,
          cultural_notes: c.cultural_notes,
          consented_activities: c.consented_activities,
          photo_path: c.photo_path,
        })),
      )
      if (error) throw new Error('students')
    }

    await admin.from('enrolment_applications').update({ family_id: family.id }).eq('id', app.id)
    if (createdFamilyId) await draftFirstInvoice(admin, input.schoolId, createdFamilyId).catch(() => 0)

    // Tell the parent. The approval stands even if the email cannot be sent.
    const school = await getSchoolProfile(admin, input.schoolId)
    const names = app.children.map(childLabel)
    let message
    if (family.user_id) {
      message = enrolmentUpdateEmail({
        kind: 'approved',
        schoolName: school.name,
        logoUrl: school.logoUrl,
        parentName: app.parent_name,
        childNames: names,
        url: `${input.origin}/login`,
      })
    } else {
      const invite = await getOrCreateInvite(admin, {
        schoolId: input.schoolId,
        role: 'parent',
        email,
        familyId: family.id,
        createdBy: input.reviewerId,
      })
      message = invitationEmail({
        schoolName: school.name,
        logoUrl: school.logoUrl,
        role: 'parent',
        url: `${input.origin}/join?token=${invite.token}`,
        email,
        days: INVITE_DAYS,
      })
      await admin.from('invitations').update({ emailed_at: new Date().toISOString() }).eq('id', invite.id)
    }
    const sent = await sendEmail({ to: email, replyTo: school.contactEmail, ...message })
    return {
      ok: true,
      emailed: sent.sent,
      message: sent.sent
        ? `Approved. ${app.parent_name} has been emailed.`
        : 'Approved, but the email could not be sent. Send the invitation from Families.',
    }
  } catch {
    if (createdFamilyId) await admin.from('families').delete().eq('id', createdFamilyId)
    await release()
    return { ok: false, error: 'The application could not be approved. Nothing was changed. Try again.', status: 500 }
  }
}

/** Declines a pending application, deletes its photos, and optionally tells the parent. */
export async function rejectApplication(
  admin: SupabaseClient,
  input: { schoolId: string; applicationId: string; reviewerId: string; note: string | null; notify: boolean },
): Promise<Result> {
  const { data, error } = await admin
    .from('enrolment_applications')
    .update({
      status: 'rejected',
      review_note: input.note,
      reviewed_at: new Date().toISOString(),
      reviewed_by: input.reviewerId,
    })
    .eq('id', input.applicationId)
    .eq('school_id', input.schoolId)
    .eq('status', 'pending')
    .select(APPLICATION_COLUMNS)
    .maybeSingle()
  if (error) return { ok: false, error: 'The application could not be declined. Try again.', status: 500 }
  if (!data) return { ok: false, error: 'This application was already reviewed or no longer exists.', status: 409 }
  const app = data as unknown as ApplicationRow

  const photos = app.children.map((c) => c.photo_path).filter((p): p is string => !!p)
  if (photos.length) await admin.storage.from(PHOTO_BUCKET).remove(photos).catch(() => undefined)

  if (!input.notify) return { ok: true, emailed: false, message: 'Application declined.' }
  const school = await getSchoolProfile(admin, input.schoolId)
  const sent = await sendEmail({
    to: app.parent_email.toLowerCase(),
    replyTo: school.contactEmail,
    ...enrolmentUpdateEmail({
      kind: 'declined',
      schoolName: school.name,
      logoUrl: school.logoUrl,
      parentName: app.parent_name,
      childNames: app.children.map(childLabel),
      note: input.note,
    }),
  })
  return {
    ok: true,
    emailed: sent.sent,
    message: sent.sent
      ? `Declined. ${app.parent_name} has been emailed.`
      : 'Declined, but the email could not be sent.',
  }
}
