// Pure helpers for emailing a published form to families. Kept free of I/O so the send loop can be
// tested with a fake mailer.

export type SendFamily = { id: string; name: string | null; email: string | null }
export type SendLogRow = { family_id: string | null; sent_at: string }
export type SendFailure = { familyId: string; name: string; reason: string }
export type MailOutcome = { sent: true } | { sent: false; message: string }

export const MAX_SEND_BATCH = 25

/** Split the chosen families into those we can email, those with no email, and those already sent this form. */
export function planFormSend(
  families: SendFamily[],
  chosenIds: string[] | 'all',
  alreadySentIds: Set<string>,
  force: boolean,
) {
  const chosen = chosenIds === 'all' ? families : families.filter((f) => chosenIds.includes(f.id))
  const emailable: SendFamily[] = []
  const noEmail: SendFamily[] = []
  const skipped: SendFamily[] = []
  const seen = new Set<string>()
  for (const f of chosen) {
    const email = String(f.email || '').trim().toLowerCase()
    if (!force && alreadySentIds.has(f.id)) {
      skipped.push(f)
    } else if (!email) {
      noEmail.push(f)
    } else if (!seen.has(email)) {
      seen.add(email)
      emailable.push({ ...f, email })
    }
  }
  return { emailable, noEmail, skipped }
}

/** Latest send time per family from the send log. */
export function lastSentByFamily(rows: SendLogRow[]) {
  const out: Record<string, string> = {}
  for (const r of rows) {
    if (r.family_id && (!out[r.family_id] || r.sent_at > out[r.family_id])) out[r.family_id] = r.sent_at
  }
  return out
}

/** Email each family in turn. A failure for one family never stops the rest. */
export async function runFormSends(
  recipients: SendFamily[],
  send: (family: SendFamily) => Promise<MailOutcome>,
  gapMs = 0,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
) {
  const sent: SendFamily[] = []
  const failures: SendFailure[] = []
  for (let i = 0; i < recipients.length; i++) {
    const family = recipients[i]
    let outcome: MailOutcome
    try {
      outcome = await send(family)
    } catch {
      outcome = { sent: false, message: 'The email could not be sent.' }
    }
    if (outcome.sent) sent.push(family)
    else failures.push({ familyId: family.id, name: family.name || String(family.email), reason: outcome.message })
    if (gapMs && i < recipients.length - 1) await sleep(gapMs)
  }
  return { sent, failures }
}
