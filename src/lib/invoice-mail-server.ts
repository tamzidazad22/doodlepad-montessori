import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { emailConfigured, sendEmail } from '@/lib/email'
import { invoiceEmail, type InvoiceEmailKind } from '@/lib/email-templates'
import { invoiceBalanceDue } from '@/lib/payments'
import { invoiceCoverageLabel } from '@/lib/invoice-coverage'
import { getSchoolProfile } from '@/lib/school-profile'

const SEND_GAP_MS = 600

/** Which invoice column remembers that this kind of email went out. */
const MARK: Record<InvoiceEmailKind, string[]> = {
  new: ['emailed_at'],
  due_soon: ['due_reminder_at', 'last_reminder_at'],
  overdue: ['overdue_reminder_at', 'last_reminder_at'],
  reminder: ['last_reminder_at'],
}

/**
 * Emails families about their open invoices and records each one that went out, so the same
 * email is never sent twice. New invoices covered by family credit also get an issue notice.
 * A failed send is left unmarked and can be tried again.
 */
export async function emailInvoices(
  admin: SupabaseClient,
  schoolId: string,
  invoiceIds: string[],
  kind: InvoiceEmailKind,
  origin: string,
) {
  const result = { sent: 0, failed: 0 }
  if (!invoiceIds.length || !emailConfigured()) return result
  const [{ data: invoices }, school] = await Promise.all([
    admin
      .from('invoices')
      .select('id,title,amount,currency,due_date,parent_email,period_start,period_end,offline_paid_amount,status,payment_method,credit_applied_amount')
      .eq('school_id', schoolId)
      .in('status', kind === 'new' ? ['sent', 'paid'] : ['sent'])
      .in('id', invoiceIds),
    getSchoolProfile(admin, schoolId),
  ])
  const eligible = (invoices ?? []).filter((invoice) =>
    invoice.status === 'sent' || (kind === 'new' && invoice.payment_method === 'family_credit'))
  for (const [index, invoice] of eligible.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS))
    const message = invoiceEmail({
      kind,
      schoolName: school.name,
      logoUrl: school.logoUrl,
      title: String(invoice.title),
      amount: invoiceBalanceDue(invoice),
      currency: String(invoice.currency || 'USD').toUpperCase(),
      coverage: invoiceCoverageLabel(invoice),
      creditApplied: Number(invoice.credit_applied_amount || 0),
      paidByCredit: invoice.status === 'paid',
      dueDate: (invoice.due_date as string | null) ?? null,
      url: `${origin}/parents/billing`,
    })
    const sent = await sendEmail({
      to: String(invoice.parent_email).toLowerCase(),
      replyTo: school.contactEmail,
      ...message,
    })
    if (!sent.sent) {
      result.failed += 1
      continue
    }
    result.sent += 1
    const now = new Date().toISOString()
    await admin
      .from('invoices')
      .update(Object.fromEntries(MARK[kind].map((column) => [column, now])))
      .eq('id', invoice.id)
  }
  return result
}
