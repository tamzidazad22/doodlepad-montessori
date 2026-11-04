'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { CreditCard, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  BILLING_FILTERS,
  FILTER_LABELS,
  countByFilter,
  dayString,
  isOverdue,
  matchesFilter,
  summarize,
  type BillingFilter,
} from '@/lib/billing'
import { childName, type FamilyView } from '@/lib/families'
import { PAYMENT_CURRENCIES } from '@/lib/payments'

export type OperatorInvoice = {
  id: string
  student_id: string | null
  parent_email: string
  title: string
  description: string | null
  amount: number
  currency: string | null
  due_date: string | null
  status: 'draft' | 'sent' | 'paid' | 'void'
  paid_at: string | null
  stripe_checkout_session_id?: string | null
  last_reminder_at?: string | null
  payment_reference?: string | null
  payment_note?: string | null
  payment_method?: string | null
  receipt_url?: string | null
  created_at: string
  students?: { first_name: string; last_name: string; grade_level: string | null } | null
}

const money = (amount: number | string, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(amount || 0))

const fieldClass = 'h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm'
const labelClass = 'mb-1 block text-sm font-medium text-gray-700'

type InvoiceForm = {
  family_id: string
  student_id: string
  title: string
  description: string
  amount: string
  currency: string
  due_date: string
  status: 'sent' | 'draft'
}
const emptyForm: InvoiceForm = {
  family_id: '',
  student_id: '',
  title: '',
  description: '',
  amount: '',
  currency: 'USD',
  due_date: '',
  status: 'sent',
}
const emptyOffline = () => ({
  method: 'bank_transfer',
  date: new Date().toISOString().slice(0, 10),
  reference: '',
  note: '',
})

