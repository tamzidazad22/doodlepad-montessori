'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyNote } from '@/components/portal/PortalPage'
import {
  dayString,
  summarize,
  classifyInvoiceCategory,
  getInvoiceDueStatus,
  getInvoiceReceiptUrl,
  type InvoiceCategory,
} from '@/lib/billing'

export type ParentInvoice = {
  id: string
  title: string
  description: string | null
  amount: number
  currency: string | null
  due_date: string | null
  status: 'sent' | 'paid' | 'void' | 'draft'
  paid_at: string | null
  payment_method?: string | null
  receipt_url?: string | null
  students?: { first_name: string; last_name: string } | null
}

const money = (amount: number | string, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(amount || 0))

function getCategoryBadgeClasses(category: InvoiceCategory) {
  switch (category) {
    case 'Materials/Activity':
      return 'bg-amber-50 text-amber-800 border-amber-200'
    case 'Field Trip':
      return 'bg-purple-50 text-purple-800 border-purple-200'
    case 'Tuition':
    default:
      return 'bg-blue-50 text-blue-800 border-blue-200'
  }
}

/** A family's invoices: what is open, how to pay, and what was paid. */
export default function ParentBilling({
  initialInvoices,
  onlinePaymentsConfigured,
  paymentInstructions,
  contact,
  notice,
}: {
  initialInvoices: ParentInvoice[]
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
              const category = classifyInvoiceCategory(invoice)
              const dueStatus = getInvoiceDueStatus(invoice, today)
              const studentName = invoice.students
                ? [invoice.students.first_name, invoice.students.last_name].filter(Boolean).join(' ')
                : null

              return (
                <article
                  key={invoice.id}
                  className="rounded-[13px] border border-[var(--line)] bg-white px-5 py-4 shadow-xs transition hover:border-[var(--slate-light)]"
                >
                  {/* Badges / Attribution row */}
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    {/* Category badge */}
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getCategoryBadgeClasses(category)}`}
                    >
                      {category}
                    </span>

                    {/* Status pill */}
                    {dueStatus.variant === 'overdue' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-800">
                        <svg
                          className="h-3 w-3 text-red-700"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="12" cy="12" r="10" />
                          <line x1="12" y1="8" x2="12" y2="12" />
                          <line x1="12" y1="16" x2="12.01" y2="16" />
                        </svg>
                        <span>{dueStatus.badgeText}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        <svg
                          className="h-3 w-3 text-slate-500"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="12" cy="12" r="10" />
                          <polyline points="12 6 12 12 16 14" />
                        </svg>
                        <span>{dueStatus.badgeText}</span>
                      </span>
                    )}

                    {/* Student attribution pill */}
                    {studentName && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--navy)]">
                        <svg
                          className="h-3 w-3 text-[var(--slate)]"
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

                  {/* Title & Amount header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-[var(--navy)]">{invoice.title}</h3>
                      <p
                        className={`mt-0.5 text-sm ${dueStatus.variant === 'overdue' ? 'font-semibold text-red-700' : 'text-[var(--slate)]'}`}
                      >
                        {invoice.due_date
                          ? `${dueStatus.variant === 'overdue' ? 'Was due' : 'Due'} ${new Date(`${invoice.due_date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}`
                          : 'No due date'}
                      </p>
                      {invoice.description && (
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--slate)]">
                          {invoice.description}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xl font-extrabold text-[var(--navy)]">
                        {money(invoice.amount, invoice.currency || 'USD')}
                      </p>
                      <span className="text-[11px] font-medium text-[var(--slate)]">Amount due</span>
                    </div>
                  </div>

                  {/* Payment section */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
                    {onlinePaymentsConfigured && (
                      <div className="flex flex-wrap items-center gap-3">
                        <Button
                          disabled={paying !== null}
                          onClick={() => pay(invoice.id)}
                          className="inline-flex items-center gap-2.5 rounded-[13px] bg-[var(--navy)] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--navy-hover)] disabled:opacity-60"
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
                              <span>Pay online</span>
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
        {paid.length === 0 ? (
          <EmptyNote>Paid invoices and receipts will appear here.</EmptyNote>
        ) : (
          <div className="grid gap-3">
            {paid.map((invoice) => {
              const category = classifyInvoiceCategory(invoice)
              const studentName = invoice.students
                ? [invoice.students.first_name, invoice.students.last_name].filter(Boolean).join(' ')
                : null
              const receiptUrl = getInvoiceReceiptUrl(invoice)

              return (
                <article
                  key={invoice.id}
                  className="rounded-[13px] border border-[var(--line)] bg-white px-5 py-4 shadow-xs transition hover:border-[var(--slate-light)]"
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Category badge */}
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getCategoryBadgeClasses(category)}`}
                      >
                        {category}
                      </span>

                      {/* Emerald badge for "Paid" */}
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        <svg
                          className="h-3 w-3 text-emerald-600"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        <span>Paid</span>
                      </span>

                      {/* Student attribution pill */}
                      {studentName && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--navy)]">
                          <svg
                            className="h-3 w-3 text-[var(--slate)]"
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

                    <p className="text-lg font-extrabold text-[var(--navy)]">
                      {money(invoice.amount, invoice.currency || 'USD')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--navy)]">{invoice.title}</p>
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
                          ? ` · ${invoice.payment_method.slice(8).replaceAll('_', ' ')}`
                          : invoice.payment_method === 'stripe'
                            ? ' · Online'
                            : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedReceipt(invoice)}
                        className="inline-flex items-center gap-1.5 rounded-[13px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-xs transition hover:border-[var(--slate-light)] hover:bg-[var(--bg-soft)]"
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
                        <span>Receipt</span>
                      </button>

                      {invoice.receipt_url && (
                        <a
                          className="text-xs font-semibold text-[var(--slate)] underline hover:text-[var(--navy)]"
                          href={invoice.receipt_url}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg space-y-4 rounded-[13px] border border-[var(--line)] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[var(--line)] pb-3">
              <div>
                <span className="mb-1 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                  Payment Receipt
                </span>
                <h3 id="receipt-title" className="text-lg font-bold text-[var(--navy)]">
                  {selectedReceipt.title}
                </h3>
                <p className="text-xs text-[var(--slate)]">
                  Reference: REC-{selectedReceipt.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="rounded-lg p-1 text-[var(--slate)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
                aria-label="Close"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-[10px] bg-[var(--bg-soft)] p-3">
                <p className="font-medium text-[var(--slate)]">Student</p>
                <p className="mt-0.5 font-bold text-[var(--navy)]">
                  {selectedReceipt.students
                    ? [selectedReceipt.students.first_name, selectedReceipt.students.last_name]
                        .filter(Boolean)
                        .join(' ')
                    : 'Enrolled Student'}
                </p>
              </div>
              <div className="rounded-[10px] bg-[var(--bg-soft)] p-3">
                <p className="font-medium text-[var(--slate)]">Category</p>
                <p className="mt-0.5 font-bold text-[var(--navy)]">
                  {classifyInvoiceCategory(selectedReceipt)}
                </p>
              </div>
              <div className="rounded-[10px] bg-[var(--bg-soft)] p-3">
                <p className="font-medium text-[var(--slate)]">Payment Date</p>
                <p className="mt-0.5 font-bold text-[var(--navy)]">
                  {selectedReceipt.paid_at
                    ? new Date(selectedReceipt.paid_at).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'Confirmed'}
                </p>
              </div>
              <div className="rounded-[10px] bg-[var(--bg-soft)] p-3">
                <p className="font-medium text-[var(--slate)]">Payment Method</p>
                <p className="mt-0.5 font-bold text-[var(--navy)]">
                  {selectedReceipt.payment_method?.startsWith('offline_')
                    ? selectedReceipt.payment_method.slice(8).replaceAll('_', ' ')
                    : selectedReceipt.payment_method === 'stripe'
                      ? 'Online Card / Apple Pay'
                      : 'Electronic payment'}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-[10px] border border-[var(--line)] p-4">
              <div className="flex items-center justify-between text-sm font-semibold text-[var(--navy)]">
                <span>Amount Paid</span>
                <span className="text-base font-extrabold text-[var(--navy)]">
                  {money(selectedReceipt.amount, selectedReceipt.currency || 'USD')}
                </span>
              </div>
              {selectedReceipt.description && (
                <p className="whitespace-pre-line border-t border-[var(--line)] pt-2 text-xs text-[var(--slate)]">
                  {selectedReceipt.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--line)] pt-3">
              <Button
                variant="outline"
                onClick={() => setSelectedReceipt(null)}
                className="rounded-[10px] text-xs font-semibold"
              >
                Close
              </Button>
              {selectedReceipt.receipt_url && (
                <a
                  href={selectedReceipt.receipt_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)]"
                >
                  <span>Stripe receipt</span>
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    <polyline points="15 3 21 3 21 9" />
                    <line x1="10" y1="14" x2="21" y2="3" />
                  </svg>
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
