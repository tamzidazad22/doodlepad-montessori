import { after, NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAnnouncer } from '@/lib/auth/operator'
import { emailConfigured, sendEmail } from '@/lib/email'
import { announcementEmail } from '@/lib/email-templates'
import { getSchoolProfile } from '@/lib/school-profile'
import { siteOrigin as siteOriginOf } from '@/lib/site-origin'

const MAX_RECIPIENTS = 200
const SEND_GAP_MS = 600

/**
 * One-click reminder for a published form: finds the active families in the school who have not yet
 * submitted a response, posts a school reminder announcement, and (when email is configured) emails
 * each of them a nudge. With no email set up it still succeeds, so local/demo works end to end.
 */
export async function POST(req: NextRequest) {
  const access = await requireAnnouncer()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const body = await req.json().catch(() => null)
  const formId = String((body as { formId?: unknown })?.formId || '').trim()
  if (!formId) return NextResponse.json({ error: 'Choose a form to send a reminder for.' }, { status: 400 })

  const admin = createAdminClient()

  // The form must belong to this school and be published before families can be reminded.
  const { data: form, error: formError } = await admin
    .from('forms')
    .select('id, title, school_id, status')
    .eq('id', formId)
    .eq('school_id', access.schoolId)
    .maybeSingle()
  if (formError) return NextResponse.json({ error: 'The form could not be loaded.' }, { status: 503 })
  if (!form) return NextResponse.json({ error: 'Form not found.' }, { status: 404 })
  if (form.status !== 'published')
    return NextResponse.json({ error: 'Publish the form before sending reminders.' }, { status: 400 })

  const [familiesRes, responsesRes] = await Promise.all([
    admin.from('families').select('name,email').eq('school_id', access.schoolId).eq('status', 'active'),
    admin.from('form_responses').select('parent_email').eq('form_id', form.id),
  ])
  if (familiesRes.error) return NextResponse.json({ error: 'Families could not be loaded.' }, { status: 503 })

  const answered = new Set(
    (responsesRes.data || [])
      .map((r) => String(r.parent_email || '').toLowerCase())
      .filter(Boolean),
  )
  const pending = (familiesRes.data || []).filter(
    (f) => f.email && !answered.has(String(f.email).toLowerCase()),
  )
  const familyNames = pending.map((f) => f.name).filter(Boolean) as string[]

  if (pending.length === 0) {
    return NextResponse.json({ remindedCount: 0, familyNames: [], note: 'Every family has already responded.' })
  }

  const title = `Reminder: ${form.title}`
  const message = `This is a friendly reminder to complete the “${form.title}” form. Please open Doodlepad and submit it when you have a moment. Thank you!`

  // Post a school reminder announcement so families see it in their portal even without email.
  const { error: announceError } = await admin
    .from('announcements')
    .insert({
      school_id: access.schoolId,
      title,
      body: message,
      audience: 'parents',
      class_id: null,
    })
  if (announceError)
    return NextResponse.json({ error: 'The reminder could not be posted.' }, { status: 500 })

  // Optional email copy. Succeed cleanly (reminder is still posted) when email is not configured.
  if (!emailConfigured()) {
    return NextResponse.json({
      remindedCount: pending.length,
      familyNames,
      emailed: 0,
      emailNote: 'Email is not set up yet, so families were reminded in their portal only.',
    })
  }

  const school = await getSchoolProfile(admin, access.schoolId)
  const origin = siteOriginOf(req.nextUrl.origin)
  const recipients = [...new Set(pending.map((f) => String(f.email).toLowerCase()))].slice(0, MAX_RECIPIENTS)
  const email = announcementEmail({
    schoolName: school.name,
    logoUrl: school.logoUrl,
    title,
    body: message,
    url: `${origin}/forms`,
  })
  after(async () => {
    let failed = 0
    for (const to of recipients) {
      const result = await sendEmail({ to, replyTo: school.contactEmail, ...email })
      if (!result.sent) failed += 1
      await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS))
    }
    if (failed) console.error(`Form reminder ${form.id}: ${failed} of ${recipients.length} emails failed.`)
  })

  return NextResponse.json({ remindedCount: pending.length, familyNames, emailed: recipients.length })
}
