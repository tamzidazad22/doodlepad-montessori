import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAnnouncer } from '@/lib/auth/operator'
import { emailConfigured, sendEmail } from '@/lib/email'
import { announcementEmail } from '@/lib/email-templates'
import { getSchoolProfile } from '@/lib/school-profile'
import { siteOrigin as siteOriginOf } from '@/lib/site-origin'
import { lastSentByFamily, MAX_SEND_BATCH, planFormSend, runFormSends, type SendLogRow } from '@/lib/form-send'

const SEND_GAP_MS = 550

type Admin = ReturnType<typeof createAdminClient>

async function loadForm(admin: Admin, formId: string, schoolId: string) {
  const { data, error } = await admin
    .from('forms')
    .select('id, title, status')
    .eq('id', formId)
    .eq('school_id', schoolId)
    .maybeSingle()
  return { form: data, error }
}

/** Send log for a form. `available` is false when the form_sends migration has not been applied. */
async function loadSendLog(admin: Admin, formId: string) {
  const { data, error } = await admin.from('form_sends').select('family_id, sent_at').eq('form_id', formId)
  if (error) return { available: false, rows: [] as SendLogRow[] }
  return { available: true, rows: (data || []) as SendLogRow[] }
}

/** Active families for the picker, with whether each has an email and when they were last sent this form. */
export async function GET(req: NextRequest) {
  const access = await requireAnnouncer()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })
  const formId = String(req.nextUrl.searchParams.get('formId') || '').trim()
  if (!formId) return NextResponse.json({ error: 'Choose a form to send.' }, { status: 400 })

  const admin = createAdminClient()
  const { form, error } = await loadForm(admin, formId, access.schoolId)
  if (error) return NextResponse.json({ error: 'The form could not be loaded.' }, { status: 503 })
  if (!form) return NextResponse.json({ error: 'Form not found.' }, { status: 404 })

  const { data: families, error: famError } = await admin
    .from('families')
    .select('id, name, email')
    .eq('school_id', access.schoolId)
    .eq('status', 'active')
    .order('name')
  if (famError) return NextResponse.json({ error: 'Families could not be loaded.' }, { status: 503 })

  const log = await loadSendLog(admin, form.id)
  const last = lastSentByFamily(log.rows)
  return NextResponse.json({
    trackingAvailable: log.available,
    families: (families || []).map((f) => ({
      id: f.id,
      name: f.name,
      hasEmail: Boolean(String(f.email || '').trim()),
      lastSentAt: last[f.id] ?? null,
    })),
  })
}

/**
 * First send of a published form: emails the chosen families (or all active families) a link to it.
 * Families already sent this form are skipped unless `force` is set. Families with no email, or every
 * family when email is not set up, get a portal announcement instead (posted once, on `notifyPortal`).
 * Callers send at most MAX_SEND_BATCH families per request and loop for larger selections.
 */
export async function POST(req: NextRequest) {
  const access = await requireAnnouncer()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const body = (await req.json().catch(() => null)) as {
    formId?: unknown
    familyIds?: unknown
    force?: unknown
    notifyPortal?: unknown
  } | null
  const formId = String(body?.formId || '').trim()
  if (!formId) return NextResponse.json({ error: 'Choose a form to send.' }, { status: 400 })
  const familyIds: string[] = Array.isArray(body?.familyIds) ? body.familyIds.map(String).filter(Boolean) : []
  if (familyIds.length === 0) return NextResponse.json({ error: 'Choose at least one family.' }, { status: 400 })
  if (familyIds.length > MAX_SEND_BATCH)
    return NextResponse.json({ error: `Send to ${MAX_SEND_BATCH} families or fewer at a time.` }, { status: 400 })

  const admin = createAdminClient()
  const { form, error: formError } = await loadForm(admin, formId, access.schoolId)
  if (formError) return NextResponse.json({ error: 'The form could not be loaded.' }, { status: 503 })
  if (!form) return NextResponse.json({ error: 'Form not found.' }, { status: 404 })
  if (form.status !== 'published')
    return NextResponse.json({ error: 'Publish the form before sending it to families.' }, { status: 400 })

  const { data: families, error: famError } = await admin
    .from('families')
    .select('id, name, email')
    .eq('school_id', access.schoolId)
    .eq('status', 'active')
  if (famError) return NextResponse.json({ error: 'Families could not be loaded.' }, { status: 503 })

  const log = await loadSendLog(admin, form.id)
  const sentIds = new Set(Object.keys(lastSentByFamily(log.rows)))
  const plan = planFormSend(families || [], familyIds, sentIds, body?.force === true)

  const configured = emailConfigured()
  const portalFamilies = configured ? plan.noEmail : [...plan.noEmail, ...plan.emailable]
  const school = await getSchoolProfile(admin, access.schoolId)
  const origin = siteOriginOf(req.nextUrl.origin)
  const subjectLine = `New form: ${form.title}`
  const message = `${school.name || 'Your school'} would like you to complete the “${form.title}” form. Please open Doodlepad and submit it when you have a moment. Thank you!`

  if (body?.notifyPortal === true && portalFamilies.length > 0) {
    const { error } = await admin
      .from('announcements')
      .insert({ school_id: access.schoolId, title: subjectLine, body: message, audience: 'parents', class_id: null })
    if (error) return NextResponse.json({ error: 'The notification could not be posted.' }, { status: 500 })
  }

  const email = announcementEmail({
    schoolName: school.name,
    logoUrl: school.logoUrl,
    title: subjectLine,
    body: message,
    url: `${origin}/forms`,
  })
  const { sent, failures } = configured
    ? await runFormSends(
        plan.emailable,
        async (f) => {
          const r = await sendEmail({ to: String(f.email), replyTo: school.contactEmail, ...email })
          return r.sent ? { sent: true } : { sent: false, message: r.message }
        },
        SEND_GAP_MS,
      )
    : { sent: [], failures: [] }

  // Record the send. A missing table (migration not applied) just means no tracking.
  const now = new Date().toISOString()
  const rows = [
    ...sent.map((f) => ({ channel: 'email', family_id: f.id, email: f.email })),
    ...portalFamilies.map((f) => ({ channel: 'portal', family_id: f.id, email: f.email || null })),
  ].map((r) => ({ ...r, school_id: access.schoolId, form_id: form.id, sent_by: access.user.id, sent_at: now }))
  if (rows.length > 0 && log.available) {
    const { error } = await admin.from('form_sends').insert(rows)
    if (error) console.error(`Form send ${form.id}: could not record sends.`, error.message)
  }

  return NextResponse.json({
    emailed: sent.length,
    portalOnly: portalFamilies.length,
    skippedCount: plan.skipped.length,
    failures,
    emailNote: configured ? undefined : 'Email is not set up yet, so families were notified in their portal only.',
    trackingAvailable: log.available,
  })
}
