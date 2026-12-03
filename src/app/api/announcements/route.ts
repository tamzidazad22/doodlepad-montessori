import { after, NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAnnouncer } from '@/lib/auth/operator'
import { parseAnnouncement, teacherFilter } from '@/lib/announcements'
import { emailConfigured, sendEmail } from '@/lib/email'
import { announcementEmail } from '@/lib/email-templates'
import { getSchoolProfile } from '@/lib/school-profile'
import { siteOrigin as siteOriginOf } from '@/lib/site-origin'

const MAX_RECIPIENTS = 200
const SEND_GAP_MS = 600

const siteOrigin = (req: NextRequest) => siteOriginOf(req.nextUrl.origin)

const allFamilies = (admin: SupabaseClient, schoolId: string) =>
  admin.from('families').select('email').eq('school_id', schoolId).eq('status', 'active')

/** The active families of the active children in a class. */
async function classFamilies(admin: SupabaseClient, schoolId: string, studentIds: string[]) {
  if (!studentIds.length) return { data: [] as { email: string }[] }
  const { data: kids } = await admin
    .from('students')
    .select('family_id')
    .eq('school_id', schoolId)
    .eq('status', 'active')
    .in('id', studentIds)
  const familyIds = [...new Set((kids ?? []).map((k) => k.family_id as string | null).filter(Boolean))] as string[]
  if (!familyIds.length) return { data: [] as { email: string }[] }
  return admin.from('families').select('email').eq('school_id', schoolId).eq('status', 'active').in('id', familyIds)
}

export async function GET() {
  const access = await requireAnnouncer()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  let query = createAdminClient().from('announcements').select('*').eq('school_id', access.schoolId)
  // A teacher sees announcements for everyone and those for their own classes.
  if (access.classIds) query = query.or(teacherFilter(access.classIds))
  const { data, error } = await query
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) return NextResponse.json({ error: 'Announcements could not be loaded.' }, { status: 503 })
  return NextResponse.json({ announcements: data || [] })
}

