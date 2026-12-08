// Plain, brand-consistent email bodies. Kept free of server-only imports so tests can load them.

import { renderRichContentToEmailHtml } from '@/lib/rich-content'

export const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const ROLE_COPY = {
  teacher_guide: {
    label: 'a teacher',
    detail:
      'You will plan activities, schedule sessions and record progress for your classes.',
  },
  parent: {
    label: 'a parent',
    detail:
      'You will see your children’s learning updates, school announcements and bills, and can set up each child’s login.',
  },
  operator: {
    label: 'a school operator',
    detail:
      'You will have full operator access to help manage staff, families, learning, billing and school operations.',
  },
} as const

/** The school's logo above an email, when it has one. */
const logoBlock = (logoUrl?: string | null, name = '') =>
  logoUrl
    ? `<p style="margin:0 0 16px"><img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(name)}" height="40" style="display:block;height:40px;width:auto;max-width:200px"></p>`
    : ''

export function announcementEmail(input: {
  schoolName: string
  title: string
  body: string
  url: string
  logoUrl?: string | null
  /** Set when the announcement is for one class. */
  className?: string
}) {
  const school = input.schoolName.trim() || 'Your school'
  const subject = `${school}: ${input.title}`
  const text = [
    input.className
      ? `${school} posted an update for ${input.className} on Doodlepad.`
      : `${school} posted an update on Doodlepad.`,
    '',
    input.title,
    '',
    input.body,
    '',
    `Read it on Doodlepad: ${input.url}`,
  ].join('\n')
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#fbfaf7;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px">
<tr><td style="padding:32px">
${logoBlock(input.logoUrl, school)}<p style="margin:0 0 4px;font-size:13px;color:#64748b">${escapeHtml(school)}${input.className ? ` · ${escapeHtml(input.className)}` : ''}</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;color:#0b1f3a">${escapeHtml(input.title)}</h1>
<div style="margin:0 0 24px">${renderRichContentToEmailHtml(input.body)}</div>
<p style="margin:0"><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#0b1f3a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px">Open Doodlepad</a></p>
</td></tr></table>
</td></tr></table>
</body></html>`
  return { subject, html, text }
}

export function invitationEmail(input: {
  schoolName: string
  role: 'teacher_guide' | 'parent' | 'operator'
  url: string
  email: string
  days: number
  logoUrl?: string | null
  enrollmentUrl?: string
}) {
  const { label, detail } = ROLE_COPY[input.role]
  const school = input.schoolName.trim() || 'Your school'
  const subject = input.enrollmentUrl ? `Enrollment offer from ${school}` : `${school} invited you to Doodlepad`
  const intro = input.enrollmentUrl
    ? `${school} has sent you an enrollment offer. Complete the enrollment application to get started.`
    : `${school} has invited you to join Doodlepad as ${label}.`
  const expiry = `This link works for ${input.days} days and only with ${input.email}.`
  const text = [
    intro,
    ...(input.enrollmentUrl ? ['', `Complete the enrollment application: ${input.enrollmentUrl}`] : []),
    '',
    detail,
    '',
    `Accept the invitation: ${input.url}`,
    '',
    expiry,
    'If you were not expecting this, you can ignore this email.',
  ].join('\n')
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#fbfaf7;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px">
<tr><td style="padding:32px">
${logoBlock(input.logoUrl, school)}<p style="margin:0 0 20px;font-size:18px;font-weight:700;color:#0b1f3a">Doodlepad</p>
<h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#0b1f3a">${input.enrollmentUrl ? escapeHtml(subject) : `${escapeHtml(school)} invited you to join as ${label}`}</h1>
${input.enrollmentUrl ? `<p style="margin:0 0 24px;font-size:15px;line-height:24px;color:#475569">Complete the enrollment application to get started. <a href="${escapeHtml(input.enrollmentUrl)}">Open the enrollment application</a>.</p>` : ''}
<p style="margin:0 0 24px;font-size:15px;line-height:24px;color:#475569">${escapeHtml(detail)}</p>
<p style="margin:0 0 24px"><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#0b1f3a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px">Accept invitation</a></p>
<p style="margin:0 0 8px;font-size:13px;line-height:20px;color:#64748b">${escapeHtml(expiry)}</p>
<p style="margin:0;font-size:13px;line-height:20px;color:#64748b">If the button does not work, copy this link into your browser:<br><span style="word-break:break-all">${escapeHtml(input.url)}</span></p>
<p style="margin:20px 0 0;font-size:13px;line-height:20px;color:#94a3b8">If you were not expecting this, you can ignore this email.</p>
</td></tr></table>
</td></tr></table>
</body></html>`
  return { subject, html, text }
}

