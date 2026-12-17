'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ReceiptSummary, type ReceiptSchool } from './ReceiptSummary'
import FamilyCreditCard from '@/components/FamilyCreditCard'
import { invoiceCoverageLabel } from '@/lib/invoice-coverage'
import { Button } from '@/components/ui/button'
import { offlineReceiptUrl, paymentMethodLabel } from '@/lib/offline-payments'
import { invoiceBalanceDue } from '@/lib/payments'
import { EmptyNote } from '@/components/portal/PortalPage'
import {
  dayString,
  summarize,
  classifyInvoiceCategory,
  getInvoiceDueStatus,
  getInvoiceReceiptUrl,
  parseInvoiceLineItems,
  cleanInvoiceDescription,
  sumLineItems,
  type InvoiceCategory,
  type InvoiceLineItem,
} from '@/lib/billing'

export type ParentInvoice = {
  id: string
  school_id: string | null
  family_id?: string | null
  title: string
  description: string | null
  amount: number
  currency: string | null
  due_date: string | null
  period_start?: string | null
  period_end?: string | null
  credit_applied_amount?: number | null
  status: 'sent' | 'paid' | 'void' | 'draft'
  paid_at: string | null
  offline_paid_amount?: number | null
  payment_method?: string | null
  receipt_url?: string | null
  students?: { first_name: string; last_name: string } | null
  line_items?: InvoiceLineItem[] | null
}

export type OfflineReceipt = {
  id: string
  invoice_id: string
  amount: number
  method: string
  paid_at: string
}

const money = (amount: number | string, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(amount || 0))

function getCategoryDotColor(category: InvoiceCategory) {
  switch (category) {
    case 'Materials/Activity':
      return 'bg-amber-500'
    case 'Field Trip':
      return 'bg-purple-500'
    case 'Tuition':
    default:
      return 'bg-blue-500'
  }
}

function getCategoryTextColor(category: InvoiceCategory) {
  switch (category) {
    case 'Materials/Activity':
      return 'text-amber-800'
    case 'Field Trip':
      return 'text-purple-800'
    case 'Tuition':
    default:
      return 'text-blue-800'
  }
}

