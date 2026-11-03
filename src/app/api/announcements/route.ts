import { after, NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { parseAnnouncement } from '@/lib/announcements'
import { emailConfigured, sendEmail } from '@/lib/email'
import { announcementEmail } from '@/lib/email-templates'
import { getSchoolProfile } from '@/lib/school-profile'

const MAX_RECIPIENTS = 200
const SEND_GAP_MS = 600

/** Where email links point. Set NEXT_PUBLIC_SITE_URL in production; the request origin is the fallback. */
function siteOrigin(req: NextRequest) {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '') || req.nextUrl.origin
}

export async function GET() {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const { data, error } = await createAdminClient()
    .from('announcements')
    .select('*')
    .eq('school_id', access.schoolId)
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) return NextResponse.json({ error: 'Announcements could not be loaded.' }, { status: 503 })
  return NextResponse.json({ announcements: data || [] })
}

export async function POST(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const raw = await req.json().catch(() => null)
  const parsed = parseAnnouncement(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const admin = createAdminClient()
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
    admin.from('families').select('email').eq('school_id', access.schoolId).eq('status', 'active'),
    getSchoolProfile(admin, access.schoolId),
  ])
  const recipients = [...new Set((families || []).map((f) => String(f.email).toLowerCase()))].slice(0, MAX_RECIPIENTS)
  const message = announcementEmail({
    schoolName: school.name,
    logoUrl: school.logoUrl,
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
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  const parsed = parseAnnouncement(await req.json().catch(() => null), { partial: true })
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  if (Object.keys(parsed.value).length === 0)
    return NextResponse.json({ error: 'Nothing to change.' }, { status: 400 })

  const { data, error } = await createAdminClient()
    .from('announcements')
    .update(parsed.value)
    .eq('id', id)
    .eq('school_id', access.schoolId)
    .select()
    .maybeSingle()
  if (error) return NextResponse.json({ error: 'The announcement could not be saved.' }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Announcement not found.' }, { status: 404 })
  return NextResponse.json({ announcement: data })
}

export async function DELETE(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const { error } = await createAdminClient()
    .from('announcements')
    .delete()
    .eq('id', id)
    .eq('school_id', access.schoolId)
  if (error) return NextResponse.json({ error: 'The announcement could not be deleted.' }, { status: 500 })
  return NextResponse.json({ success: true })
}