/** The school's billing page: every invoice by status, money totals, and the actions on each. */
export default function OperatorBilling({
  initialInvoices,
  families,
  defaultCurrency = 'USD',
}: {
  initialInvoices: OperatorInvoice[]
  families: FamilyView[]
  defaultCurrency?: string
}) {
  const [invoices, setInvoices] = useState(initialInvoices)
  const [filter, setFilter] = useState<BillingFilter>('open')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<InvoiceForm>(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [offlineInvoice, setOfflineInvoice] = useState<OperatorInvoice | null>(null)
  const [offline, setOffline] = useState(emptyOffline())
  const [offlineError, setOfflineError] = useState('')
  const [editing, setEditing] = useState<OperatorInvoice | null>(null)
  const [edit, setEdit] = useState({ title: '', description: '', amount: '', due_date: '' })
  const [editError, setEditError] = useState('')

  const today = dayString()
  const counts = useMemo(() => countByFilter(invoices, today), [invoices, today])
  const sendable = invoices.filter((i) => i.status === 'draft' && Number(i.amount) > 0).length
  const totals = useMemo(() => summarize(invoices, today), [invoices, today])
  const shown = invoices.filter((invoice) => matchesFilter(invoice, filter, today))
  const familyByEmail = useMemo(
    () => new Map(families.map((family) => [family.email.toLowerCase(), family.name])),
    [families],
  )
  const chosenFamily = families.find((family) => family.id === form.family_id)

  const replace = (next: OperatorInvoice) =>
    setInvoices((current) => current.map((invoice) => (invoice.id === next.id ? next : invoice)))

  const changeStatus = async (invoice: OperatorInvoice, status: 'sent' | 'void') => {
    setBusyId(invoice.id)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: invoice.id, status }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.invoice) {
        setError(data.error || 'That did not save. Please try again.')
        return
      }
      replace(data.invoice)
      setNotice(
        status === 'sent'
          ? `Invoice sent to the family${data.emailing ? ' and emailed to them' : ''}.`
          : 'Invoice voided.',
      )
    } catch {
      setError('That did not save. Check your connection and try again.')
    } finally {
      setBusyId(null)
    }
  }

  const remind = async (invoice: OperatorInvoice) => {
    setBusyId(invoice.id)
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/remind`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'The reminder could not be sent. Please try again.')
        return
      }
      replace({ ...invoice, last_reminder_at: data.reminded_at })
      setNotice(`Reminder emailed to ${familyByEmail.get(invoice.parent_email.toLowerCase()) ?? invoice.parent_email}.`)
    } catch {
      setError('The reminder could not be sent. Check your connection and try again.')
    } finally {
      setBusyId(null)
    }
  }

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editing) return
    setSaving(true)
    setEditError('')
    try {
      const res = await fetch('/api/invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: editing.id, edit }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.invoice) {
        setEditError(data.error || 'Could not save the draft.')
        return
      }
      replace(data.invoice)
      setEditing(null)
      setNotice('Draft updated.')
    } catch {
      setEditError('Could not save the draft. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  const sendAllDrafts = async () => {
    setBusyId('all')
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ send_all_drafts: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !Array.isArray(data.invoices)) {
        setError(data.error || 'The drafts could not be sent. Please try again.')
        return
      }
      const sent = new Map((data.invoices as OperatorInvoice[]).map((i) => [i.id, i]))
      setInvoices((current) => current.map((i) => sent.get(i.id) ?? i))
      setNotice(
        `${sent.size} invoice${sent.size === 1 ? '' : 's'} sent to families${data.emailing ? ' and emailed to them' : ''}.`,
      )
      setFilter('open')
    } catch {
      setError('The drafts could not be sent. Check your connection and try again.')
    } finally {
      setBusyId(null)
    }
  }

  const createInvoice = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, student_id: form.student_id || null }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.invoice) {
        setFormError(data.error || 'Could not save the invoice.')
        return
      }
      setInvoices((current) => [data.invoice, ...current])
      setFilter(form.status === 'draft' ? 'draft' : 'open')
      setNotice(
        form.status === 'draft'
          ? 'Draft saved.'
          : `Invoice sent to the family${data.emailing ? ' and emailed to them' : ''}.`,
      )
      setForm(emptyForm)
      setShowForm(false)
    } catch {
      setFormError('Could not save the invoice. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  const recordOffline = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!offlineInvoice) return
    setSaving(true)
    setOfflineError('')
    try {
      const res = await fetch(`/api/invoices/${offlineInvoice.id}/offline-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(offline),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.invoice) {
        setOfflineError(data.error || 'Could not record the payment.')
        return
      }
      replace(data.invoice)
      setOfflineInvoice(null)
      setNotice('Payment recorded. The invoice is now paid.')
    } catch {
      setOfflineError('Could not record the payment. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  const emptyText: Record<BillingFilter, string> = {
    open: 'No open invoices. Create one when tuition or fees are due.',
    overdue: 'Nothing is overdue.',
    draft:
      'No drafts. Once you set a monthly fee in Settings, tuition drafts appear here before the 1st for you to review.',
    paid: 'Paid invoices appear here.',
    void: 'Voided invoices appear here.',
  }

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Billing</h1>
          <p className="mt-1 text-gray-500">Invoice families and keep track of what is paid.</p>
        </div>
        <Button
          disabled={families.length === 0}
          onClick={() => {
            setForm({
              ...emptyForm,
              currency: defaultCurrency,
              family_id: families.length === 1 ? families[0].id : '',
            })
            setFormError('')
            setShowForm(true)
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          New invoice
        </Button>
      </div>

      {families.length === 0 && (
        <p className="mb-4 rounded-lg bg-[var(--bg)] px-4 py-3 text-sm text-[var(--slate)]">
          Invoices are addressed to a family.{' '}
          <Link href="/families" className="font-semibold underline">
            Add a family
          </Link>{' '}
          to start billing.
        </p>
      )}

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {(
          [
            ['outstanding', 'Outstanding'],
            ['overdue', 'Overdue'],
            ['collected', 'Collected this month'],
          ] as const
        ).map(([key, label]) => {
          const rows = totals.filter((t) => t[key] > 0)
          return (
            <Card key={key}>
              <CardContent className="p-5">
                <p className="text-sm font-semibold text-[var(--slate)]">{label}</p>
                {rows.length === 0 ? (
                  <p className="mt-2 text-2xl font-black text-[var(--navy)]">—</p>
                ) : (
                  rows.map((t) => (
                    <p
                      key={t.currency}
                      className={`mt-2 text-2xl font-black ${key === 'overdue' ? 'text-red-700' : 'text-[var(--navy)]'}`}
                    >
                      {money(t[key], t.currency)}
                    </p>
                  ))
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div role="tablist" aria-label="Invoice status" className="mb-4 flex flex-wrap gap-2">
        {BILLING_FILTERS.map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${
              filter === f
                ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                : 'border-[var(--line)] bg-white text-[var(--slate)] hover:bg-[var(--bg-soft)]'
            }`}
          >
            {FILTER_LABELS[f]} {counts[f]}
          </button>
        ))}
      </div>

      {notice && (
        <p
          role="status"
          className="mb-4 rounded-lg bg-[var(--emerald-tint)] px-4 py-3 text-sm text-[var(--emerald-dark)]"
        >
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {filter === 'draft' && counts.draft > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-soft)] px-4 py-3">
          <p className="text-sm text-[var(--slate)]">
            Review each draft, edit the amount or due date if needed, then send. Families see an
            invoice only after you send it. Drafts with no amount are skipped until you set one.
          </p>
          <Button size="sm" disabled={busyId === 'all' || sendable === 0} onClick={sendAllDrafts}>
            {busyId === 'all' ? 'Sending…' : `Send all ${sendable} ready ${sendable === 1 ? 'draft' : 'drafts'}`}
          </Button>
        </div>
      )}

      {shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 bg-white py-14 text-center">
          <CreditCard className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="font-medium text-gray-500">{emptyText[filter]}</p>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {shown.map((invoice) => {
            const late = isOverdue(invoice, today)
            const familyName = familyByEmail.get(invoice.parent_email.toLowerCase())
            const checkoutStarted = Boolean(invoice.stripe_checkout_session_id)
            const busy = busyId === invoice.id
            return (
              <Card key={invoice.id}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {late ? (
                          <Badge variant="destructive">Overdue</Badge>
                        ) : (
                          <Badge
                            variant={
                              invoice.status === 'paid'
                                ? 'success'
                                : invoice.status === 'sent'
                                  ? 'warning'
                                  : 'secondary'
                            }
                          >
                            {invoice.status === 'sent' ? 'open' : invoice.status}
                          </Badge>
                        )}
                        {invoice.due_date &&
                          invoice.status !== 'paid' &&
                          invoice.status !== 'void' && (
                            <span className="text-xs font-semibold text-[var(--slate-light)]">
                              Due {new Date(`${invoice.due_date}T12:00:00`).toLocaleDateString()}
                            </span>
                          )}
                      </div>
                      <h3 className="mt-2 font-bold text-[var(--navy)]">{invoice.title}</h3>
                      <p className="mt-1 text-sm text-[var(--slate)]">
                        {familyName ?? invoice.parent_email}
                        {invoice.students
                          ? ` · ${invoice.students.first_name} ${invoice.students.last_name}`
                          : ''}
                      </p>
                      {invoice.description && (
                        <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[var(--slate)]">
                          {invoice.description}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-black text-[var(--navy)]">
                        {money(invoice.amount, invoice.currency || 'USD')}
                      </p>
                      {invoice.status === 'draft' && !(Number(invoice.amount) > 0) && (
                        <p className="mt-1 text-xs font-semibold text-amber-800">Amount needed</p>
                      )}
                    </div>
                  </div>

                  {invoice.status === 'paid' && (
                    <p className="mt-3 text-xs text-[var(--slate)]">
                      Paid {invoice.paid_at ? new Date(invoice.paid_at).toLocaleDateString() : ''}
                      {invoice.payment_method?.startsWith('offline_')
                        ? ` · ${invoice.payment_method.slice(8).replaceAll('_', ' ')}`
                        : invoice.payment_method === 'stripe'
                          ? ' · Stripe'
                          : ''}
                      {invoice.payment_reference ? ` · ${invoice.payment_reference}` : ''}
                      {invoice.payment_note ? ` · ${invoice.payment_note}` : ''}
                      {invoice.receipt_url && (
                        <>
                          {' · '}
                          <a
                            href={invoice.receipt_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold underline"
                          >
                            Receipt
                          </a>
                        </>
                      )}
                    </p>
                  )}

                  {(invoice.status === 'draft' || invoice.status === 'sent') && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {invoice.status === 'draft' && (
                        <Button
                          size="sm"
                          disabled={busy || !(Number(invoice.amount) > 0)}
                          onClick={() => changeStatus(invoice, 'sent')}
                        >
                          Send to family
                        </Button>
                      )}
                      {invoice.status === 'draft' && !checkoutStarted && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            setEditError('')
                            setEdit({
                              title: invoice.title,
                              description: invoice.description ?? '',
                              amount: String(Number(invoice.amount)),
                              due_date: invoice.due_date ?? '',
                            })
                            setEditing(invoice)
                          }}
                        >
                          Edit
                        </Button>
                      )}
                      {invoice.status === 'sent' && (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setOfflineError('')
                            setOffline(emptyOffline())
                            setOfflineInvoice(invoice)
                          }}
                        >
                          Record payment
                        </Button>
                      )}
                      {invoice.status === 'sent' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => remind(invoice)}
                        >
                          Send reminder
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => changeStatus(invoice, 'void')}
                      >
                        {checkoutStarted ? 'Cancel checkout and void' : 'Void'}
                      </Button>
                      {invoice.status === 'sent' && invoice.last_reminder_at && (
                        <p className="w-full text-xs text-[var(--slate)]">
                          Last reminded {new Date(invoice.last_reminder_at).toLocaleDateString()}
                        </p>
                      )}
                      {checkoutStarted && (
                        <p className="w-full text-xs text-[var(--slate)]">
                          The family started paying online. Voiding or recording a payment first
                          ends that checkout, unless they have already paid.
                        </p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New invoice</DialogTitle>
          </DialogHeader>
          <form onSubmit={createInvoice} className="space-y-4">
            <div>
              <label className={labelClass}>Family *</label>
              <select
                className={fieldClass}
                required
                value={form.family_id}
                onChange={(e) => setForm({ ...form, family_id: e.target.value, student_id: '' })}
              >
                <option value="">Choose a family</option>
                {families.map((family) => (
                  <option key={family.id} value={family.id}>
                    {family.name} · {family.email}
                  </option>
                ))}
              </select>
            </div>
            {chosenFamily && chosenFamily.children.some((c) => c.active) && (
              <div>
                <label className={labelClass}>For (optional)</label>
                <select
                  className={fieldClass}
                  value={form.student_id}
                  onChange={(e) => setForm({ ...form, student_id: e.target.value })}
                >
                  <option value="">Whole family</option>
                  {chosenFamily.children
                    .filter((c) => c.active)
                    .map((child) => (
                      <option key={child.id} value={child.id}>
                        {childName(child)}
                      </option>
                    ))}
                </select>
              </div>
            )}
            <div>
              <label className={labelClass}>Title *</label>
              <Input
                value={form.title}
                maxLength={200}
                placeholder="Monthly tuition"
                required
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Amount *</label>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="500.00"
                  required
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass}>Currency</label>
                <select
                  className={fieldClass}
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                >
                  {PAYMENT_CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Due date</label>
                <Input
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass}>When saved</label>
                <select
                  className={fieldClass}
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as 'sent' | 'draft' })}
                >
                  <option value="sent">Send to family</option>
                  <option value="draft">Save as draft</option>
                </select>
              </div>
            </div>
            <div>
              <label className={labelClass}>Description</label>
              <Textarea
                className="h-24"
                maxLength={2000}
                placeholder="Optional details…"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            {formError && (
              <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {formError}
              </p>
            )}
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={saving}>
                {saving ? 'Saving…' : form.status === 'draft' ? 'Save draft' : 'Send invoice'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open && !saving) setEditing(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit draft</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveEdit} className="space-y-4">
            <div>
              <label className={labelClass}>Title *</label>
              <Input
                value={edit.title}
                maxLength={200}
                required
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Amount ({editing?.currency || 'USD'}) *</label>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={edit.amount}
                  onChange={(e) => setEdit({ ...edit, amount: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass}>Due date</label>
                <Input
                  type="date"
                  value={edit.due_date}
                  onChange={(e) => setEdit({ ...edit, due_date: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Description</label>
              <Textarea
                className="h-28"
                maxLength={2000}
                value={edit.description}
                onChange={(e) => setEdit({ ...edit, description: e.target.value })}
              />
            </div>
            {editError && (
              <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {editError}
              </p>
            )}
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={saving}>
                {saving ? 'Saving…' : 'Save draft'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(offlineInvoice)}
        onOpenChange={(open) => {
          if (!open && !saving) setOfflineInvoice(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record payment</DialogTitle>
          </DialogHeader>
          <form onSubmit={recordOffline} className="mt-4 space-y-4">
            <p className="text-sm text-[var(--slate)]">
              Record the full payment of{' '}
              {offlineInvoice ? money(offlineInvoice.amount, offlineInvoice.currency || 'USD') : ''}{' '}
              for {offlineInvoice?.title}. Use this only after the school has received the money.
            </p>
            <label className="block text-sm font-medium">
              Payment method
              <select
                className={`${fieldClass} mt-1`}
                value={offline.method}
                onChange={(e) => setOffline({ ...offline, method: e.target.value })}
              >
                <option value="bank_transfer">Bank transfer</option>
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block text-sm font-medium">
              Payment date
              <Input
                className="mt-1"
                type="date"
                required
                max={new Date().toISOString().slice(0, 10)}
                value={offline.date}
                onChange={(e) => setOffline({ ...offline, date: e.target.value })}
              />
            </label>
            <label className="block text-sm font-medium">
              Reference (optional)
              <Input
                className="mt-1"
                maxLength={200}
                placeholder="Transfer reference or cheque number"
                value={offline.reference}
                onChange={(e) => setOffline({ ...offline, reference: e.target.value })}
              />
            </label>
            <label className="block text-sm font-medium">
              Internal note (optional)
              <Textarea
                className="mt-1"
                maxLength={1000}
                value={offline.note}
                onChange={(e) => setOffline({ ...offline, note: e.target.value })}
              />
            </label>
            {offlineError && (
              <p role="alert" className="text-sm text-red-700">
                {offlineError}
              </p>
            )}
            <Button type="submit" disabled={saving}>
              {saving ? 'Recording…' : 'Record payment'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
