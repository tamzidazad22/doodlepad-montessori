import { Client } from '@upstash/qstash'

const qstash = new Client({ token: process.env.QSTASH_TOKEN })

export async function scheduleNewsletterTrigger(params: { origin: string; scheduledFor: string }) {
  try {
    const notBefore = Math.floor(new Date(params.scheduledFor).getTime() / 1000)
    const headers: Record<string, string> = {}
    if (process.env.CRON_SECRET) headers.Authorization = `Bearer ${process.env.CRON_SECRET}`

    await qstash.publish({
      url: `${params.origin}/api/cron/newsletters`,
      notBefore,
      headers,
    })
  } catch (error) {
    console.error('Unable to schedule newsletter trigger with QStash.', error)
  }
}