export type InvoiceEmailKind = 'new' | 'due_soon' | 'overdue' | 'reminder'

const dueLabel = (due: string | null) =>
  due
    ? new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(
        new Date(`${due}T12:00:00Z`),
      )
    : null

/** The email a family gets about an invoice: new, due soon, overdue, or a plain reminder. */
export function invoiceEmail(input: {
  kind: InvoiceEmailKind
  schoolName: string
  title: string
  amount: number
  currency: string
  dueDate: string | null
  coverage?: string | null
  creditApplied?: number
  paidByCredit?: boolean
  url: string
  logoUrl?: string | null
}) {
  const school = input.schoolName.trim() || 'Your school'
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: input.currency })
  const due = input.paidByCredit ? null : dueLabel(input.dueDate)
  const headline = {
    new: `New invoice from ${school}`,
    due_soon: `Reminder: ${input.title} is due soon`,
    overdue: `${input.title} is overdue`,
    reminder: `Reminder: ${input.title}`,
  }[input.kind]
  const intro = {
    new: input.paidByCredit
      ? `${school} issued an invoice covered in full by your family credit.`
      : `${school} sent you an invoice.`,
    due_soon: `This is a reminder that an invoice from ${school} is due soon.`,
    overdue: `An invoice from ${school} is past its due date. If you have already paid, thank you, and please ignore this.`,
    reminder: `This is a reminder about an invoice from ${school}.`,
  }[input.kind]
  const subject = input.kind === 'new' ? `${school}: new invoice, ${input.title}` : headline
  const creditApplied = input.creditApplied ?? 0
  const lines = [
    input.title,
    `Amount due: ${money.format(input.amount)}`,
    ...(creditApplied > 0 ? [`Family credit applied: ${money.format(creditApplied)}`] : []),
    ...(input.coverage ? [input.coverage] : []),
    ...(due ? [`Due: ${due}`] : []),
  ]
  const text = [intro, '', ...lines, '', `${input.paidByCredit ? 'View invoice' : 'View and pay'}: ${input.url}`].join('\n')
  const rows = lines
    .slice(1)
    .map((line) => `<p style="margin:0 0 4px;font-size:15px;line-height:24px;color:#334155">${escapeHtml(line)}</p>`)
    .join('\n')
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#fbfaf7;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px">
<tr><td style="padding:32px">
${logoBlock(input.logoUrl, school)}<p style="margin:0 0 4px;font-size:13px;color:#64748b">${escapeHtml(school)}</p>
<h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#0b1f3a">${escapeHtml(headline)}</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:24px;color:#475569">${escapeHtml(intro)}</p>
<p style="margin:0 0 8px;font-size:16px;font-weight:700;color:#0b1f3a">${escapeHtml(input.title)}</p>
${rows}
<p style="margin:24px 0 0"><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#0b1f3a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px">View invoice</a></p>
</td></tr></table>
</td></tr></table>
</body></html>`
  return { subject, html, text }
}

/**
 * What a parent hears after the school reviews an application. A new family gets the invitation
 * email instead of the approval one; this covers a family that already has a login, and a decline.
 */
export function enrolmentUpdateEmail(input: {
  kind: 'approved' | 'declined'
  schoolName: string
  parentName: string
  childNames: string[]
  /** Where an approved family goes next (their sign-in). */
  url?: string
  /** An optional message from the school, shown on a decline. */
  note?: string | null
  logoUrl?: string | null
}) {
  const school = input.schoolName.trim() || 'The school'
  const names = input.childNames.join(', ')
  const approved = input.kind === 'approved'
  const subject = approved
    ? `${school} approved your application`
    : `An update on your application to ${school}`
  const headline = approved
    ? `${names} ${input.childNames.length === 1 ? 'has' : 'have'} been added to your family`
    : 'We are not able to offer a place right now'
  const body = approved
    ? `${school} approved your application. Sign in to see ${names} on your family page.`
    : `Thank you for applying to ${school} for ${names}. We are not able to offer a place at this time.`
  const note = !approved && input.note?.trim() ? input.note.trim() : ''
  const text = [
    `Hello ${input.parentName},`,
    '',
    body,
    ...(note ? ['', note] : []),
    ...(approved && input.url ? ['', `Sign in: ${input.url}`] : []),
  ].join('\n')
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#fbfaf7;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px">
<tr><td style="padding:32px">
${logoBlock(input.logoUrl, school)}<p style="margin:0 0 4px;font-size:13px;color:#64748b">${escapeHtml(school)}</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;color:#0b1f3a">${escapeHtml(headline)}</h1>
<p style="margin:0 0 ${note || (approved && input.url) ? '16' : '0'}px;font-size:15px;line-height:24px;color:#334155">${escapeHtml(body)}</p>
${note ? `<p style="margin:0;font-size:15px;line-height:24px;color:#334155;white-space:pre-line">${escapeHtml(note)}</p>` : ''}
${approved && input.url ? `<p style="margin:8px 0 0"><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#0b1f3a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px">Sign in to Doodlepad</a></p>` : ''}
</td></tr></table>
</td></tr></table>
</body></html>`
  return { subject, html, text }
}

/** Tells a family their child's admission is complete and they can sign in. */
export function admissionConfirmedEmail(input: {
  schoolName: string
  parentName: string
  childName: string
  url: string
  logoUrl?: string | null
}) {
  const school = input.schoolName.trim() || 'The school'
  const subject = `${input.childName} is admitted to ${school}`
  const headline = `${input.childName} is admitted`
  const body = `Admission is complete and ${input.childName} can now join ${school} on Doodlepad. Sign in to see their page.`
  const text = [`Hello ${input.parentName},`, '', body, '', `Sign in: ${input.url}`].join('\n')
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#fbfaf7;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px">
<tr><td style="padding:32px">
${logoBlock(input.logoUrl, school)}<p style="margin:0 0 4px;font-size:13px;color:#64748b">${escapeHtml(school)}</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;color:#0b1f3a">${escapeHtml(headline)}</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#334155">${escapeHtml(body)}</p>
<p style="margin:8px 0 0"><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#0b1f3a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px">Sign in to Doodlepad</a></p>
</td></tr></table>
</td></tr></table>
</body></html>`
  return { subject, html, text }
}

