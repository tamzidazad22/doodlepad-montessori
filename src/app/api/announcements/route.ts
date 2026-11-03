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
  // Teachers post only to one of their own classes, never to the whole school.
  if (access.classIds && (!parsed.value.class_id || !access.classIds.includes(parsed.value.class_id)))
    return NextResponse.json({ error: 'Choose one of your own classes.' }, { status: 403 })

  const admin = createAdminClient()
  // A class announcement needs a current class at this school, and goes only to its families.
  let schoolClass: { name: string; student_ids: string[] } | null = null
  if (parsed.value.class_id) {
    const { data: found } = await admin
      .from('school_classes')
      .select('name,student_ids')
      .eq('id', parsed.value.class_id)
      .eq('school_id', access.schoolId)
      .eq('archived', false)
      .maybeSingle()
    if (!found) return NextResponse.json({ error: 'Choose a class from your school.' }, { status: 400 })
    schoolClass = { name: found.name as string, student_ids: (found.student_ids as string[]) ?? [] }
  }
  const { data, error } = await admin
    .from('announcements')
    .insert({ ...parsed.value, school_id: access.schoolId })
    .select()
    .single()
  if (error) return NextResponse.json({ error: 'The announcement could not be saved.' }, { status: 500 })

  // Optional email copy. Only for announcements parents can see; students have no email.
  const wantsEmail = (raw as { notify?: unknown }).notify === true && parsed.value.audience !== 'students'
  if (!wantsEmail) return NextResponse.json({ announcement: data })
  if (!emailConfigured()) return NextResponse.json({ announcement: data, emailed: 0, emailNote: 'Email is not set up yet, so families were not emailed.' })

  const [{ data: families }, school] = await Promise.all([
    schoolClass ? classFamilies(admin, access.schoolId, schoolClass.student_ids) : allFamilies(admin, access.schoolId),
    getSchoolProfile(admin, access.schoolId),
  ])
  const recipients = [...new Set((families || []).map((f) => String(f.email).toLowerCase()))].slice(0, MAX_RECIPIENTS)
  const message = announcementEmail({
    schoolName: school.name,
    logoUrl: school.logoUrl,
    className: schoolClass?.name,
    title: parsed.value.title ?? '',
    body: parsed.value.body ?? '',
    url: `${siteOrigin(req)}/parents`,
  })
  // Sent after the response, a little apart, to stay under the email service's rate limit.
  after(async () => {
    let failed = 0
    for (const to of recipients) {
      const result = await sendEmail({ to, replyTo: school.contactEmail, ...message })
      if (!result.sent) failed += 1
      await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS))
    }
    if (failed) console.error(`Announcement ${data.id}: ${failed} of ${recipients.length} emails failed.`)
  })
  return NextResponse.json({ announcement: data, emailed: recipients.length })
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

  // A teacher can change only announcements for their own classes.
  let update = createAdminClient()
    .from('announcements')
    .update(parsed.value)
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
