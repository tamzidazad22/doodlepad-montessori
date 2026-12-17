import { escapeHtml } from '@/lib/email-templates'
import { renderRichContentToEmailHtml } from '@/lib/rich-content'
import { renderNewsletterText, type NewsletterSection } from '@/lib/newsletter'
import { formatRange } from '@/lib/week-calendar'

// Family newsletter email (NL-2). Lives beside email-templates.ts rather than inside it because it needs
// the newsletter text renderer, and email-templates.ts must stay free of imports so the many tests that
// load it on its own keep working. Pure: no server-only, no network. Every user string is escaped; the
// only remote image is the school logo.

export function newsletterEmail(input: {
  schoolName: string
  title: string
  sections: readonly NewsletterSection[]
  url: string
  logoUrl?: string | null
  /** Set when the newsletter is for one class. */
  className?: string
  dateRange?: { from: string; to: string } | null
}) {
  const school = input.schoolName.trim() || 'Your school'
  const subject = `${school}: ${input.title}`
  const range = input.dateRange ? formatRange(input.dateRange.from, input.dateRange.to) : ''
  const plain = renderNewsletterText({
    title: input.title,
    date_from: input.dateRange?.from,
    date_to: input.dateRange?.to,
    sections: input.sections,
  })
  const text = [
    input.className ? `${school} newsletter for ${input.className}` : `${school} newsletter`,
    '',
    plain.trimEnd(),
    '',
    `Read it on Doodlepad: ${input.url}`,
  ].join('\n')

  const logo = input.logoUrl
    ? `<p style="margin:0 0 16px"><img src="${escapeHtml(input.logoUrl)}" alt="${escapeHtml(school)}" height="40" style="display:block;height:40px;width:auto;max-width:200px"></p>`
    : ''
  const blocks = input.sections
    .filter((s) => s.heading.trim() || s.body.trim() || s.imageUrl || (s.kind === 'cta' && s.button_text?.trim() && s.button_url?.trim()))
    .map((s) => {
      // Email clients block inline data images, so only hosted https photos are embedded here.
      const photo = s.imageUrl?.startsWith('https://')
        ? `<img src="${escapeHtml(s.imageUrl)}" alt="${escapeHtml(s.imageCaption ?? '')}" width="496" style="display:block;width:100%;height:auto;border-radius:12px;margin:0 0 8px">${
            s.imageCaption ? `<p style="margin:0 0 12px;font-size:13px;color:#64748b">${escapeHtml(s.imageCaption)}</p>` : ''
          }`
        : ''
      const heading = s.heading.trim()
        ? `<h2 style="margin:0 0 8px;font-size:16px;line-height:24px;color:#0b1f3a">${escapeHtml(s.heading.trim())}</h2>`
        : ''
      const body = s.body.trim()
        ? `<div style="margin:0">${renderRichContentToEmailHtml(s.body.trim())}</div>`
        : ''
      const rawUrl = s.button_url?.trim() ?? ''
      const rawLabel = s.button_text?.trim() ?? ''
      const safeHref = /^(https?:\/\/\S+|\/\S*)$/i.test(rawUrl) ? rawUrl : ''
      const cta =
        s.kind === 'cta' && rawLabel && safeHref
          ? `<p style="margin:14px 0 0"><a href="${escapeHtml(safeHref)}" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:10px">${escapeHtml(rawLabel)}</a></p>`
          : ''
      return `<div style="margin:0 0 24px">${heading}${photo}${body}${cta}</div>`
    })
    .join('\n')
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#fbfaf7;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px">
<tr><td style="padding:32px">
${logo}<p style="margin:0 0 4px;font-size:13px;color:#64748b">${escapeHtml(school)}${input.className ? ` · ${escapeHtml(input.className)}` : ''}${range ? ` · ${escapeHtml(range)}` : ''}</p>
<h1 style="margin:0 0 24px;font-size:22px;line-height:30px;color:#0b1f3a">${escapeHtml(input.title)}</h1>
${blocks}
<p style="margin:0"><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#0b1f3a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px">Read on Doodlepad</a></p>
</td></tr></table>
</td></tr></table>
</body></html>`
  return { subject, html, text }
}