/** Welcome email sent to a school operator when their school is provisioned. */
export function operatorWelcomeEmail(input: {
  schoolName: string
  contactName?: string | null
  email: string
  temporaryPassword?: string | null
  loginUrl: string
}) {
  const school = input.schoolName.trim() || 'Your Microschool'
  const greeting = input.contactName?.trim() ? `Hello ${input.contactName.trim()},` : 'Hello,'
  const subject = `Welcome to Doodlepad – Your ${school} portal is ready`
  const text = [
    greeting,
    '',
    `Welcome to Doodlepad! Your school portal for ${school} has been provisioned.`,
    '',
    `Sign in with your operator account:`,
    `• Portal URL: ${input.loginUrl}`,
    `• Operator Email: ${input.email}`,
    input.temporaryPassword ? `• Temporary Password: ${input.temporaryPassword}` : '',
    '',
    `Once signed in, you will be guided through setting up your school, inviting teachers, and enrolling your first families.`,
    '',
    `Sign in now: ${input.loginUrl}`,
  ]
    .filter(Boolean)
    .join('\n')

  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#fbfaf7;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px">
<tr><td style="padding:32px">
<p style="margin:0 0 20px;font-size:20px;font-weight:700;color:#0b1f3a">Doodlepad Microschools</p>
<h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#0b1f3a">Your school portal is ready!</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#334155">${escapeHtml(greeting)}</p>
<p style="margin:0 0 20px;font-size:15px;line-height:24px;color:#475569">Your portal for <strong>${escapeHtml(school)}</strong> has been provisioned on Doodlepad. You can now sign in to start setting up your learning pods, teachers, and enrolled families.</p>
<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:0 0 24px">
  <p style="margin:0 0 8px;font-size:14px;color:#475569"><strong>School:</strong> ${escapeHtml(school)}</p>
  <p style="margin:0 0 8px;font-size:14px;color:#475569"><strong>Operator Email:</strong> ${escapeHtml(input.email)}</p>
  ${input.temporaryPassword ? `<p style="margin:0;font-size:14px;color:#475569"><strong>Temporary Password:</strong> <code style="background:#ffffff;border:1px solid #cbd5e1;padding:2px 6px;border-radius:4px;font-family:monospace;font-weight:bold;color:#0f172a">${escapeHtml(input.temporaryPassword)}</code></p>` : ''}
</div>
<p style="margin:0 0 24px"><a href="${escapeHtml(input.loginUrl)}" style="display:inline-block;background:#0b1f3a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:10px">Sign in to your School Portal</a></p>
<p style="margin:0;font-size:13px;line-height:20px;color:#64748b">If the button does not work, copy this link into your browser:<br><span style="word-break:break-all">${escapeHtml(input.loginUrl)}</span></p>
</td></tr></table>
</td></tr></table>
</body></html>`

  return { subject, html, text }
}

export function paymentReceiptEmail(input: {
  schoolName: string
  title: string
  amount: number
  currency: string
  url: string
}) {
  const school = input.schoolName.trim() || 'Your school'
  const amount = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: input.currency,
  }).format(input.amount)
  const subject = `Payment receipt from ${school}`
  const body = `${school} recorded your payment of ${amount} for ${input.title}.`
  return {
    subject,
    text: `${body}\n\nView receipt: ${input.url}`,
    html: `<p>${escapeHtml(body)}</p><p><a href="${escapeHtml(input.url)}">View receipt</a></p>`,
  }
}

export function messageNotificationEmail(input: {
  schoolName: string
  senderName: string
  senderRole?: string
  messageSnippet: string
  url: string
  logoUrl?: string | null
}) {
  const school = input.schoolName.trim() || 'Your school'
  const senderName = input.senderName.trim() || 'Someone'
  const subject = `${school}: New message from ${senderName}`
  const text = [
    `You have a new message from ${senderName} on Doodlepad:`,
    '',
    input.messageSnippet,
    '',
    `Open Message on Doodlepad: ${input.url}`,
    '',
    'To keep your inbox clean, notifications are grouped during active conversations. Sign in to see the full discussion.',
  ].join('\n')
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#fbfaf7;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px">
<tr><td style="padding:32px">
${logoBlock(input.logoUrl, school)}<p style="margin:0 0 4px;font-size:13px;color:#64748b">${escapeHtml(school)}</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;color:#0b1f3a">New message from ${escapeHtml(senderName)}</h1>
<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 0 0 24px; font-size: 15px; color: #334155; white-space: pre-wrap;">${escapeHtml(input.messageSnippet)}</div>
<p style="margin:0 0 24px"><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#0b1f3a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px">Open Message on Doodlepad</a></p>
<p style="margin:0;font-size:12px;line-height:18px;color:#94a3b8">To keep your inbox clean, notifications are grouped during active conversations. Sign in to see the full discussion.</p>
</td></tr></table>
</td></tr></table>
</body></html>`
  return { subject, html, text }
}

