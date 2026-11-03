'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyNote } from '@/components/portal/PortalPage'
import { dayString, isOverdue, summarize } from '@/lib/billing'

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
    <div className="space-y-8">
      {banner && (
        <p
          role="status"
          className="rounded-[13px] border border-[var(--line)] bg-white px-4 py-3 text-sm text-[var(--navy)]"
        >
          {banner}
        </p>
      )}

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
          <div className="grid gap-3">
            {open.map((invoice) => {
              const late = isOverdue({ ...invoice, amount: invoice.amount }, today)
              return (
                <article
                  key={invoice.id}
                  className="rounded-[13px] border border-[var(--line)] bg-white px-5 py-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="font-bold text-[var(--navy)]">{invoice.title}</h3>
                      <p
                        className={`mt-0.5 text-sm ${late ? 'font-semibold text-red-700' : 'text-[var(--slate)]'}`}
                      >
                        {invoice.due_date
                          ? `${late ? 'Was due' : 'Due'} ${new Date(`${invoice.due_date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}`
                          : 'No due date'}
                        {invoice.students ? ` · ${invoice.students.first_name}` : ''}
                      </p>
                      {invoice.description && (
                        <p className="mt-2 whitespace-pre-line text-sm text-[var(--slate)]">
                          {invoice.description}
                        </p>
                      )}
                    </div>
                    <p className="text-xl font-extrabold text-[var(--navy)]">
                      {money(invoice.amount, invoice.currency || 'USD')}
                    </p>
                  </div>
                  <div className="mt-4">
                    {onlinePaymentsConfigured && (
                      <Button disabled={paying !== null} onClick={() => pay(invoice.id)}>
                        {paying === invoice.id ? 'Opening checkout…' : 'Pay online'}
                      </Button>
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

      <section>
        <h2 className="mb-3 text-lg font-extrabold text-[var(--navy)]">Payment history</h2>
        {paid.length === 0 ? (
          <EmptyNote>Paid invoices and receipts will appear here.</EmptyNote>
        ) : (
          <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
            {paid.map((invoice) => (
              <div key={invoice.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--navy)]">{invoice.title}</p>
                  <p className="text-xs text-[var(--slate)]">
                    Paid{' '}
                    {invoice.paid_at ? new Date(invoice.paid_at).toLocaleDateString('en-GB') : ''}
                    {invoice.payment_method?.startsWith('offline_')
                      ? ` · ${invoice.payment_method.slice(8).replaceAll('_', ' ')}`
                      : invoice.payment_method === 'stripe'
                        ? ' · online'
                        : ''}
                    {invoice.receipt_url && (
                      <>
                        {' · '}
                        <a
                          className="font-semibold underline"
                          href={invoice.receipt_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Receipt
                        </a>
                      </>
                    )}
                  </p>
                </div>
                <p className="font-bold text-[var(--navy)]">
                  {money(invoice.amount, invoice.currency || 'USD')}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
