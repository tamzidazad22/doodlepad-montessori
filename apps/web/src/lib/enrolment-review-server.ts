import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  describeExistingFamily,
  type ApplicationRow,
  type ChildApplication,
} from '@/lib/enrolment'
import { admissionInvoiceRow, planAdmissions } from '@/lib/admission'
import { getOrCreateForm, literalLike, PHOTO_BUCKET } from '@/lib/enrolment-server'
import { toGrade } from '@/lib/grades-server'
import { emailInvoices } from '@/lib/invoice-mail-server'
import { schoolToday } from '@/lib/recurring-billing'
import { DEFAULT_CURRENCY, DEFAULT_TIME_ZONE, isValidTimeZone } from '@/lib/school-settings'
import { sendEmail } from '@/lib/email'
import { enrolmentUpdateEmail, invitationEmail } from '@/lib/email-templates'
import { getOrCreateInvite, INVITE_DAYS } from '@/lib/invitations'
import { draftFirstInvoice } from '@/lib/recurring-billing-server'
import { getSchoolProfile } from '@/lib/school-profile'
import { getSchoolEnrolmentSettings } from '@/lib/enrolment-settings-server'
import { getInMemoryCustomAnswers } from '@/lib/enrolment-custom-questions'
import { executePostAdmissionOnboarding } from '@/lib/post-admission'

const APPLICATION_COLUMNS =
  'id,status,parent_name,parent_email,parent_phone,home_address,work_address,second_guardian,payment_method,payment_split,payment_split_notes,details,children,acknowledgements,review_note,reviewed_at,family_id,created_at'
const APPLICATION_COLUMNS_WITH_CUSTOM = `${APPLICATION_COLUMNS},custom_answers`

export type ApplicationView = ApplicationRow & {
  /** Notes about families already at the school that share this email. */
  notes: string[]
  /** Temporary links to each child's photo, in the same order as `children`. */
  photoUrls: (string | null)[]
}

