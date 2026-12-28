import { timingSafeEqual } from 'node:crypto'
import { Receiver } from '@upstash/qstash'
import { NextRequest, NextResponse } from 'next/server'
import { claimDueNewsletters, markClaimFailed, releaseStaleSending } from '@/lib/newsletter-schedule-server'
import { prepareClaimedDelivery } from '@/lib/newsletter-delivery-server'
import { siteOrigin } from '@/lib/site-origin'

// Emails newsletters whose scheduled time has come. QStash calls this route at the requested time. Sending
// is paced (about 0.6 s per family), so allow the function a long run.
export const maxDuration = 300

function hasValidBearerToken(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const given = Buffer.from(req.headers.get('authorization') ?? '')
  const wanted = Buffer.from(`Bearer ${secret}`)
  return given.length === wanted.length && timingSafeEqual(given, wanted)
}

async function authorized(req: NextRequest) {
  if (hasValidBearerToken(req)) return true

  const signature = req.headers.get('upstash-signature')
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY
  if (!signature || !currentSigningKey || !nextSigningKey) return false

  const receiver = new Receiver({ currentSigningKey, nextSigningKey })
  const url = `${siteOrigin(req.nextUrl.origin)}${req.nextUrl.pathname}${req.nextUrl.search}`
  try {
    return await receiver.verify({ signature, body: await req.text(), url })
  } catch {
    return false
  }
}

/**
 * Safe to run at any time, and to overlap with itself:
 * 1. releases 'sending' rows whose run died before anything was emailed (they go back to 'scheduled');
 * 2. claims each due newsletter with one guarded UPDATE (scheduled -> sending). Only the run that wins the
 *    update sends it; every other run, and a "Send now" click, matches no row and skips it;
 * 3. re-resolves the families at this moment, marks the newsletter sent, then emails them.
 * A failure records last_error and either puts the newsletter back for the next run (a few tries) or marks
 * it failed, which the operator sees in the app with a retry.
 */
export async function GET(req: NextRequest) {
  if (!(await authorized(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const origin = siteOrigin(req.nextUrl.origin)
  const released = await releaseStaleSending()
  const { claimed, available } = await claimDueNewsletters()
  if (!available) return NextResponse.json({ error: 'Scheduling is not set up yet.', sent: 0 }, { status: 503 })

  let sent = 0
  let failed = 0
  let emailFailures = 0
  for (const newsletter of claimed) {
    try {
      const prepared = await prepareClaimedDelivery({ newsletter, schoolName: '', origin })
      if (!prepared.ok) {
        await markClaimFailed({ id: newsletter.id, attempts: newsletter.send_attempts ?? 1, retryable: prepared.retryable, error: prepared.error })
        failed += 1
        continue
      }
      sent += 1
      emailFailures += await prepared.deliver()
    } catch {
      await markClaimFailed({ id: newsletter.id, attempts: newsletter.send_attempts ?? 1, retryable: true, error: 'Something went wrong while sending. Nothing further was sent.' })
      failed += 1
    }
  }
  return NextResponse.json({ claimed: claimed.length, sent, failed, emailFailures, released })
}

export const POST = GET
