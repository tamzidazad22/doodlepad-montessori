'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { invoiceBalanceDue, PAYMENT_CURRENCIES } from '@/lib/payments'

type CreditAccount = {
  family_id: string
  school_id: string
  currency: string
  credit_balance: number
  holding_balance: number
}

type CreditInvoice = {
  id: string
  family_id?: string | null
  title: string
  amount: number
  offline_paid_amount?: number | null
  currency: string | null
  status: string
}

type Props = {
  operatorFamily?: { id: string }
  defaultCurrency?: string
  invoices?: CreditInvoice[]
  onApplied?: () => Promise<void>
  refundEmail?: string | null
}

const actions = {
  holding_deposit: 'Record holding deposit',
  advance_payment: 'Record advance payment',
  apply_credit: 'Apply credit to invoice',
  refund_deposit: 'Refund deposit',
}
type Action = keyof typeof actions

const money = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)

export default function FamilyCreditCard({
  operatorFamily,
  defaultCurrency = 'USD',
  invoices,
  onApplied,
  refundEmail,
}: Props) {
  const [accounts, setAccounts] = useState<CreditAccount[]>([])
  const [operatorInvoices, setOperatorInvoices] = useState<CreditInvoice[]>([])
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [action, setAction] = useState<Action | null>(null)
  const [selectedInvoice, setSelectedInvoice] = useState('')
  const [amount, setAmount] = useState('')
  const [reference, setReference] = useState('')
  const [currency, setCurrency] = useState(defaultCurrency)
  const [requestId, setRequestId] = useState('')
  const familyId = operatorFamily?.id
  const endpoint = familyId ? `/api/families/${familyId}/credit` : '/api/families/credit'

  useEffect(() => {
    let active = true
    fetch(endpoint, { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok || !Array.isArray(result.accounts)) throw new Error()
        if (active) setAccounts(result.accounts)
      })
      .catch(() => { if (active) setLoadError('Could not load the credit balance. Refresh to try again.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [endpoint])

  const creditFor = (invoice: CreditInvoice) => accounts.find((account) =>
    account.family_id === invoice.family_id && account.currency === (invoice.currency || 'USD'))
  const eligible = (invoices ?? operatorInvoices).filter((invoice) =>
    invoice.status === 'sent' &&
    invoiceBalanceDue(invoice) > 0 &&
    Number(creditFor(invoice)?.credit_balance) > 0)

  const invoice = eligible.find((candidate) => candidate.id === selectedInvoice)
  const targetId = familyId ?? invoice?.family_id
  const isCredit = action === 'apply_credit'
  const isRefund = action === 'refund_deposit'
  const refundable = accounts.filter((account) => Number(account.holding_balance) > 0)
  const maxAmount = isCredit && invoice
    ? Math.min(invoiceBalanceDue(invoice), Number(creditFor(invoice)?.credit_balance))
    : isRefund
      ? Number(refundable.find((account) => account.currency === currency)?.holding_balance ?? 0)
      : undefined

  const open = async (nextAction: Action) => {
    setError('')
    setNotice('')
    setSelectedInvoice('')
    setAmount('')
    setReference('')
    setCurrency(nextAction === 'refund_deposit' ? refundable[0].currency : defaultCurrency)
    setRequestId(crypto.randomUUID())
    setAction(nextAction)
    if (nextAction !== 'apply_credit' || !familyId) return
    setOperatorInvoices([])
    setBusy(true)
    try {
      const response = await fetch('/api/invoices', { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok || !Array.isArray(result.invoices)) throw new Error()
      setOperatorInvoices(result.invoices.filter((candidate: CreditInvoice) => candidate.family_id === familyId))
    } catch {
      setError('Could not load open invoices. Close this window and try again.')
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!action || !targetId || busy) return
    setError('')
    setBusy(true)
    try {
      const response = await fetch(`/api/families/${targetId}/credit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          amount: Number(amount),
          currency: isCredit ? invoice?.currency || 'USD' : currency,
          invoice_id: isCredit ? invoice?.id : undefined,
          reference: reference.trim() || undefined,
          request_id: requestId,
        }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(result.error || 'Could not update family credit. Try again.')
        return
      }
      setAccounts((current) => [
        ...current.filter((account) => account.family_id !== targetId),
        ...result.accounts,
      ])
      setAction(null)
      setNotice(result.warning || (isCredit ? 'Credit applied.' : isRefund ? 'Deposit refund recorded.' : 'Payment recorded.'))
      if (isCredit) await onApplied?.().catch(() => {
        setNotice('Credit applied. Refresh to see the updated invoice.')
      })
    } catch {
      setError('Could not update family credit. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const balances = new Map<string, number>()
  for (const account of accounts) {
    balances.set(account.currency, (balances.get(account.currency) ?? 0) + Number(account.credit_balance))
  }
  const balanceText = balances.size
    ? [...balances].map(([code, balance]) => money(balance, code)).join(' + ')
    : money(0, defaultCurrency)
  const hasCredit = accounts.some((account) => Number(account.credit_balance) > 0)

  return (
    <section className="space-y-3 rounded-[13px] border border-[var(--line)] bg-white p-4">
      <h3 className="text-sm font-bold text-[var(--navy)]">Available deposit / credit balance</h3>
      {loading || loadError
        ? <p className="text-sm text-[var(--slate)]" role="status">{loadError || 'Loading balance…'}</p>
        : <p className="text-xl font-extrabold text-[var(--navy)]">{balanceText}</p>}
      <div className="flex flex-wrap gap-2">
        {familyId && !loading && !loadError && (
          <>
            <Button type="button" size="sm" onClick={() => void open('holding_deposit')}>{actions.holding_deposit}</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => void open('advance_payment')}>{actions.advance_payment}</Button>
          </>
        )}
        {(familyId ? hasCredit : eligible.length > 0) && (
          <Button type="button" size="sm" variant="outline" onClick={() => void open('apply_credit')}>{actions.apply_credit}</Button>
        )}
        {refundable.length > 0 && (familyId ? (
          <Button type="button" size="sm" variant="outline" onClick={() => void open('refund_deposit')}>{actions.refund_deposit}</Button>
        ) : refundEmail ? (
          <Button asChild variant="outline" size="sm">
            <a href={`mailto:${refundEmail}?subject=Holding%20deposit%20refund`}>Request deposit refund</a>
          </Button>
        ) : (
          <p className="text-sm text-[var(--slate)]">Contact your school to request a deposit refund.</p>
        ))}
      </div>
      {notice && <p className="text-sm text-[var(--emerald-dark)]" role="status">{notice}</p>}

      <Dialog open={action !== null} onOpenChange={(shown) => { if (!shown && !busy) setAction(null) }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{action && actions[action]}</DialogTitle></DialogHeader>
          <form className="space-y-4" onSubmit={submit} onChange={() => setRequestId(crypto.randomUUID())}>
            {isCredit ? (
              <label className="block space-y-1 text-sm font-medium">
                <span>Invoice</span>
                <select
                  className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3"
                  required
                  value={selectedInvoice}
                  onChange={(event) => { setSelectedInvoice(event.target.value); setAmount('') }}
                >
                  <option value="">{eligible.length ? 'Choose an invoice' : busy ? 'Loading invoices…' : 'No eligible invoices'}</option>
                  {eligible.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.title} · {money(invoiceBalanceDue(candidate), candidate.currency || 'USD')} due
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="block space-y-1 text-sm font-medium">
                <span>Currency</span>
                <select
                  className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3"
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value)}
                >
                  {(isRefund ? refundable.map((account) => account.currency) : PAYMENT_CURRENCIES).map((code) =>
                    <option key={code} value={code}>{code}</option>)}
                </select>
              </label>
            )}
            {isRefund && <p className="text-sm text-[var(--slate)]">Return the funds to the family, then record the refund here.</p>}
            <label className="block space-y-1 text-sm font-medium">
              <span>Amount</span>
              <Input
                type="number"
                min="0.01"
                max={maxAmount}
                step="0.01"
                required
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
            {maxAmount !== undefined && (
              <p className="text-xs text-[var(--slate)]">Available for this action {money(maxAmount, invoice?.currency || currency)}</p>
            )}
            {!isCredit && (
              <label className="block space-y-1 text-sm font-medium">
                <span>Reference (optional)</span>
                <Input value={reference} maxLength={200} onChange={(event) => setReference(event.target.value)} />
              </label>
            )}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <Button type="submit" disabled={busy || (isCredit && !invoice)}>
              {busy ? 'Please wait…' : action && actions[action]}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
