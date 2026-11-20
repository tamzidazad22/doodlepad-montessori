import { NextRequest, NextResponse } from 'next/server'
import { sendEmail } from '@/lib/email'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate(body: unknown): { error: string } | null {
  if (!body || typeof body !== 'object') return { error: 'Invalid request body.' }
  const { email, schoolName, lookingFor } = body as Record<string, unknown>
  if (!email || typeof email !== 'string' || !EMAIL_RE.test(email.trim()))
    return { error: 'A valid work email is required.' }
  if (!schoolName || typeof schoolName !== 'string' || schoolName.trim().length < 2)
    return { error: 'School name is required (at least 2 characters).' }
  if (!lookingFor || typeof lookingFor !== 'string' || lookingFor.trim().length < 2)
    return { error: 'Please tell us what you are looking for.' }
  return null
}

export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }) }

  const err = validate(body)
  if (err) return NextResponse.json(err, { status: 400 })

  const { email, schoolName, lookingFor } = body as { email: string; schoolName: string; lookingFor: string }
  const e = email.trim()
  const s = schoolName.trim()
  const l = lookingFor.trim()
  const ts = new Date().toUTCString()
  const ip = req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip') ?? 'unknown'
  const ua = req.headers.get('user-agent') ?? 'unknown'

  const html = `
<!DOCTYPE html>
<html>
<body style="font-family:sans-serif;color:#0f172a;max-width:560px;margin:auto;padding:32px 24px">
  <h2 style="font-size:20px;font-weight:800;letter-spacing:-.03em;margin:0 0 4px">New Demo Request</h2>
  <p style="color:#64748b;font-size:13px;margin:0 0 28px">Submitted via doodlepad.ai</p>
  <table style="width:100%;border-collapse:collapse">
    <tr><td style="padding:12px 0;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;width:140px;vertical-align:top">School name</td><td style="padding:12px 0;border-top:1px solid #e2e8f0;font-size:14px;font-weight:700">${s}</td></tr>
    <tr><td style="padding:12px 0;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;vertical-align:top">Contact email</td><td style="padding:12px 0;border-top:1px solid #e2e8f0;font-size:14px"><a href="mailto:${e}" style="color:#0e9e72">${e}</a></td></tr>
    <tr><td style="padding:12px 0;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;vertical-align:top">Looking for</td><td style="padding:12px 0;border-top:1px solid #e2e8f0;font-size:13px;line-height:1.6">${l.replace(/\n/g, '<br>')}</td></tr>
    <tr><td style="padding:12px 0;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;vertical-align:top">Submitted</td><td style="padding:12px 0;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b">${ts}</td></tr>
    <tr><td style="padding:12px 0;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;vertical-align:top">IP / UA</td><td style="padding:12px 0;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8">${ip} · ${ua}</td></tr>
  </table>
</body>
</html>`

  const text = `New Demo Request\n\nSchool name: ${s}\nContact email: ${e}\nLooking for:\n${l}\n\nSubmitted: ${ts}\nIP: ${ip}\nUA: ${ua}`

  const result = await sendEmail({
    to: 'tamzid@doodlepad.ai',
    subject: `New Demo Request: ${s} (${e})`,
    replyTo: e,
    html,
    text,
  })

  if (!result.sent) {
    console.log(`[demo-request] Lead captured (email service unconfigured): ${e} / ${s}`)
    return NextResponse.json({ ok: true, message: 'Request received' })
  }

  return NextResponse.json({ ok: true })
}