/** A family's invoices: what is open, how to pay, and what was paid. */
export default function ParentBilling({
  initialInvoices,
  offlineReceipts = [],
  invoiceSchools,
  onlinePaymentsConfigured,
  paymentInstructions,
  contact,
  notice,
}: {
  initialInvoices: ParentInvoice[]
  offlineReceipts?: OfflineReceipt[]
  invoiceSchools: Record<string, ReceiptSchool>
  onlinePaymentsConfigured: boolean
  paymentInstructions: string | null
  contact: { email: string | null; phone: string | null }
  notice: string | null
}) {
  const [invoices, setInvoices] = useState(initialInvoices)
  const [banner, setBanner] = useState<string | null>(notice)
  const [paying, setPaying] = useState<string | null>(null)
  const [selectedReceipt, setSelectedReceipt] = useState<ParentInvoice | null>(null)
  const today = dayString()
  const open = invoices.filter((i) => i.status === 'sent')
  const paid = invoices.filter((i) => i.status === 'paid')
  const totals = summarize(invoices, today).filter((t) => t.outstanding > 0)
  const selectedReceiptUrl = selectedReceipt && getInvoiceReceiptUrl(selectedReceipt)
  const selectedProcessorReceipt = selectedReceiptUrl && /^https?:\/\//.test(selectedReceiptUrl) ? selectedReceiptUrl : null

  const refresh = async () => {
    const res = await fetch('/api/invoices', { cache: 'no-store' })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.invoices) setInvoices(data.invoices)
  }

  // Coming back from Stripe: confirm the payment, then reload the list.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const invoiceId = query.get('invoice_id'),
      sessionId = query.get('session_id')
    if (query.get('payment') !== 'returned' || !invoiceId || !sessionId) return
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        })
        const data = await res.json().catch(() => ({}))
        if (cancelled) return
        setBanner(
          res.ok && data.paid
            ? 'Payment confirmed. Your receipt appears in payment history.'
            : 'Payment confirmation is pending. Refresh this page shortly; please avoid paying again.',
        )
        if (res.ok && data.paid) await refresh()
      } catch {
        if (!cancelled)
          setBanner('Payment confirmation is pending. Refresh shortly to check your invoice.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const pay = async (id: string) => {
    setPaying(id)
    setBanner(null)
    try {
      const res = await fetch(`/api/invoices/${id}/checkout`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setBanner(data.error || 'Online payment could not be opened. Contact your school.')
        return
      }
      if (data.paid) {
        await refresh()
        setBanner('Payment confirmed. Your receipt appears in payment history.')
      } else if (data.url) window.location.assign(data.url)
    } catch {
      setBanner('Online payment could not be opened. Check your connection and try again.')
    } finally {
      setPaying(null)
    }
  }

  return (
    <div className="space-y-8 font-[var(--font-jakarta)]">
      {banner && (
        <p
          role="status"
          className="rounded-[13px] border border-[var(--line)] bg-white px-4 py-3 text-sm text-[var(--navy)]"
        >
          {banner}
        </p>
      )}

      <FamilyCreditCard invoices={invoices} onApplied={refresh} refundEmail={contact.email} />

      {/* Open invoices section */}
      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-extrabold text-[var(--navy)]">Open invoices</h2>
          {totals.length > 0 && (
            <p className="text-sm text-[var(--slate)]">
              Amount due{' '}
              <b className="text-[var(--navy)]">
                {totals.map((t) => money(t.outstanding, t.currency)).join(' + ')}
              </b>
            </p>
          )}
        </div>
        {open.length === 0 ? (
          <EmptyNote>Nothing to pay right now.</EmptyNote>
        ) : (
          <div className="grid gap-4">
            {open.map((invoice) => {
              const issuer = invoice.school_id && invoiceSchools[invoice.school_id]?.name
              const category = classifyInvoiceCategory(invoice)
              const coverage = invoiceCoverageLabel(invoice)
              const dueStatus = getInvoiceDueStatus(invoice, today)
              const studentName = invoice.students
                ? [invoice.students.first_name, invoice.students.last_name].filter(Boolean).join(' ')
                : null

              return (
                <article
                  key={invoice.id}
                  className="rounded-[12px] border border-[var(--line)] bg-white p-5 shadow-xs transition-all hover:border-[var(--navy)] hover:shadow-md"
                >
                  {/* Category, status & attribution row */}
                  <div className="mb-3 flex flex-wrap items-center gap-2.5">
                    {/* Category indicator */}
                    <span className={`inline-flex items-center min-h-[22px] rounded-[6px] border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold ${getCategoryTextColor(category)}`}>
                      <span className={`mr-1.5 h-1.5 w-1.5 rounded-full ${getCategoryDotColor(category)}`} />
                      {category}
                    </span>

                    {/* Crisp status micro-badge */}
                    {dueStatus.variant === 'overdue' ? (
                      <span className="inline-flex items-center min-h-[22px] rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-[11px] font-extrabold text-red-800">
                        <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-red-500" />
                        <span>{dueStatus.badgeText}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center min-h-[22px] rounded-full border border-slate-200 bg-[var(--bg-soft)] px-2.5 py-0.5 text-[11px] font-extrabold text-slate-700">
                        <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-slate-400" />
                        <span>{dueStatus.badgeText}</span>
                      </span>
                    )}

                    {/* Student attribution pill */}
                    {studentName && (
                      <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--line)] bg-white px-2 py-0.5 text-xs font-semibold text-[var(--slate)]">
                        <svg
                          className="h-3 w-3 text-[var(--slate-light)]"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                          <circle cx="12" cy="7" r="4" />
                        </svg>
                        <span>{studentName}</span>
                      </span>
                    )}
                  </div>

                  {/* Title & Amount header with High-contrast amount tile */}
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="min-w-0">
                      {issuer && <p className="text-xs font-semibold text-[var(--slate)]">{issuer}</p>}
                      <h3 className="text-base font-bold text-[var(--navy)]">{invoice.title}</h3>
                      {coverage && <p className="mt-1 text-sm font-medium text-[var(--navy)]">{coverage}</p>}
                      {Number(invoice.credit_applied_amount) > 0 && (
                        <p className="mt-1 text-xs text-[var(--slate)]">
                          Family credit applied {money(Number(invoice.credit_applied_amount), invoice.currency || 'USD')}
                        </p>
                      )}
                      <p
                        className={`mt-0.5 text-sm ${dueStatus.variant === 'overdue' ? 'font-semibold text-red-700' : 'text-[var(--slate)]'}`}
                      >
                        {invoice.due_date
                          ? `${dueStatus.variant === 'overdue' ? 'Was due' : 'Due'} ${new Date(`${invoice.due_date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}`
                          : 'No due date'}
                      </p>
                      {(() => {
                        const items = invoice.line_items || parseInvoiceLineItems(invoice)
                        const cleanDesc = cleanInvoiceDescription(invoice.description)
                        return (
                          <>
                            {cleanDesc && (
                              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--slate)]">
                                {cleanDesc}
                              </p>
                            )}
                            {items && items.length > 0 && (
                              <div className="mt-3 overflow-hidden rounded-[8px] border border-[var(--line)] bg-[var(--bg-soft)] p-3">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--slate)] mb-2">
                                  Itemized Tuition Breakdown
                                </p>
                                <div className="space-y-1.5">
                                  {items.map((item) => {
                                    const isNegative = item.amount < 0 || item.kind === 'discount' || item.kind === 'scholarship'
                                    return (
                                      <div key={item.id} className="flex items-center justify-between text-xs">
                                        <span className={isNegative ? 'font-medium text-emerald-700' : 'font-medium text-[var(--navy)]'}>
                                          {item.description}
                                          {item.kind === 'tuition' && (
                                            <span className="ml-1.5 inline-flex items-center rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-200">
                                              base tuition
                                            </span>
                                          )}
                                          {(item.kind === 'discount' || item.kind === 'scholarship' || isNegative) && item.kind !== 'tuition' && (
                                            <span className="ml-1.5 inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                                              credit
                                            </span>
                                          )}
                                          {item.kind === 'fee' && !isNegative && (
                                            <span className="ml-1.5 inline-flex items-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 border border-slate-200">
                                              fee
                                            </span>
                                          )}
                                          {item.kind === 'proration' && !isNegative && (
                                            <span className="ml-1.5 inline-flex items-center rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200">
                                              prorated
                                            </span>
                                          )}
                                        </span>
                                        <span className={`tabular-nums font-semibold ${isNegative ? 'text-emerald-700' : 'text-[var(--navy)]'}`}>
                                          {isNegative ? `- ${money(Math.abs(item.amount), invoice.currency || 'USD')}` : money(item.amount, invoice.currency || 'USD')}
                                        </span>
                                      </div>
                                    )
                                  })}
                                </div>
                                <div className="mt-2.5 flex items-center justify-between border-t border-[var(--line)] pt-2 text-xs font-bold text-[var(--navy)]">
                                  <span>Net Total Due</span>
                                  <span className="text-sm font-extrabold text-[var(--navy)]">
                                    {money(items && items.length > 0 ? sumLineItems(items) : invoice.amount, invoice.currency || 'USD')}
                                  </span>
                                </div>
                              </div>
                            )}
                          </>
                        )
                      })()}
                    </div>
                    <div className="w-full sm:w-auto shrink-0 rounded-[8px] border-2 border-[var(--navy)] bg-slate-50 px-3.5 py-2 text-right shadow-2xs">
                      <p className="text-xl font-extrabold leading-tight text-[var(--navy)]">
                        {money(invoiceBalanceDue(invoice), invoice.currency || 'USD')}
                      </p>
                      <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--slate)]">
                        Amount due
                      </span>
                    </div>
                  </div>

                  {/* Payment section */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
                    {onlinePaymentsConfigured && (
                      <div className="flex flex-wrap items-center gap-3">
                        <Button
                          disabled={paying !== null}
                          onClick={() => pay(invoice.id)}
                          aria-label="Pay online with Card or Bank"
                          className="inline-flex w-full sm:w-auto justify-center items-center gap-2.5 rounded-[7px] border-2 border-[var(--navy)] bg-[var(--emerald)] px-4 py-2 text-sm font-bold text-white shadow-2xs transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 disabled:opacity-60"
                        >
                          {paying === invoice.id ? (
                            <>
                              <svg
                                className="h-4 w-4 animate-spin text-white"
                                viewBox="0 0 24 24"
                                fill="none"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                />
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                                />
                              </svg>
                              <span>Connecting to secure checkout…</span>
                            </>
                          ) : (
                            <>
                              <span>Pay online · Card / Bank</span>
                              <span className="inline-flex items-center gap-1.5 border-l border-white/20 pl-2 text-[11px] font-semibold text-white/90">
                                <span className="font-extrabold tracking-wider">VISA</span>
                                <span className="inline-flex items-center -space-x-1" title="Mastercard">
                                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#EB001B] opacity-90" />
                                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#F79E1B] opacity-90" />
                                </span>
                                <span className="rounded bg-white/20 px-1 py-0.5 text-[10px] font-bold tracking-tight">
                                  Apple Pay
                                </span>
                              </span>
                            </>
                          )}
                        </Button>
                        <span className="text-xs text-[var(--slate)]">1-Tap instant checkout</span>
                      </div>
                    )}
                    {!onlinePaymentsConfigured && paymentInstructions && (
                      <div className="w-full rounded-[10px] border border-amber-200 bg-amber-50/70 p-3 text-xs text-[var(--navy)]">
                        <p className="font-bold text-amber-900">How to pay this invoice:</p>
                        <p className="mt-1 whitespace-pre-line text-amber-800">{paymentInstructions}</p>
                      </div>
                    )}
                    {!onlinePaymentsConfigured && !paymentInstructions && (
                      <p className="rounded-lg bg-[var(--bg-soft)] px-3.5 py-2.5 text-sm text-[var(--slate)]">
                        Online payment isn’t available yet. Contact your school to arrange payment.
                        {[contact.email, contact.phone].filter(Boolean).length > 0 &&
                          ` ${[contact.email, contact.phone].filter(Boolean).join(' · ')}`}
                      </p>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Payment instructions */}
      {paymentInstructions && open.length > 0 && (
        <section aria-label="How to pay">
          <h2 className="mb-3 text-lg font-extrabold text-[var(--navy)]">
            {onlinePaymentsConfigured ? 'Other ways to pay' : 'How to pay'}
          </h2>
          <p className="whitespace-pre-line rounded-[13px] border border-[var(--line)] bg-white px-5 py-4 text-sm leading-6 text-[var(--navy)]">
            {paymentInstructions}
          </p>
        </section>
      )}

      {/* Payment history & printable receipts */}
      <section>
        <h2 className="mb-3 text-lg font-extrabold text-[var(--navy)]">Payment history</h2>
        {offlineReceipts.length > 0 && (
          <ul className="mb-3 grid gap-2">
            {offlineReceipts.map((receipt) => {
              const invoice = invoices.find((item) => item.id === receipt.invoice_id)
              if (!invoice) return null
              return (
                <li key={receipt.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[13px] border border-[var(--line)] bg-white px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--navy)]">{invoice.title}</p>
                    <p className="text-xs text-[var(--slate)]">
                      {paymentMethodLabel(`offline_${receipt.method}`)} · {money(receipt.amount, invoice.currency || 'USD')} ·{' '}
                      {new Date(receipt.paid_at).toLocaleDateString('en-US', { timeZone: 'UTC' })}
                    </p>
                  </div>
                  <Link
                    className="text-sm font-semibold text-[var(--navy)] underline"
                    href={offlineReceiptUrl(receipt.id)}
                  >
                    View payment receipt
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        {paid.length === 0 && offlineReceipts.length === 0 ? (
          <EmptyNote>Paid invoices and receipts will appear here.</EmptyNote>
        ) : (
          <div className="grid gap-3 overflow-x-auto">
            {paid.map((invoice) => {
              const issuer = invoice.school_id && invoiceSchools[invoice.school_id]?.name
              const category = classifyInvoiceCategory(invoice)
              const coverage = invoiceCoverageLabel(invoice)
              const studentName = invoice.students
                ? [invoice.students.first_name, invoice.students.last_name].filter(Boolean).join(' ')
                : null
              const receiptUrl = getInvoiceReceiptUrl(invoice)
              const processorReceipt = receiptUrl && /^https?:\/\//.test(receiptUrl) ? receiptUrl : null

              return (
                <article
                  key={invoice.id}
                  className="rounded-[12px] border border-[var(--line)] bg-white p-5 shadow-xs transition-all hover:border-[var(--navy)] hover:shadow-md"
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {/* Category indicator */}
                      <span
                        className={`inline-flex items-center min-h-[22px] rounded-[6px] border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold ${getCategoryTextColor(category)}`}
                      >
                        <span className={`mr-1.5 h-1.5 w-1.5 rounded-full ${getCategoryDotColor(category)}`} />
                        {category}
                      </span>

                      {/* Status indicator for "Paid" */}
                      <span className="inline-flex items-center min-h-[22px] rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                        <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        <span>Paid</span>
                      </span>

                      {/* Student attribution */}
                      {studentName && (
                        <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--line)] bg-white px-2 py-0.5 text-xs font-semibold text-[var(--slate)]">
                          <svg
                            className="h-3 w-3 text-[var(--slate-light)]"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                            <circle cx="12" cy="7" r="4" />
                          </svg>
                          <span>{studentName}</span>
                        </span>
                      )}
                    </div>

                    <div className="shrink-0 rounded-[8px] border-2 border-emerald-600 bg-emerald-50/50 px-3 py-1.5 text-right">
                      <p className="text-lg font-extrabold leading-tight text-[var(--navy)]">
                        {money(invoice.amount, invoice.currency || 'USD')}
                      </p>
                      <span className="block text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                        Paid in full
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-2.5">
                    <div className="min-w-0">
                      {issuer && <p className="text-xs font-semibold text-[var(--slate)]">{issuer}</p>}
                      <p className="text-sm font-semibold text-[var(--navy)]">{invoice.title}</p>
                      {coverage && <p className="mt-1 text-xs text-[var(--navy)]">{coverage}</p>}
                      {Number(invoice.credit_applied_amount) > 0 && (
                        <p className="mt-1 text-xs text-[var(--slate)]">
                          Family credit applied {money(Number(invoice.credit_applied_amount), invoice.currency || 'USD')}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-[var(--slate)]">
                        Paid{' '}
                        {invoice.paid_at
                          ? new Date(invoice.paid_at).toLocaleDateString('en-GB', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })
                          : ''}
                        {invoice.payment_method?.startsWith('offline_')
                          ? ` · ${paymentMethodLabel(invoice.payment_method)}`
                          : invoice.payment_method === 'stripe'
                            ? ' · Online'
                            : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!(invoice.payment_method?.startsWith('offline_') &&
                        offlineReceipts.some((receipt) => receipt.invoice_id === invoice.id)) && (
                        <>
                          <button
                            type="button"
                            onClick={() => setSelectedReceipt({
                              ...invoice,
                              amount: invoice.payment_method === 'stripe' ? invoiceBalanceDue(invoice) : invoice.amount,
                              line_items: invoice.line_items || parseInvoiceLineItems(invoice),
                            })}
                            className="inline-flex items-center gap-1.5 rounded-[7px] border-2 border-[var(--navy)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--navy)] shadow-2xs transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--navy)] active:translate-x-0 active:translate-y-0"
                          >
                            <svg
                              className="h-3.5 w-3.5 text-[var(--navy)]"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
                              <path d="M16 8h-8" />
                              <path d="M16 12h-8" />
                              <path d="M10 16h-2" />
                            </svg>
                            <span>View Receipt / Tax Statement</span>
                          </button>
                          <Link
                            href={`/parents/billing/receipt/${encodeURIComponent(invoice.id)}`}
                            className="text-xs font-semibold text-[var(--navy)] underline"
                          >
                            Receipt link
                          </Link>
                        </>
                      )}

                      {processorReceipt && (
                        <a
                          className="text-xs font-semibold text-[var(--slate)] underline hover:text-[var(--navy)]"
                          href={processorReceipt}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Stripe
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Receipt Modal dialog */}
      {selectedReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs print:static print:backdrop-blur-none"
        >
          <div className="max-h-full w-full max-w-lg space-y-4 overflow-y-auto rounded-[13px] border border-[var(--line)] bg-white p-6 shadow-2xl print:overflow-visible">
            <ReceiptSummary
              invoice={selectedReceipt}
              school={selectedReceipt.school_id ? invoiceSchools[selectedReceipt.school_id] : undefined}
            />

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--line)] pt-3">
              <Button
                variant="outline"
                onClick={() => setSelectedReceipt(null)}
                className="rounded-[10px] text-xs font-semibold"
              >
                Close
              </Button>
              <Link
                href={`/parents/billing/receipt/${encodeURIComponent(selectedReceipt.id)}`}
                className="text-xs font-semibold text-[var(--navy)] underline"
              >
                View Receipt / Tax Statement link
              </Link>
              {selectedProcessorReceipt && (
                <a
                  href={selectedProcessorReceipt}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[var(--navy)] underline"
                >
                  Stripe receipt
                </a>
              )}
              <Button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--navy)] text-xs font-bold text-white hover:bg-[var(--navy-hover)]"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="6 9 6 2 18 2 18 9" />
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                  <rect x="6" y="14" width="12" height="8" />
                </svg>
                <span>Print / Save PDF</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