/** The school's applications, newest first, each with notes about matching families and photo links. */
export async function listApplications(admin: SupabaseClient, schoolId: string) {
  let queryData: any[] | null = null
  let queryError: any = null

  const initial = await admin
    .from('enrolment_applications')
    .select(APPLICATION_COLUMNS_WITH_CUSTOM)
    .eq('school_id', schoolId)
    .order('created_at', { ascending: false })
    .limit(300)

  if (initial.error && (initial.error.code === '42703' || initial.error.code === 'PGRST204')) {
    const fallback = await admin
      .from('enrolment_applications')
      .select(APPLICATION_COLUMNS)
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false })
      .limit(300)
    queryData = fallback.data
    queryError = fallback.error
  } else {
    queryData = initial.data
    queryError = initial.error
  }

  if (queryError) throw new Error('Applications could not be loaded.')
  const rows = (queryData ?? []) as unknown as ApplicationRow[]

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
      custom_answers: r.custom_answers || getInMemoryCustomAnswers(r.id),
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
  input: {
    schoolId: string
    applicationId: string
    reviewerId: string
    origin: string
    /** The grade chosen for each child, in the order of the application. */
    gradeIds?: unknown
  },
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
  let addedIds: string[] = []
  let invoiceIds: string[] = []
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

    // Children already in the family are not added twice, and each new one needs a grade.
    const key = (f: string, l: string, d: string | null) => `${f}|${l}|${d ?? ''}`.toLowerCase()
    let have = new Set<string>()
    if (family) {
      const { data: existing, error: existingError } = await admin
        .from('students')
        .select('first_name,last_name,date_of_birth')
        .eq('family_id', family.id)
      if (existingError) throw new Error('students')
      have = new Set(
        (existing ?? []).map((s) => key(s.first_name as string, s.last_name as string, s.date_of_birth as string | null)),
      )
    }
    const newIndexes = app.children
      .map((c, i) => (have.has(key(c.first_name, c.last_name, c.date_of_birth)) ? -1 : i))
      .filter((i) => i >= 0)
    // Grades are optional until the school sets them up; a missing table counts as none.
    const { data: gradeRows, error: gradeError } = await admin
      .from('school_grades')
      .select('id,name,sort_order,admission_fee,archived')
      .eq('school_id', input.schoolId)
      .eq('archived', false)
    if (gradeError && !['42P01', 'PGRST205'].includes(gradeError.code ?? '')) throw new Error('grades')
    const planned = planAdmissions(newIndexes, input.gradeIds, (gradeRows ?? []).map(toGrade))
    if (!planned.ok) {
      await release()
      return { ok: false, error: planned.error, status: 400 }
    }
    const plans = planned.plans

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

    if (plans.length) {
      const now = new Date().toISOString()
      const { data: added, error } = await admin
        .from('students')
        .insert(
          plans.map((plan) => {
            const c = app.children[plan.index]
            return {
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
              // Grade and admission columns only exist once the admission migration has run, and
              // are only written when the school has set up grades.
              ...(plan.gradeId
                ? {
                    grade_id: plan.gradeId,
                    grade_level: plan.gradeName,
                    admission_status: plan.status,
                    admitted_at: plan.status === 'admitted' ? now : null,
                  }
                : {}),
            }
          }),
        )
        .select('id')
      if (error || !added) throw new Error('students')
      addedIds = added.map((r) => r.id as string)

      // One admission invoice for each child whose grade has a fee.
      const owing = plans.flatMap((plan, i) => (plan.fee == null ? [] : [{ plan, id: addedIds[i] }]))
      if (owing.length) {
        const { data: profile } = await admin
          .from('schools')
          .select('currency,time_zone')
          .eq('id', input.schoolId)
          .maybeSingle()
        const zone = isValidTimeZone(profile?.time_zone) ? profile.time_zone : DEFAULT_TIME_ZONE
        const today = schoolToday(zone)
        const { data: made, error: invoiceError } = await admin
          .from('invoices')
          .insert(
            owing.map(({ plan, id }) => {
              const c = app.children[plan.index]
              return admissionInvoiceRow({
                schoolId: input.schoolId,
                familyId: family!.id,
                studentId: id,
                parentEmail: email,
                childName: `${c.first_name} ${c.last_name}`,
                fee: plan.fee as number,
                currency: String(profile?.currency || DEFAULT_CURRENCY),
                today,
              })
            }),
          )
          .select('id')
        if (invoiceError || !made) throw new Error('invoices')
        invoiceIds = made.map((r) => r.id as string)
      }
    }

    await admin.from('enrolment_applications').update({ family_id: family.id }).eq('id', app.id)
    // Tuition starts for children who are admitted; the others begin when their fee is paid.
    if (createdFamilyId || plans.some((p) => p.status === 'admitted'))
      await draftFirstInvoice(admin, input.schoolId, family.id).catch(() => 0)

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
    // A family that can already sign in gets the fee invoice by email too. A new family sees it
    // in Billing once they have joined.
    if (family.user_id && invoiceIds.length)
      await emailInvoices(admin, input.schoolId, invoiceIds, 'new', input.origin).catch(() => null)

    // Auto-provision onboarding packet if enabled in school enrollment settings
    try {
      const settings = await getSchoolEnrolmentSettings(admin, input.schoolId)
      if (settings.auto_assign_packet_on_approval) {
        const applicantName = names.join(', ') || app.parent_name
        await executePostAdmissionOnboarding(admin, {
          schoolId: input.schoolId,
          applicantName,
          familyName: app.parent_name,
          parentEmail: email,
          gradeLabel: plans[0]?.gradeName || undefined,
          actorId: input.reviewerId,
          templateIds: settings.auto_packet_templates,
        }).catch(() => null)
      }
    } catch {
      // Non-blocking: onboarding failure does not revert admission
    }

    return {
      ok: true,
      emailed: sent.sent,
      message: sent.sent
        ? `Approved. ${app.parent_name} has been emailed.`
        : 'Approved, but the email could not be sent. Send the invitation from Families.',
    }
  } catch {
    // Undo what this attempt added, so approving again starts clean instead of finding children
    // who are waiting on a fee that was never invoiced.
    if (invoiceIds.length) await admin.from('invoices').delete().in('id', invoiceIds)
    if (addedIds.length) await admin.from('students').delete().in('id', addedIds)
    if (createdFamilyId) await admin.from('families').delete().eq('id', createdFamilyId)
    await release()
    return { ok: false, error: 'The application could not be approved. Nothing was changed. Try again.', status: 500 }
  }
}

/**
 * Invites the parent behind an open inquiry (an EOI lead) to create an account and complete the
 * full enrollment packet. Finds or creates a minimal family, sends the parent invitation, and
 * records the offer as sent once the email service accepts it.
 */
