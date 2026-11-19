import { PoweredByDoodlepad, SchoolBrand } from '@/components/brand/SchoolBrand'
import { classifyInvoiceCategory } from '@/lib/billing'
import type { ParentInvoice } from './ParentBilling'

export type ReceiptSchool = { name: string; logoUrl: string | null }

export type ReceiptInvoice = Pick<
  ParentInvoice,
  'id' | 'title' | 'description' | 'amount' | 'currency' | 'paid_at' | 'payment_method' | 'students'
>

export function ReceiptSummary({ invoice, school }: { invoice: ReceiptInvoice; school?: ReceiptSchool }) {
  const amount = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: invoice.currency || 'USD',
  }).format(Number(invoice.amount || 0))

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
            {invoice.payment_method?.startsWith('offline_')
              ? invoice.payment_method.slice(8).replaceAll('_', ' ')
              : invoice.payment_method === 'stripe'
                ? 'Online Card / Apple Pay'
                : 'Electronic payment'}
          </p>
        </div>
      </div>

      <div className="space-y-2 rounded-[10px] border border-[var(--line)] p-4">
        <div className="flex items-center justify-between text-sm font-semibold text-[var(--navy)]">
          <span>Amount Paid</span>
          <span className="text-base font-extrabold text-[var(--navy)]">
            {amount}
          </span>
        </div>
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