export async function POST(req: NextRequest) {
  const access = await requireAnnouncer()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const raw = await req.json().catch(() => null)
  const parsed = parseAnnouncement(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const targetClassIds = parsed.value.class_ids && parsed.value.class_ids.length > 0
    ? parsed.value.class_ids
    : (parsed.value.class_id ? [parsed.value.class_id] : [])

  // Teachers post only to one of their own classes, never to the whole school.
  if (access.classIds) {
    if (!targetClassIds.length || targetClassIds.some((cid) => !access.classIds!.includes(cid))) {
      return NextResponse.json({ error: 'Choose one of your own classes.' }, { status: 403 })
    }
  }

  const admin = createAdminClient()
  let foundClasses: { id: string; name: string; student_ids: string[] }[] = []
  if (targetClassIds.length > 0) {
    const { data: found } = await admin
      .from('school_classes')
      .select('id,name,student_ids')
      .eq('school_id', access.schoolId)
      .eq('archived', false)
      .in('id', targetClassIds)
    if (!found || found.length !== targetClassIds.length) {
      return NextResponse.json({ error: 'Choose classes from your school.' }, { status: 400 })
    }
    foundClasses = found.map((c) => ({
      id: c.id as string,
      name: c.name as string,
      student_ids: (c.student_ids as string[]) ?? [],
    }))
  }

  const { class_ids: _ignored, ...basePayload } = parsed.value
  let primaryAnnouncement: unknown = null

  if (targetClassIds.length > 1) {
    const rows = targetClassIds.map((cid) => ({
      ...basePayload,
      class_id: cid,
      school_id: access.schoolId,
    }))
    const { data: inserted, error } = await admin
      .from('announcements')
      .insert(rows)
      .select()
    if (error || !inserted?.length) {
      return NextResponse.json({ error: 'The announcements could not be saved.' }, { status: 500 })
    }
    primaryAnnouncement = inserted[0]
  } else {
    const row = {
      ...basePayload,
      class_id: targetClassIds[0] ?? null,
      school_id: access.schoolId,
    }
    const { data, error } = await admin
      .from('announcements')
      .insert(row)
      .select()
      .single()
    if (error || !data) {
      return NextResponse.json({ error: 'The announcement could not be saved.' }, { status: 500 })
    }
    primaryAnnouncement = data
  }

  // Optional email copy. Only for announcements parents or staff can see; students have no email.
  const wantsEmail = (raw as { notify?: unknown }).notify === true && parsed.value.audience !== 'students'
  if (!wantsEmail) return NextResponse.json({ announcement: primaryAnnouncement })
  if (!emailConfigured()) {
    return NextResponse.json({
      announcement: primaryAnnouncement,
      emailed: 0,
      emailNote: 'Email is not set up yet, so notification emails were not sent.',
    })
  }

  const school = await getSchoolProfile(admin, access.schoolId)
  let recipientEmails: string[] = []
  let classNameForEmail: string | undefined = undefined

  if (parsed.value.audience === 'staff') {
    const { data: staff } = await admin
      .from('staff_members')
      .select('email')
      .eq('school_id', access.schoolId)
      .eq('status', 'active')
    recipientEmails = (staff || []).map((s) => String(s.email).toLowerCase()).filter(Boolean)
  } else {
    if (targetClassIds.length > 0) {
      const allStudentIds = [...new Set(foundClasses.flatMap((c) => c.student_ids))]
      const { data: families } = await classFamilies(admin, access.schoolId, allStudentIds)
      recipientEmails = (families || []).map((f) => String(f.email).toLowerCase()).filter(Boolean)
      classNameForEmail = foundClasses.map((c) => c.name).join(', ')
    } else {
      const { data: families } = await allFamilies(admin, access.schoolId)
      recipientEmails = (families || []).map((f) => String(f.email).toLowerCase()).filter(Boolean)
    }
  }

  const recipients = [...new Set(recipientEmails)].slice(0, MAX_RECIPIENTS)
  const message = announcementEmail({
    schoolName: school.name,
    logoUrl: school.logoUrl,
    className: classNameForEmail,
    title: parsed.value.title ?? '',
    body: parsed.value.body ?? '',
    url: parsed.value.audience === 'staff' ? `${siteOrigin(req)}/parents?tab=announcements` : `${siteOrigin(req)}/parents`,
  })

  // Sent after the response, a little apart, to stay under the email service's rate limit.
  after(async () => {
    let failed = 0
    for (const to of recipients) {
      const result = await sendEmail({ to, replyTo: school.contactEmail, ...message })
      if (!result.sent) failed += 1
      await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS))
    }
    if (failed) console.error(`Announcement emails: ${failed} of ${recipients.length} emails failed.`)
  })

  return NextResponse.json({ announcement: primaryAnnouncement, emailed: recipients.length })
}

/** Edit an announcement, pin or unpin it, or set or clear its end date. */
export async function PATCH(req: NextRequest) {
  const access = await requireAnnouncer()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  const parsed = parseAnnouncement(await req.json().catch(() => null), { partial: true })
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  if (Object.keys(parsed.value).length === 0)
    return NextResponse.json({ error: 'Nothing to change.' }, { status: 400 })

  const { class_ids: _ignored, ...patchValue } = parsed.value
  // A teacher can change only announcements for their own classes.
  let update = createAdminClient()
    .from('announcements')
    .update(patchValue)
    .eq('id', id)
    .eq('school_id', access.schoolId)
  if (access.classIds) update = update.in('class_id', access.classIds)
  const { data, error } = await update.select().maybeSingle()
  if (error) return NextResponse.json({ error: 'The announcement could not be saved.' }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Announcement not found.' }, { status: 404 })
  return NextResponse.json({ announcement: data })
}

export async function DELETE(req: NextRequest) {
  const access = await requireAnnouncer()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  let remove = createAdminClient()
    .from('announcements')
    .delete()
    .eq('id', id)
    .eq('school_id', access.schoolId)
  if (access.classIds) remove = remove.in('class_id', access.classIds)
  const { error } = await remove
  if (error) return NextResponse.json({ error: 'The announcement could not be deleted.' }, { status: 500 })
  return NextResponse.json({ success: true })
}
