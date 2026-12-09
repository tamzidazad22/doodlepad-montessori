import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { buildEoiApplicationRow, parseEoiInquiry } from '@/lib/enrolment'
import { findFormByToken, literalLike } from '@/lib/enrolment-server'

type Params = { params: Promise<{ token: string }> }

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

const FORM_PER_HOUR = 60
const EMAIL_PER_DAY = 3
const MAX_BODY_BYTES = 64 * 1024
const EOI_STATUSES = ['inquiry', 'offer_sent']

/**
 * Public endpoint: the lead (Expression of Interest) intake. A family leaves their details through
 * the school's shared link without an account. The submission is saved as a lightweight inquiry on
 * enrolment_applications for the admissions team to follow up. The proxy skips /api and RLS keeps
 * the tables private, so this writes with the service-role client after checking everything itself.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const { token } = await params
  if (Number(req.headers.get('content-length') || 0) > MAX_BODY_BYTES)
    return fail('Your inquiry is too large. Please shorten your notes.', 413)
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return fail('Invalid request.', 400)

  // Real people never see this field; bots fill it in. Pretend it worked so they move on.
  const { website } = body as Record<string, unknown>
  if (typeof website === 'string' && website.trim())
    return NextResponse.json({ ok: true })

  const admin = createAdminClient()
  let row
  try {
    row = await findFormByToken(admin, token)
  } catch {
    return fail('The form could not be loaded. Try again shortly.', 503)
  }
  if (!row) return fail('This enrollment link is not valid.', 404)

  const parsed = parseEoiInquiry(body)
  if ('error' in parsed) return fail(parsed.error, 400)
  const { inquiry } = parsed

  // Gentle throttles in place of a captcha: per form per hour, and per email per day.
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString()
  const [recent, sameEmail] = await Promise.all([
    admin
      .from('enrolment_applications')
      .select('id', { count: 'exact', head: true })
      .eq('form_id', row.id)
      .in('status', EOI_STATUSES)
      .gte('created_at', hourAgo),
    admin
      .from('enrolment_applications')
      .select('id', { count: 'exact', head: true })
      .eq('form_id', row.id)
      .in('status', EOI_STATUSES)
      .ilike('parent_email', literalLike(inquiry.email))
      .gte('created_at', dayAgo),
  ])
  if (recent.error || sameEmail.error) return fail('Your inquiry could not be saved. Try again.', 503)
  if ((recent.count ?? 0) >= FORM_PER_HOUR)
    return fail('The form is very busy right now. Try again in a little while.', 429)
  if ((sameEmail.count ?? 0) >= EMAIL_PER_DAY)
    return fail('You have already sent several inquiries today. The school will be in touch.', 429)

  const { error } = await admin.from('enrolment_applications').insert({
    id: randomUUID(),
    school_id: row.school_id,
    form_id: row.id,
    ...buildEoiApplicationRow(inquiry),
  })

  if (error) return fail('Your inquiry could not be saved. Please try again.', 500)
  return NextResponse.json({ ok: true })
}
