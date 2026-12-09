import { PoweredByDoodlepad, SchoolBrand } from '@/components/brand/SchoolBrand'
import { invoiceCoverageLabel } from '@/lib/invoice-coverage'
import { classifyInvoiceCategory, type InvoiceLineItem } from '@/lib/billing'
import { paymentMethodLabel } from '@/lib/offline-payments'
import type { ParentInvoice } from './ParentBilling'

export type ReceiptSchool = { name: string; logoUrl: string | null }

export type ReceiptInvoice = Pick<
  ParentInvoice,
  'id' | 'title' | 'description' | 'amount' | 'currency' | 'paid_at' | 'payment_method' | 'students' | 'period_start' | 'period_end' | 'credit_applied_amount' | 'receipt_url'
> & { check_number?: string | null; line_items?: InvoiceLineItem[] | null }

export function ReceiptSummary({ invoice, school }: { invoice: ReceiptInvoice; school?: ReceiptSchool }) {
  const coverage = invoiceCoverageLabel(invoice)
  const formatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: invoice.currency || 'USD',
  })
  const amount = formatter.format(Number(invoice.amount || 0))

  return (
    <section id="payment-receipt" className="space-y-4">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #payment-receipt, #payment-receipt * { visibility: visible !important; }
          #payment-receipt { position: absolute; top: 0; left: 0; width: 100%; padding: 8mm; }
        }
      `}</style>
      <header className="border-b border-[var(--line)] pb-4">
        <SchoolBrand name={school?.name} logoUrl={school?.logoUrl} />
        <p className="mt-4 text-xs font-semibold text-[var(--emerald-dark)]">Payment receipt</p>
        <h2 id="receipt-title" className="text-lg font-bold text-[var(--navy)]">{invoice.title}</h2>
        {coverage && <p className="mt-1 text-sm font-medium text-[var(--navy)]">{coverage}</p>}
        <p className="text-xs text-[var(--slate)]">Reference: REC-{invoice.id.slice(0, 8).toUpperCase()}</p>
      </header>
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-[10px] bg-[var(--bg-soft)] p-3">
          <p className="font-medium text-[var(--slate)]">Student</p>
          <p className="mt-0.5 font-bold text-[var(--navy)]">
            {invoice.students
              ? [invoice.students.first_name, invoice.students.last_name]
                  .filter(Boolean)
                  .join(' ')
              : 'Enrolled Student'}
          </p>
        </div>
        <div className="rounded-[10px] bg-[var(--bg-soft)] p-3">
          <p className="font-medium text-[var(--slate)]">Category</p>
          <p className="mt-0.5 font-bold text-[var(--navy)]">
            {classifyInvoiceCategory(invoice)}
          </p>
        </div>
        <div className="rounded-[10px] bg-[var(--bg-soft)] p-3">
          <p className="font-medium text-[var(--slate)]">Payment Date</p>
          <p className="mt-0.5 font-bold text-[var(--navy)]">
            {invoice.paid_at
              ? new Date(invoice.paid_at).toLocaleDateString('en-US', {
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
            {paymentMethodLabel(invoice.payment_method)}
          </p>
        </div>
        {invoice.check_number && (
          <div className="rounded-[10px] bg-[var(--bg-soft)] p-3">
            <p className="font-medium text-[var(--slate)]">Check number</p>
            <p className="mt-0.5 font-bold text-[var(--navy)]">{invoice.check_number}</p>
          </div>
        )}
      </div>

      <div className="space-y-2 rounded-[10px] border border-[var(--line)] p-4">
        {invoice.line_items && invoice.line_items.length > 0 ? (
          <>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">Itemized Breakdown</p>
            <div className="space-y-1.5">
              {invoice.line_items.map((item) => {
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
                      {isNegative
                        ? `- ${formatter.format(Math.abs(item.amount))}`
                        : formatter.format(item.amount)}
                    </span>
                  </div>
                )
              })}
            </div>
            <div className="flex items-center justify-between border-t border-[var(--line)] pt-2 text-sm font-bold">
              <span className="text-[var(--navy)]">Net Total Due</span>
              <span className="text-base font-extrabold text-[var(--navy)]">{amount}</span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between text-sm font-semibold text-[var(--navy)]">
            <span>Amount Paid</span>
            <span className="text-base font-extrabold text-[var(--navy)]">{amount}</span>
          </div>
        )}
        {Number(invoice.credit_applied_amount) > 0 && (
          <div className="flex items-center justify-between text-sm text-[var(--navy)]">
            <span>Family credit applied</span>
            <span>{formatter.format(Number(invoice.credit_applied_amount))}</span>
          </div>
        )}
        {invoice.description && (
          <p className="whitespace-pre-line border-t border-[var(--line)] pt-2 text-xs text-[var(--slate)]">
            {invoice.description}
          </p>
        )}
      </div>
      <footer className="pt-2 text-center">
        <PoweredByDoodlepad />
      </footer>
    </section>
  )
}