export async function sendEnrollmentOffer(
  admin: SupabaseClient,
  input: {
    schoolId: string
    applicationId: string
    reviewerId: string
    origin: string
  },
): Promise<
  | { ok: true; emailed: true; status: 'offer_sent'; reviewedAt: string | null; message: string }
  | { ok: false; error: string; status: number }
> {
  const { data: row, error: loadError } = await admin
    .from('enrolment_applications')
    .select('id,status,parent_name,parent_email,parent_phone,reviewed_at')
    .eq('id', input.applicationId)
    .eq('school_id', input.schoolId)
    .maybeSingle()
  if (loadError) return { ok: false, error: 'The enrollment offer could not be sent. Try again.', status: 500 }
  if (!row) return { ok: false, error: 'This inquiry no longer exists.', status: 404 }
  const email = (row.parent_email as string).toLowerCase()
  const result = (reviewedAt: string | null) => ({
    ok: true as const,
    emailed: true as const,
    status: 'offer_sent' as const,
    reviewedAt,
    message: `Enrollment offer sent to ${email}.`,
  })
  if (row.status === 'offer_sent') return result(row.reviewed_at)
  if (row.status !== 'inquiry') return { ok: false, error: 'This is not an open inquiry.', status: 409 }

  try {
    const form = await getOrCreateForm(admin, input.schoolId)
    if (!form.is_open) {
      return {
        ok: false,
        error: 'Start accepting applications in Form settings, then send the enrollment offer.',
        status: 409,
      }
    }

    const findFamily = () => admin
      .from('families')
      .select('id,status')
      .eq('school_id', input.schoolId)
      .ilike('email', literalLike(email))
      .maybeSingle()
    const found = await findFamily()
    if (found.error) throw new Error('lookup')

    let family = found.data
    if (!family) {
      const { data: made, error } = await admin
        .from('families')
        .insert({
          school_id: input.schoolId,
          name: row.parent_name,
          email,
          phone: row.parent_phone,
        })
        .select('id,status')
        .single()
      if (error?.code === '23505') {
        const existing = await findFamily()
        if (existing.error) throw new Error('lookup')
        family = existing.data
      } else if (error) {
        throw new Error('family')
      } else {
        family = made
      }
    }
    if (!family) throw new Error('family')
    if (family.status !== 'active') {
      return {
        ok: false,
        error: 'This parent’s family is archived. Reactivate it under Families, then send the offer.',
        status: 409,
      }
    }
    const familyId = family.id as string

    const invite = await getOrCreateInvite(admin, {
      schoolId: input.schoolId,
      role: 'parent',
      email,
      familyId,
      createdBy: input.reviewerId,
    })

    const school = await getSchoolProfile(admin, input.schoolId)
    const message = invitationEmail({
      schoolName: school.name,
      role: 'parent',
      url: `${input.origin}/join?token=${invite.token}`,
      email,
      days: INVITE_DAYS,
      logoUrl: school.logoUrl,
      enrollmentUrl: `${input.origin}/enrol/${form.token}`,
    })
    const sent = await sendEmail({
      to: email,
      replyTo: school.contactEmail,
      idempotencyKey: `enrollment-offer/${input.applicationId}`,
      ...message,
    })
    if (!sent.sent) return { ok: false, error: sent.message, status: 503 }

    const reviewedAt = new Date().toISOString()
    const { data: recorded, error: recordError } = await admin
      .from('enrolment_applications')
      .update({
        status: 'offer_sent',
        reviewed_at: reviewedAt,
        reviewed_by: input.reviewerId,
        family_id: familyId,
      })
      .eq('id', row.id)
      .eq('school_id', input.schoolId)
      .eq('status', 'inquiry')
      .select('reviewed_at')
      .maybeSingle()
    if (recordError) throw new Error('record')

    if (!recorded) {
      const current = await admin
        .from('enrolment_applications')
        .select('status,reviewed_at')
        .eq('id', row.id)
        .eq('school_id', input.schoolId)
        .maybeSingle()
      if (current.data?.status === 'offer_sent') return result(current.data.reviewed_at)
      throw new Error('record')
    }

    await admin.from('invitations').update({ emailed_at: reviewedAt }).eq('id', invite.id)
    return result(reviewedAt)
  } catch {
    return { ok: false, error: 'The enrollment offer could not be sent. Try again.', status: 500 }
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
